#!/usr/bin/env python3
"""PLUME - pre-generation des voix premium (Qwen3-TTS CustomVoice + Chatterbox).

Tourne sur Google Colab ou Kaggle (GPU T4/P100) en lot : recupere les chapitres a (re)generer
aupres du serveur PLUME, synthetise chaque paragraphe, assemble un MP3 par
(chapitre, voix), l'envoie sur Cloudinary (upload signe) puis appelle
/api/premium-audio/complete.

Un seul fichier (Kaggle ne pousse que `code_file`) :
  - mode orchestrateur (par defaut) : dependances legeres (requests + ffmpeg) ;
  - mode `worker --engine qwen|chatterbox` : charge UN modele une seule fois et
    traite des requetes JSON ligne par ligne (stdin -> stdout). Chaque moteur a
    son propre venv car leurs versions de transformers/torch sont incompatibles.

Local (test de bout en bout sur CPU) :
  python generate.py --dry-run --upload=local --local-dir ../../.data/premium-audio-local \
      --api http://localhost:3000 --token XXX --skip-install --qwen-python /chemin/venv/bin/python
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import traceback
import urllib.request
import wave

VOICES = {
    # voix PLUME -> (moteur, locuteur)
    "ryan": ("qwen", "Ryan"),
    "aiden": ("qwen", "Aiden"),
    "serena": ("qwen", "Serena"),
    # Rani : Chatterbox imite la voix « Rani », une voix synthetique creee pour
    # PLUME dans ElevenLabs (aucune reference d'une personne reelle). Extrait de
    # reference sur Cloudinary ; sans lui, voix par defaut de Chatterbox.
    "chatterbox_f": ("chatterbox", None),
}
CLARA_REF_PUBLIC_ID = "plume/voice-refs/rani"
LANG_NAMES = {"fr": "French", "en": "English"}
QWEN_MODEL = "Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice"
PARAGRAPH_GAP_SEC = 0.45
MP3_BITRATE = "64k"
CLOUDINARY_FOLDER = "plume/premium-audio"
SESSION_BUDGET_HOURS = 7.5      # Kaggle coupe a 9 h (GPU) : marge confortable
JOB_SAFETY_MARGIN_SEC = 25 * 60  # pas de nouveau job si moins de 25 min restantes

# Versions figees (installees dans un venv par moteur, torch CUDA du systeme Kaggle
# reutilise pour Qwen ; Chatterbox impose torch 2.6.0, roue CUDA 12.4).
QWEN_REQS = ["qwen-tts==0.1.1", "transformers==4.57.3", "accelerate==1.12.0", "soundfile==0.13.1"]
CHATTERBOX_REQS = ["chatterbox-tts==0.1.4", "soundfile==0.13.1"]
# Repli quand Python est trop recent pour les dependances figees de chatterbox
# (numpy<1.26 et pkuseg n'ont pas de roue pour Python 3.13) : chatterbox sans
# ses dependances, puis celles qui servent vraiment (pkuseg/pykakasi/gradio
# sont optionnels ou inutiles ici ; numpy du systeme).
CHATTERBOX_NODEPS_REQS = [
    "librosa==0.11.0", "s3tokenizer", "torch==2.6.0", "torchaudio==2.6.0", "torchvision==0.21.0",
    "transformers==4.46.3", "diffusers==0.29.0", "resemble-perth==1.0.1",
    "conformer==0.3.2", "safetensors==0.5.3", "soundfile==0.13.1",
]
TORCH_CU124 = "https://download.pytorch.org/whl/cu124"


def log(*a):
    print("[plume]", *a, file=sys.stderr, flush=True)


# --------------------------------------------------------------------------- worker
def run_worker(engine: str, device: str) -> None:
    out = os.fdopen(os.dup(1), "w", buffering=1)
    os.dup2(2, 1)  # tout ce que les bibliotheques impriment part sur stderr
    import soundfile as sf
    import torch

    if engine == "qwen":
        from qwen_tts import Qwen3TTSModel
        # float16 deborde (nan/inf) sur les T4 de Kaggle : bfloat16 seulement si
        # la carte le gere vraiment (Ampere et plus), sinon float32.
        if device == "cuda" and torch.cuda.get_device_capability()[0] >= 8:
            dtype = torch.bfloat16
        else:
            dtype = torch.float32
        model = Qwen3TTSModel.from_pretrained(QWEN_MODEL, device_map=device, dtype=dtype)

        def synth(text, lang, speaker):
            wavs, sr = model.generate_custom_voice(text=text, language=LANG_NAMES[lang], speaker=speaker)
            return wavs[0], sr
    else:
        from chatterbox.mtl_tts import ChatterboxMultilingualTTS
        model = ChatterboxMultilingualTTS.from_pretrained(device=device)

        ref = os.environ.get("PLUME_CHATTERBOX_REF") or None
        if ref and not os.path.exists(ref):
            ref = None

        def synth(text, lang, _speaker):
            wav = model.generate(text, language_id=lang, audio_prompt_path=ref, exaggeration=0.4, cfg_weight=0.5)
            return wav.squeeze(0).cpu().numpy(), model.sr

    out.write(json.dumps({"ready": True}) + "\n")
    for line in sys.stdin:
        req = json.loads(line)
        try:
            audio, sr = synth(req["text"], req["lang"], req.get("speaker"))
            sf.write(req["out"], audio, sr, subtype="PCM_16")
            out.write(json.dumps({"ok": True, "sr": sr}) + "\n")
        except Exception as e:  # noqa: BLE001 - renvoye a l'orchestrateur
            out.write(json.dumps({"ok": False, "error": f"{type(e).__name__}: {e}"}) + "\n")


class Worker:
    def __init__(self, python: str, engine: str, device: str):
        self.engine = engine
        self.proc = subprocess.Popen(
            [python, os.path.abspath(__file__), "worker", "--engine", engine, "--device", device],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)
        ready = self.proc.stdout.readline()
        if not ready or not json.loads(ready).get("ready"):
            raise RuntimeError(f"worker {engine} n'a pas demarre")
        log(f"moteur {engine} pret")

    def synth(self, text: str, lang: str, speaker: str | None, out: str) -> None:
        self.proc.stdin.write(json.dumps({"text": text, "lang": lang, "speaker": speaker, "out": out}) + "\n")
        self.proc.stdin.flush()
        resp = self.proc.stdout.readline()
        if not resp:
            raise RuntimeError(f"worker {self.engine} arrete")
        data = json.loads(resp)
        if not data.get("ok"):
            raise RuntimeError(data.get("error"))

    def close(self):
        try:
            self.proc.stdin.close()
            self.proc.wait(timeout=30)
        except Exception:  # noqa: BLE001
            self.proc.kill()


# --------------------------------------------------------------------------- setup
SECRET_KEYS = ["PLUME_API_URL", "PREMIUM_AUDIO_TOKEN", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"]

# Rempli par le workflow GitHub « Voix premium (Kaggle) » juste avant le push
# (le kernel reste prive). Les secrets Kaggle (Add-ons > Secrets) ne sont pas
# lisibles quand le kernel est lance par l'API : ceci prend le relais.
# Ne jamais mettre de valeur ici dans le depot.
INJECTED_SECRETS: dict = {}  # PLUME_INJECTED_SECRETS


def _colab_secret_reader():
    """Secrets Colab (panneau cle) ; None hors Colab."""
    try:
        from google.colab import userdata  # disponible seulement sur Colab
    except ImportError:
        return None

    def get(name):
        try:
            return userdata.get(name) or ""
        except Exception:  # noqa: BLE001 - secret absent ou acces non autorise
            return ""
    return get


def _kaggle_secret_reader():
    """Secrets Kaggle (Add-ons > Secrets) ; None hors Kaggle."""
    try:
        from kaggle_secrets import UserSecretsClient  # disponible seulement sur Kaggle
        client = UserSecretsClient()
    except ImportError:  # hors Kaggle
        return None
    except Exception as e:  # noqa: BLE001
        log(f"secrets Kaggle illisibles : {type(e).__name__}: {str(e)[:200]}")
        return None

    def get(name):
        try:
            return client.get_secret(name) or ""
        except Exception as e:  # noqa: BLE001 - secret absent ou non attache au notebook
            log(f"secret Kaggle {name} indisponible : {type(e).__name__}: {str(e)[:200]}")
            return ""
    return get


def read_secrets(args) -> dict:
    """Ordre : cles transmises par GitHub, Colab, Kaggle, variables d'environnement ; les options CLI priment."""
    readers = [lambda name: str(INJECTED_SECRETS.get(name) or "")]
    if not all(INJECTED_SECRETS.get(k) for k in SECRET_KEYS):
        readers += [r for r in (_colab_secret_reader(), _kaggle_secret_reader()) if r]
    readers.append(lambda name: os.environ.get(name, ""))
    vals = {}
    for k in SECRET_KEYS:
        # strip : un espace ou un retour a la ligne colle avec la cle suffit a
        # faire refuser la signature par Cloudinary (401).
        vals[k] = next((v.strip() for v in (r(k) for r in readers) if v and v.strip()), "")
    if args.api:
        vals["PLUME_API_URL"] = args.api
    if args.token:
        vals["PREMIUM_AUDIO_TOKEN"] = args.token
    return vals


