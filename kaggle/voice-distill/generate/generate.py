#!/usr/bin/env python3
"""PLUME - distillation de voix, etape A « generate » (Kaggle, GPU T4).

Lit le corpus (dataset Kaggle `plume-voice-distill-corpus`, fichier ryan_fr.tsv),
synthetise chaque phrase avec Qwen3-TTS 0.6B CustomVoice (locuteur Ryan, francais),
convertit en WAV 22050 Hz mono 16 bits, ecarte automatiquement les rates puis
ecrit un dataset LJSpeech dans /kaggle/working/dataset :

  dataset/wavs/<id>.wav
  dataset/metadata.csv          LJSpeech : id|texte|texte
  dataset/metadata_piper.csv    piper1-gpl : id.wav|texte
  dataset/rejects.tsv           id, tentative, raison (journal)
  dataset/manifest.json         compteurs + licences

Filtres : duree aberrante par rapport au nombre de caracteres, audio quasi muet,
silence interne trop long, saturation, puis transcription Whisper (small) :
WER <= MAX_WER. Chaque phrase ratee est retentee (Qwen echantillonne : une
nouvelle tentative donne un autre rendu) jusqu'a MAX_ATTEMPTS fois.

Reprise : chaque WAV est ecrit des qu'il est valide et metadata.csv est complete
ligne par ligne. Si la session s'arrete, relancer le kernel : la sortie de la
version precedente (montee en entree via kernel_sources) est recopiee et seules
les phrases manquantes sont traitees. Budget temps : arret propre avant 12 h.

Un seul fichier (Kaggle ne pousse que `code_file`). Mode par defaut =
orchestrateur (installe un venv fige puis relance ce script en mode `work`).

Test local (CPU, 3 phrases) :
  python generate.py --skip-install --device cpu --limit 3 \
      --corpus ../corpus/ryan_fr.tsv --out /tmp/ds --whisper openai/whisper-tiny
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import time
import unicodedata

QWEN_MODEL = "Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice"
SPEAKER = "Ryan"
LANGUAGE = "French"
WHISPER_MODEL = "openai/whisper-small"
TARGET_SR = 22050
EDGE_PAD_SEC = 0.12          # silence garde au debut et a la fin apres rognage
TRIM_TOP_DB = 40
MIN_SEC_PER_CHAR, MAX_SEC_PER_CHAR = 0.035, 0.16
MAX_CLIP_SEC = 15.0          # Piper ecarte les phrases longues (lot plus gros)
MAX_INNER_SILENCE_SEC = 1.2
MIN_RMS = 0.008
MAX_CLIPPED_RATIO = 0.002
MAX_WER = 0.25
MAX_ATTEMPTS = 3
SESSION_BUDGET_SEC = 11 * 3600   # Kaggle coupe a 12 h
BATCH_GPU, BATCH_CPU = 8, 1

# Versions figees (venv avec --system-site-packages : torch CUDA de Kaggle reutilise).
REQS = ["qwen-tts==0.1.1", "transformers==4.57.3", "accelerate==1.12.0",
        "soundfile==0.13.1", "librosa==0.11.0", "soxr==1.0.0"]

LICENSES = {
    "audio_source": f"{QWEN_MODEL} (Apache-2.0), locuteur {SPEAKER}",
    "texte": "romans francais du domaine public (Project Gutenberg), voir corpus/prepare_corpus.py",
    "whisper": f"{WHISPER_MODEL} (MIT), filtrage uniquement",
}


def log(*a):
    print("[distill-gen]", *a, file=sys.stderr, flush=True)


# --------------------------------------------------------------------- texte / WER
_UNITS = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix",
          "onze", "douze", "treize", "quatorze", "quinze", "seize"]
_TENS = {2: "vingt", 3: "trente", 4: "quarante", 5: "cinquante", 6: "soixante"}


def num_to_words(n: int) -> str:
    """Entier (0..999 999) en toutes lettres (orthographe 1990 simplifiee, sans tirets)."""
    if n < 17:
        return _UNITS[n]
    if n < 20:
        return "dix " + _UNITS[n - 10]
    if n < 70:
        t, u = divmod(n, 10)
        return _TENS[t] + ("" if u == 0 else " et un" if u == 1 else " " + _UNITS[u])
    if n < 80:
        return "soixante " + ("et onze" if n == 71 else num_to_words(n - 60))
    if n < 100:
        return "quatre vingt" + ("s" if n == 80 else " " + num_to_words(n - 80))
    if n < 1000:
        c, r = divmod(n, 100)
        head = "cent" if c == 1 else _UNITS[c] + " cent" + ("s" if r == 0 else "")
        return head + ("" if r == 0 else " " + num_to_words(r))
    k, r = divmod(n, 1000)
    head = "mille" if k == 1 else num_to_words(k) + " mille"
    return head + ("" if r == 0 else " " + num_to_words(r))


def norm_words(text: str) -> list[str]:
    s = unicodedata.normalize("NFC", text.lower()).replace("’", "'")
    s = re.sub(r"\d+", lambda m: " " + num_to_words(int(m.group())) + " " if len(m.group()) < 7 else " ", s)
    s = s.replace("œ", "oe").replace("æ", "ae")
    s = unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-z' ]", " ", s.replace("-", " "))
    s = re.sub(r"\b(\w+)'", r"\1 ", s)  # l'homme -> l homme
    return s.split()


def wer(ref: str, hyp: str) -> float:
    r, h = norm_words(ref), norm_words(hyp)
    if not r:
        return 0.0 if not h else 1.0
    prev = list(range(len(h) + 1))
    for i, rw in enumerate(r, 1):
        cur = [i] + [0] * len(h)
        for j, hw in enumerate(h, 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (rw != hw))
        prev = cur
    return prev[-1] / len(r)


# --------------------------------------------------------------------- audio checks
def postprocess(audio, sr: int):
    """Mono float -> 22050 Hz, rognage des bords ; renvoie (audio, None) ou (None, raison)."""
    import librosa
    import numpy as np

    audio = np.asarray(audio, dtype=np.float32).reshape(-1)
    if audio.size == 0 or not np.isfinite(audio).all():
        return None, "audio vide ou invalide"
    if sr != TARGET_SR:
        audio = librosa.resample(audio, orig_sr=sr, target_sr=TARGET_SR, res_type="soxr_hq")
    trimmed, (a, b) = librosa.effects.trim(audio, top_db=TRIM_TOP_DB)
    pad = int(EDGE_PAD_SEC * TARGET_SR)
    audio = audio[max(0, a - pad): min(len(audio), b + pad)]
    if float(np.sqrt(np.mean(trimmed ** 2))) < MIN_RMS:
        return None, "quasi muet"
    peak = float(np.max(np.abs(audio)))
    if np.mean(np.abs(audio) > 0.999) > MAX_CLIPPED_RATIO:
        return None, "saturation"
    if peak > 0.95:
        audio = audio * (0.95 / peak)
    intervals = librosa.effects.split(audio, top_db=TRIM_TOP_DB)
    gaps = [(intervals[i + 1][0] - intervals[i][1]) / TARGET_SR for i in range(len(intervals) - 1)]
    if gaps and max(gaps) > MAX_INNER_SILENCE_SEC:
        return None, f"silence interne {max(gaps):.1f}s"
    return audio, None


def check_duration(text: str, n_samples: int) -> str | None:
    sec = n_samples / TARGET_SR
    chars = len(re.sub(r"\s+", " ", text))
    if sec > MAX_CLIP_SEC:
        return f"trop long ({sec:.1f}s)"
    ratio = sec / max(chars, 1)
    if not MIN_SEC_PER_CHAR <= ratio <= MAX_SEC_PER_CHAR:
        return f"duree aberrante ({sec:.1f}s pour {chars} car.)"
    return None


# --------------------------------------------------------------------- dataset I/O
def load_corpus(path: str) -> list[tuple[str, str]]:
    rows = []
    for line in open(path, encoding="utf-8"):
        parts = line.rstrip("\n").split("\t")
        if len(parts) >= 2 and parts[0] and parts[1]:
            if "|" in parts[1]:
                raise ValueError(f"caractere | interdit dans {parts[0]}")
            rows.append((parts[0], parts[1]))
    return rows


def find_input(pattern: str) -> str | None:
    hits = sorted(glob.glob(os.path.join("/kaggle/input", "**", pattern), recursive=True))
    return hits[0] if hits else None


def restore_previous(out: str) -> None:
    """Recopie la sortie d'une session precedente (entree kernel_sources) si besoin."""
    if os.path.exists(os.path.join(out, "metadata.csv")):
        return
    prev = find_input("dataset/metadata.csv")
    if not prev:
        return
    src = os.path.dirname(prev)
    log(f"reprise depuis {src}")
    shutil.copytree(src, out, dirs_exist_ok=True)