def default_workdir() -> str:
    if os.environ.get("PLUME_WORKDIR"):
        return os.environ["PLUME_WORKDIR"]
    for d in ("/kaggle/working", "/content"):  # Kaggle, puis Colab
        if os.path.isdir(d):
            return d
    return tempfile.gettempdir()


def _create_venv(path: str) -> None:
    """Cree le venv. Sur Kaggle, le Python systeme n'a pas ensurepip : on retombe
    sur un venv sans pip (le pip du systeme reste visible via --system-site-packages),
    puis sur virtualenv qui embarque son propre pip."""
    try:
        subprocess.check_call([sys.executable, "-m", "venv", "--system-site-packages", path])
        return
    except subprocess.CalledProcessError:
        log("venv standard impossible (ensurepip absent), essai sans pip")
    shutil.rmtree(path, ignore_errors=True)
    subprocess.check_call([sys.executable, "-m", "venv", "--system-site-packages", "--without-pip", path])
    py = os.path.join(path, "bin", "python")
    if subprocess.call([py, "-m", "pip", "--version"]) == 0:
        return
    log("pas de pip dans le venv, bascule sur virtualenv")
    shutil.rmtree(path, ignore_errors=True)
    subprocess.check_call([sys.executable, "-m", "pip", "install", "-q", "virtualenv"])
    subprocess.check_call([sys.executable, "-m", "virtualenv", "--system-site-packages", path])