def read_done(out: str) -> tuple[set[str], dict[str, int]]:
    done, attempts = set(), {}
    meta = os.path.join(out, "metadata.csv")
    if os.path.exists(meta):
        for line in open(meta, encoding="utf-8"):
            uid = line.split("|", 1)[0]
            if uid and os.path.exists(os.path.join(out, "wavs", uid + ".wav")):
                done.add(uid)
    rej = os.path.join(out, "rejects.tsv")
    if os.path.exists(rej):
        for line in open(rej, encoding="utf-8"):
            uid = line.split("\t", 1)[0]
            attempts[uid] = attempts.get(uid, 0) + 1
    return done, attempts


def finalize(out: str, corpus_size: int) -> dict:
    """Reecrit metadata.csv sans doublons + metadata_piper.csv + manifest.json."""
    import soundfile as sf

    rows, seen = [], set()
    meta = os.path.join(out, "metadata.csv")
    if os.path.exists(meta):
        for line in open(meta, encoding="utf-8"):
            parts = line.rstrip("\n").split("|")
            wav = os.path.join(out, "wavs", parts[0] + ".wav")
            if len(parts) == 3 and parts[0] not in seen and os.path.exists(wav):
                seen.add(parts[0])
                rows.append(parts)
    rows.sort()
    total = 0.0
    for uid, *_ in rows:
        total += sf.info(os.path.join(out, "wavs", uid + ".wav")).duration
    with open(meta, "w", encoding="utf-8") as f:
        f.writelines(f"{u}|{t}|{n}\n" for u, t, n in rows)
    with open(os.path.join(out, "metadata_piper.csv"), "w", encoding="utf-8") as f:
        f.writelines(f"{u}.wav|{t}\n" for u, t, _ in rows)
    manifest = {"speaker": SPEAKER, "language": "fr", "sample_rate": TARGET_SR, "clips": len(rows),
                "corpus": corpus_size, "hours": round(total / 3600, 3), "licenses": LICENSES,
                "complete": len(rows) >= corpus_size}
    json.dump(manifest, open(os.path.join(out, "manifest.json"), "w"), indent=2, ensure_ascii=False)
    return manifest