def make_venv(path: str, reqs: list[str], extra_index: str | None = None) -> str:
    py = os.path.join(path, "bin", "python")
    if not os.path.exists(py) or subprocess.call([py, "-m", "pip", "--version"],
                                                 stdout=subprocess.DEVNULL) != 0:
        shutil.rmtree(path, ignore_errors=True)
        _create_venv(path)
    log(f"installation dans {os.path.basename(path)}")
    cmd = [py, "-m", "pip", "install", "-q", *reqs]
    if extra_index:
        cmd += ["--extra-index-url", extra_index]
    subprocess.check_call(cmd)
    return py


def fetch_clara_ref(s: dict, workdir: str) -> str | None:
    """Telecharge l'extrait de reference de Rani et le convertit en WAV mono."""
    cloud = s.get("CLOUDINARY_CLOUD_NAME")
    if not cloud:
        return None
    url = f"https://res.cloudinary.com/{cloud}/video/upload/{CLARA_REF_PUBLIC_ID}.mp3"
    mp3 = os.path.join(workdir, "clara_ref.mp3")
    wav = os.path.join(workdir, "clara_ref.wav")
    try:
        with urllib.request.urlopen(url, timeout=60) as r, open(mp3, "wb") as f:
            f.write(r.read())
        subprocess.check_call(["ffmpeg", "-y", "-loglevel", "error", "-i", mp3, "-ac", "1", "-ar", "24000", wav])
        log("extrait de reference de Rani pret")
        return wav
    except Exception as e:  # noqa: BLE001 - repli sur la voix par defaut
        log(f"extrait de reference de Rani indisponible ({type(e).__name__}), voix par defaut")
        return None


def venv_base() -> str:
    """Les venvs pesent plusieurs Go : sur Kaggle on les garde hors de
    /kaggle/working pour que la sortie du notebook reste petite."""
    if os.environ.get("PLUME_VENV_DIR"):
        return os.environ["PLUME_VENV_DIR"]
    if os.path.isdir("/kaggle/working"):
        return "/tmp/plume-venvs"
    return default_workdir()


def install(engines: set[str], base: str) -> dict:
    """Installe chaque moteur ; un moteur qui ne s'installe pas est ignore
    (ses voix sont sautees) au lieu d'arreter tout le lot."""
    if not shutil.which("ffmpeg"):
        subprocess.call(["apt-get", "install", "-y", "-qq", "ffmpeg"])
    os.makedirs(base, exist_ok=True)
    pys = {}
    if "qwen" in engines:
        try:
            pys["qwen"] = make_venv(os.path.join(base, "venv_qwen"), QWEN_REQS)
        except subprocess.CalledProcessError as e:
            log(f"installation qwen impossible : {e}")
    if "chatterbox" in engines:
        path = os.path.join(base, "venv_chatterbox")
        try:
            pys["chatterbox"] = make_venv(path, CHATTERBOX_REQS, TORCH_CU124)
        except subprocess.CalledProcessError:
            log("chatterbox : dependances figees impossibles, essai sans elles")
            try:
                py = make_venv(path, CHATTERBOX_NODEPS_REQS, TORCH_CU124)
                subprocess.check_call([py, "-m", "pip", "install", "-q", "--no-deps", "chatterbox-tts==0.1.4"])
                pys["chatterbox"] = py
            except subprocess.CalledProcessError as e:
                log(f"installation chatterbox impossible : {e}")
    return pys


# --------------------------------------------------------------------------- audio
def concat_wavs(paths: list[str], out: str, gap: float) -> list[float]:
    """Concatene les WAV (meme format) avec un silence ; renvoie les offsets (s)."""
    offsets, cursor = [], 0.0
    with wave.open(paths[0]) as w0:
        params = w0.getparams()
    sr, width, ch = params.framerate, params.sampwidth, params.nchannels
    silence = b"\x00" * int(sr * gap) * width * ch
    with wave.open(out, "wb") as dst:
        dst.setparams(params)
        for i, p in enumerate(paths):
            with wave.open(p) as w:
                if w.getframerate() != sr or w.getsampwidth() != width or w.getnchannels() != ch:
                    raise RuntimeError("formats WAV differents")
                frames = w.readframes(w.getnframes())
            offsets.append(round(cursor, 3))
            dst.writeframes(frames)
            cursor += len(frames) / (width * ch) / sr
            if i < len(paths) - 1:
                dst.writeframes(silence)
                cursor += gap
    return offsets


def to_mp3(wav: str, mp3: str) -> float:
    subprocess.check_call(["ffmpeg", "-loglevel", "error", "-y", "-i", wav, "-ac", "1", "-b:a", MP3_BITRATE, mp3])
    dur = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3], text=True)
    return float(dur.strip())


# --------------------------------------------------------------------------- upload
def upload_cloudinary(path: str, public_id: str, s: dict) -> str:
    import requests
    ts = int(time.time())
    to_sign = f"overwrite=true&public_id={public_id}&timestamp={ts}{s['CLOUDINARY_API_SECRET']}"
    sig = hashlib.sha1(to_sign.encode()).hexdigest()
    with open(path, "rb") as f:
        r = requests.post(
            f"https://api.cloudinary.com/v1_1/{s['CLOUDINARY_CLOUD_NAME']}/video/upload",
            data={"public_id": public_id, "overwrite": "true", "timestamp": ts, "api_key": s["CLOUDINARY_API_KEY"], "signature": sig},
            files={"file": f}, timeout=600)
    if r.status_code >= 400:
        # Message de Cloudinary (ex. « Invalid Signature », « Unknown API key ») :
        # il ne contient jamais le secret.
        raise RuntimeError(f"Cloudinary {r.status_code}: {r.text[:300]}")
    return r.json()["secure_url"]


def check_cloudinary(s: dict) -> bool:
    """Verifie la cle et le secret avant de lancer des heures de synthese."""
    import requests
    try:
        r = requests.get(f"https://api.cloudinary.com/v1_1/{s['CLOUDINARY_CLOUD_NAME']}/ping",
                         auth=(s["CLOUDINARY_API_KEY"], s["CLOUDINARY_API_SECRET"]), timeout=30)
    except Exception as e:  # noqa: BLE001 - reseau : on tente quand meme
        log(f"verification Cloudinary impossible ({type(e).__name__}), on continue")
        return True
    if r.status_code in (401, 403):
        log(f"cles Cloudinary refusees ({r.status_code}) : verifier CLOUDINARY_API_KEY et CLOUDINARY_API_SECRET "
            f"(nom du cloud : {s['CLOUDINARY_CLOUD_NAME']}). Aucun chapitre genere.")
        return False
    if r.status_code >= 400:
        log(f"verification Cloudinary : reponse {r.status_code}, on continue")
    else:
        log("cles Cloudinary valides")
    return True