# --------------------------------------------------------------------- travail
def run_work(args) -> int:
    import numpy as np
    import soundfile as sf
    import torch
    from qwen_tts import Qwen3TTSModel
    from transformers import pipeline

    start = time.time()
    out = args.out
    os.makedirs(os.path.join(out, "wavs"), exist_ok=True)
    restore_previous(out)
    corpus_path = args.corpus or find_input("ryan_fr.tsv")
    if not corpus_path:
        raise SystemExit("corpus ryan_fr.tsv introuvable (dataset plume-voice-distill-corpus attache ?)")
    corpus = load_corpus(corpus_path)
    if args.limit:
        corpus = corpus[: args.limit]
    done, attempts = read_done(out)
    todo = [(u, t) for u, t in corpus if u not in done and attempts.get(u, 0) < MAX_ATTEMPTS]
    log(f"{len(corpus)} phrases, {len(done)} deja faites, {len(todo)} a traiter")

    dev = args.device
    dtype = torch.float16 if dev == "cuda" else torch.float32
    tts = Qwen3TTSModel.from_pretrained(QWEN_MODEL, device_map=dev, dtype=dtype)
    asr = None
    if args.whisper != "none":
        asr = pipeline("automatic-speech-recognition", model=args.whisper, device=dev,
                       torch_dtype=dtype, generate_kwargs={"language": "french", "task": "transcribe"})
    batch = args.batch or (BATCH_GPU if dev == "cuda" else BATCH_CPU)
    meta_f = open(os.path.join(out, "metadata.csv"), "a", encoding="utf-8")
    rej_f = open(os.path.join(out, "rejects.tsv"), "a", encoding="utf-8")
    ok = bad = 0
    queue = list(todo)
    while queue:
        if time.time() - start > args.budget:
            log("budget de session atteint : arret propre (relancer pour continuer)")
            break
        chunk, queue = queue[:batch], queue[batch:]
        texts = [t for _, t in chunk]
        try:
            wavs, sr = tts.generate_custom_voice(text=texts, language=[LANGUAGE] * len(texts),
                                                 speaker=[SPEAKER] * len(texts))
        except Exception as e:  # noqa: BLE001 - on journalise et on passe au lot suivant
            log(f"echec synthese du lot {chunk[0][0]} : {type(e).__name__}: {e}")
            wavs, sr = [None] * len(chunk), TARGET_SR
        for (uid, text), raw in zip(chunk, wavs):
            reason, audio = "synthese en echec", None
            if raw is not None:
                audio, reason = postprocess(raw, sr)
            if audio is not None:
                reason = check_duration(text, len(audio))
            if audio is not None and reason is None and asr is not None:
                hyp = asr({"raw": audio.astype(np.float32), "sampling_rate": TARGET_SR})["text"]
                score = wer(text, hyp)
                if score > MAX_WER:
                    reason = f"WER {score:.2f} : {hyp.strip()[:120]}"
            if reason is None:
                sf.write(os.path.join(out, "wavs", uid + ".wav"), audio, TARGET_SR, subtype="PCM_16")
                meta_f.write(f"{uid}|{text}|{text}\n")
                meta_f.flush()
                ok += 1
                continue
            bad += 1
            attempts[uid] = attempts.get(uid, 0) + 1
            rej_f.write(f"{uid}\t{attempts[uid]}\t{reason}\n")
            rej_f.flush()
            if attempts[uid] < MAX_ATTEMPTS:
                queue.append((uid, text))
        if (ok + bad) % 100 < batch:
            el = time.time() - start
            log(f"{ok} ok, {bad} rejets, {len(queue)} restants, {el / 60:.0f} min")
    meta_f.close()
    rej_f.close()
    manifest = finalize(out, len(corpus))
    log(f"termine : {json.dumps(manifest, ensure_ascii=False)}")
    return 0


# --------------------------------------------------------------------- orchestrateur
def make_venv(path: str) -> str:
    py = os.path.join(path, "bin", "python")
    if not os.path.exists(py):
        subprocess.check_call([sys.executable, "-m", "venv", "--system-site-packages", path])
    subprocess.check_call([py, "-m", "pip", "install", "-q", *REQS])
    return py


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", nargs="?", default="run", choices=["run", "work"])
    ap.add_argument("--device", default=None)
    ap.add_argument("--corpus", default=None)
    ap.add_argument("--out", default="/kaggle/working/dataset")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--batch", type=int, default=0)
    ap.add_argument("--budget", type=float, default=SESSION_BUDGET_SEC)
    ap.add_argument("--whisper", default=WHISPER_MODEL, help="modele Whisper, ou 'none'")
    ap.add_argument("--skip-install", action="store_true")
    ap.add_argument("--python", default=None, help="interpreteur du venv (avec --skip-install)")
    ap.add_argument("--no-venv", action="store_true", help="installe dans l'interpreteur courant (Colab)")
    args, _ = ap.parse_known_args()  # Kaggle ajoute parfois ses propres arguments

    if args.mode == "work":
        if args.device is None:
            import torch
            args.device = "cuda" if torch.cuda.is_available() else "cpu"
        return run_work(args)

    py = args.python or sys.executable
    if args.no_venv and not args.skip_install:
        subprocess.check_call([py, "-m", "pip", "install", "-q", *REQS])
    elif not args.skip_install:
        py = make_venv("/kaggle/tmp/venv_distill" if os.path.isdir("/kaggle") else ".venv_distill")
    cmd = [py, os.path.abspath(__file__), "work", "--out", args.out, "--budget", str(args.budget),
           "--whisper", args.whisper, "--limit", str(args.limit), "--batch", str(args.batch)]
    for flag, val in (("--device", args.device), ("--corpus", args.corpus)):
        if val:
            cmd += [flag, val]
    return subprocess.call(cmd)


if __name__ == "__main__":
    sys.exit(main())