def keep_failed_audio(mp3: str, public_id: str) -> str | None:
    """Envoi rate : l'audio reste dans la sortie du notebook au lieu d'etre perdu."""
    try:
        d = os.path.join(default_workdir(), "audios-non-envoyes")
        os.makedirs(d, exist_ok=True)
        dest = os.path.join(d, public_id.rsplit("/", 1)[-1] + ".mp3")
        shutil.copyfile(mp3, dest)
        return dest
    except OSError:
        return None


def upload_local(path: str, public_id: str, api: str, local_dir: str) -> str:
    os.makedirs(local_dir, exist_ok=True)
    name = public_id.replace("/", "_") + ".mp3"
    shutil.copyfile(path, os.path.join(local_dir, name))
    return f"{api.rstrip('/')}/premium-audio-local/{name}"


# --------------------------------------------------------------------------- jobs
def api_call(method: str, s: dict, path: str, **kw):
    import requests
    r = requests.request(method, s["PLUME_API_URL"].rstrip("/") + path,
                         headers={"Authorization": f"Bearer {s['PREMIUM_AUDIO_TOKEN']}"}, timeout=60, **kw)
    if r.status_code >= 400:
        raise RuntimeError(f"{method} {path} -> {r.status_code} {r.text[:200]}")
    return r.json()


def process(job: dict, voice: str, worker: Worker, args, s: dict) -> None:
    _, speaker = VOICES[voice]
    paragraphs = job["paragraphs"]
    partial = False
    if args.dry_run and (len(paragraphs) > 1 or len(paragraphs[0]) > 200):
        paragraphs, partial = [paragraphs[0][:200]], True
    t0 = time.time()
    log(f"chapitre {job['chapterId']} | voix {voice} | {len(paragraphs)} paragraphe(s)...")
    with tempfile.TemporaryDirectory() as tmp:
        wavs = []
        for i, text in enumerate(paragraphs):
            p = os.path.join(tmp, f"{i:05d}.wav")
            worker.synth(text, job["lang"], speaker, p)
            wavs.append(p)
        full = os.path.join(tmp, "chapter.wav")
        offsets = concat_wavs(wavs, full, PARAGRAPH_GAP_SEC)
        mp3 = os.path.join(tmp, "chapter.mp3")
        duration = to_mp3(full, mp3)
        if partial:
            keep = os.path.join(args.local_dir or ".", f"dryrun_{voice}.mp3")
            os.makedirs(os.path.dirname(os.path.abspath(keep)), exist_ok=True)
            shutil.copyfile(mp3, keep)
            log(f"dry-run partiel : {keep} ({duration:.1f}s), /complete non appele (chapitre a plusieurs paragraphes)")
            return
        public_id = f"{CLOUDINARY_FOLDER}/{job['chapterId']}_{voice}_{job['lang']}_{job['contentHash'][:10]}"
        try:
            url = (upload_local(mp3, public_id, s["PLUME_API_URL"], args.local_dir) if args.upload == "local"
                   else upload_cloudinary(mp3, public_id, s))
        except Exception:
            kept = keep_failed_audio(mp3, public_id)
            if kept:
                log(f"audio garde dans la sortie du notebook : {kept}")
            raise
    api_call("POST", s, "/api/premium-audio/complete", json={
        "chapterId": job["chapterId"], "voice": voice, "lang": job["lang"], "contentHash": job["contentHash"],
        "url": url, "durationSec": round(duration, 3), "paragraphOffsets": offsets})
    log(f"OK {job['chapterId']} {voice} {duration:.1f}s audio (genere en {time.time() - t0:.0f}s) -> {url}")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", nargs="?", default="run", choices=["run", "worker"])
    ap.add_argument("--engine", choices=["qwen", "chatterbox"])
    ap.add_argument("--device", default=None)
    ap.add_argument("--dry-run", action="store_true", help="CPU, 1 job, 1 paragraphe court")
    ap.add_argument("--upload", choices=["cloudinary", "local"], default="cloudinary")
    ap.add_argument("--local-dir", default="")
    ap.add_argument("--api", default="")
    ap.add_argument("--token", default="")
    ap.add_argument("--voices", default="")
    ap.add_argument("--only-chapter", default="", help="test : ne traiter que ce chapitre")
    ap.add_argument("--limit", type=int, default=10)
    ap.add_argument("--max-hours", type=float, default=SESSION_BUDGET_HOURS)
    ap.add_argument("--skip-install", action="store_true")
    ap.add_argument("--qwen-python", default="")
    ap.add_argument("--chatterbox-python", default="")
    args, _ = ap.parse_known_args()  # Kaggle peut ajouter ses propres arguments

    if args.mode == "worker":
        run_worker(args.engine, args.device or "cpu")
        return 0

    started = time.time()
    deadline = started + args.max_hours * 3600
    s = read_secrets(args)
    if not s["PLUME_API_URL"] or not s["PREMIUM_AUDIO_TOKEN"]:
        log("secrets trouves : " + (", ".join(k for k in SECRET_KEYS if s[k]) or "aucun"))
        log("PLUME_API_URL / PREMIUM_AUDIO_TOKEN manquants")
        return 2
    if args.upload == "cloudinary" and not all(s[k] for k in ("CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET")):
        log("cles Cloudinary manquantes (ou utiliser --upload=local en developpement)")
        return 2
    if args.upload == "local" and not args.local_dir:
        log("--upload=local exige --local-dir")
        return 2
    if args.upload == "cloudinary" and not args.dry_run and not check_cloudinary(s):
        return 2

    voices = [v for v in (args.voices.split(",") if args.voices else (["ryan"] if args.dry_run else list(VOICES))) if v in VOICES]
    device = args.device or ("cpu" if args.dry_run else "cuda")
    limit = 20 if args.only_chapter else (1 if args.dry_run else args.limit)
    engines = {VOICES[v][0] for v in voices}

    pys = {"qwen": args.qwen_python or sys.executable, "chatterbox": args.chatterbox_python or sys.executable}
    if not args.skip_install:
        pys = install(engines, venv_base())
        missing = [v for v in voices if VOICES[v][0] not in pys]
        if missing:
            log("voix sautees (moteur non installe) : " + ", ".join(missing))
        voices = [v for v in voices if VOICES[v][0] in pys]
        if not voices:
            log("aucun moteur installe")
            return 1

    if "chatterbox" in {VOICES[v][0] for v in voices} and not os.environ.get("PLUME_CHATTERBOX_REF"):
        ref = fetch_clara_ref(s, default_workdir())
        if ref:
            os.environ["PLUME_CHATTERBOX_REF"] = ref

    workers: dict[str, Worker] = {}
    done = failed = 0
    dead_engines: set[str] = set()
    skipped: set[tuple[str, str]] = set()  # (chapitre, voix) en echec : pas de nouvel essai ce lot
    try:
        while time.time() < deadline - JOB_SAFETY_MARGIN_SEC:
            jobs = api_call("GET", s, f"/api/premium-audio/jobs?limit={limit}")["jobs"]
            jobs = [j for j in jobs if any(v in voices for v in j["voices"])
                    and (not args.only_chapter or j["chapterId"] == args.only_chapter)]
            if not jobs:
                log("aucun chapitre a generer")
                break
            progressed = False
            for job in jobs:
                for voice in [v for v in job["voices"] if v in voices and (job["chapterId"], v) not in skipped
                              and VOICES[v][0] not in dead_engines]:
                    if time.time() > deadline - JOB_SAFETY_MARGIN_SEC:
                        log("budget de session atteint : arret propre")
                        return 0
                    engine = VOICES[voice][0]
                    try:
                        if engine not in workers:
                            workers[engine] = Worker(pys[engine], engine, device)
                        process(job, voice, workers[engine], args, s)
                        done += 1
                        progressed = True
                    except Exception as e:  # noqa: BLE001 - un job rate ne bloque pas le lot
                        failed += 1
                        skipped.add((job["chapterId"], voice))
                        log(f"ECHEC {job['chapterId']} {voice}: {e}")
                        traceback.print_exc(file=sys.stderr)
                        if "Cloudinary 401" in str(e):
                            log("Cloudinary refuse les cles : arret du lot (les chapitres suivants echoueraient aussi)")
                            return 1
                        if "n'a pas demarre" in str(e):
                            dead_engines.add(engine)  # inutile de relancer ce moteur a chaque chapitre
                            log(f"moteur {engine} abandonne pour ce lot")
                        if engine in workers and ("CUDA error" in str(e) or workers[engine].proc.poll() is not None):
                            workers.pop(engine).close()  # contexte CUDA casse : nouveau worker au prochain job
            if args.dry_run or not progressed:
                break
    finally:
        for w in workers.values():
            w.close()
        log(f"termine : {done} audio(s), {failed} echec(s), {(time.time() - started) / 60:.1f} min")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
