#!/usr/bin/env python3
"""PLUME - distillation de voix, etape B « train » / « export » (Colab ou Kaggle, GPU).

Fine-tuning Piper (OHF-Voice/piper1-gpl, piper-tts==1.8.0 fige) sur le dataset
LJSpeech produit par l'etape A, a partir du checkpoint francais fr_FR-siwis-medium
(rhasspy/piper-checkpoints, jeu de donnees SIWIS CC BY 4.0 -> attribution
obligatoire ; modele derive redistribuable, y compris commercialement).

Reprise : tout l'etat vit dans --work (Drive sur Colab, /kaggle/working sur Kaggle) :
  <work>/lightning_logs/.../checkpoints/last.ckpt   reprise exacte (epoque, optimiseur)
  <work>/config.json                                  config de la voix (ecrite a l'entrainement)
  <work>/export/fr_FR-plume_ryan-medium.onnx(.json)   modele final + samples/*.wav
Premiere session : --model.warmstart_ckpt siwis ; sessions suivantes : --ckpt_path last.ckpt.
Lightning s'arrete proprement a --budget (max_time) ; une epoque au plus est perdue.

Modes :
  train   (defaut) entraine jusqu'a --epochs ou --budget, puis exporte.
  export  exporte seulement le dernier checkpoint en ONNX + 5 extraits.
  setup   installe seulement (teste l'installation).

Local (CPU, mini dry-run) :
  python train.py train --dataset /tmp/ds --work /tmp/tr --epochs 1 --batch 2 --skip-install --device cpu
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request

PIPER_VERSION = "1.8.0"
PIPER_COMMIT = "639388b6317fc4731e91d53da42aea68fd4166ff"  # tag v1.8.0
CORE_PYX_URL = (f"https://raw.githubusercontent.com/OHF-Voice/piper1-gpl/{PIPER_COMMIT}"
                "/src/piper/train/vits/monotonic_align/core.pyx")
REQS = [f"piper-tts[train]=={PIPER_VERSION}", "lightning==2.6.6", "jsonargparse[signatures]==4.53.0",
        "librosa==0.11.0", "onnx==1.23.2", "onnxruntime==1.23.2", "cython==3.3.2", "soundfile==0.13.1"]
BASE_CKPT_URL = ("https://huggingface.co/datasets/rhasspy/piper-checkpoints/resolve/main/"
                 "fr/fr_FR/siwis/medium/epoch=815-step=671824.ckpt")
VOICE_NAME = "fr_FR-plume_ryan-medium"
ESPEAK_VOICE = "fr"
DEFAULT_EPOCHS = 400
DEFAULT_BATCH = 16           # T4 16 Go ; descendre a 8 si « CUDA out of memory »
DEFAULT_BUDGET_SEC = 3 * 3600 + 15 * 60   # Colab gratuit ~3-4 h ; Kaggle : --budget 39600
TEST_SENTENCES = [
    "Bonjour, je suis Ryan, la voix de PLUME.",
    "Il était une fois, dans un petit village au bord de la mer, une jeune fille qui rêvait de voyages.",
    "Qui a frappé à la porte à minuit ?",
    "Quelle magnifique journée, allons nous promener !",
    "Le train de huit heures quinze partira du quai numéro trois avec vingt minutes de retard.",
]
ATTRIBUTION = (
    "Voix PLUME Ryan (fr_FR-plume_ryan-medium). Modele Piper (VITS) affine a partir de "
    "fr_FR-siwis-medium (rhasspy/piper-checkpoints ; donnees SIWIS, Universite d'Edimbourg / "
    "Idiap, CC BY 4.0 ; base hifi_tts_92, Hi-Fi TTS CC BY 4.0), sur un audio synthetique genere "
    "par Qwen3-TTS-12Hz-0.6B-CustomVoice (Apache-2.0, locuteur Ryan) a partir de textes du "
    "domaine public (Project Gutenberg). Licence du modele derive : CC BY 4.0."
)


def log(*a):
    print("[distill-train]", *a, file=sys.stderr, flush=True)


def sh(cmd: list[str], **kw) -> int:
    log("$", " ".join(cmd))
    return subprocess.call(cmd, **kw)


# ------------------------------------------------------------------ installation
def install(py: str) -> None:
    subprocess.check_call([py, "-m", "pip", "install", "-q", *REQS])
    pkg = subprocess.check_output(
        [py, "-c", "import piper,os;print(os.path.dirname(piper.__file__))"], text=True).strip()
    ma = os.path.join(pkg, "train", "vits", "monotonic_align")
    if glob.glob(os.path.join(ma, "monotonic_align", "core*.so")):
        return
    # La roue PyPI n'embarque pas l'extension Cython : on la compile depuis le tag fige.
    urllib.request.urlretrieve(CORE_PYX_URL, os.path.join(ma, "core.pyx"))
    cythonize = os.path.join(os.path.dirname(py), "cythonize")
    subprocess.check_call([cythonize if os.path.exists(cythonize) else "cythonize", "-i", "core.pyx"], cwd=ma)
    os.makedirs(os.path.join(ma, "monotonic_align"), exist_ok=True)
    for so in glob.glob(os.path.join(ma, "core*.so")):
        shutil.move(so, os.path.join(ma, "monotonic_align", os.path.basename(so)))


def download(url: str, dest: str) -> str:
    if os.path.exists(dest) and os.path.getsize(dest) > 1_000_000:
        return dest
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    log(f"telechargement {url}")
    urllib.request.urlretrieve(url, dest + ".part")
    os.replace(dest + ".part", dest)
    return dest


# ------------------------------------------------------------------ helpers
def last_checkpoint(work: str) -> str | None:
    hits = glob.glob(os.path.join(work, "lightning_logs", "*", "checkpoints", "last*.ckpt"))
    return max(hits, key=os.path.getmtime) if hits else None


def prune_checkpoints(work: str, keep: int = 2) -> None:
    """Garde last.ckpt + les `keep` meilleurs val_mel (chaque fichier pese ~800 Mo)."""
    for d in glob.glob(os.path.join(work, "lightning_logs", "*", "checkpoints")):
        best = sorted(glob.glob(os.path.join(d, "*val_mel=*.ckpt")),
                      key=lambda p: float(p.rsplit("=", 1)[1][:-5]))
        for p in best[keep:] + glob.glob(os.path.join(d, "*val_mos=*.ckpt")):
            os.remove(p)
    versions = sorted(glob.glob(os.path.join(work, "lightning_logs", "version_*")), key=os.path.getmtime)
    for v in versions[:-1]:  # anciennes sessions : leur last.ckpt a ete repris
        if not glob.glob(os.path.join(v, "checkpoints", "*.ckpt")) or last_checkpoint(work) not in v:
            shutil.rmtree(v, ignore_errors=True)


def dataset_paths(dataset: str) -> tuple[str, str]:
    csv = os.path.join(dataset, "metadata_piper.csv")
    if not os.path.exists(csv):  # fabrique a partir du LJSpeech si besoin
        rows = [l.rstrip("\n").split("|") for l in open(os.path.join(dataset, "metadata.csv"), encoding="utf-8")]
        with open(csv, "w", encoding="utf-8") as f:
            f.writelines(f"{r[0]}.wav|{r[1]}\n" for r in rows if len(r) >= 2)
    return csv, os.path.join(dataset, "wavs")


# ------------------------------------------------------------------ etapes
def train(py: str, args) -> int:
    csv, wavs = dataset_paths(args.dataset)
    n = sum(1 for _ in open(csv, encoding="utf-8"))
    log(f"{n} extraits dans le dataset")
    os.makedirs(args.work, exist_ok=True)
    gpus = 0
    if args.device != "cpu":
        gpus = int(subprocess.check_output([py, "-c", "import torch;print(torch.cuda.device_count())"]).strip())
    cmd = [py, "-m", "piper.train", "fit",
           "--data.voice_name", VOICE_NAME, "--data.csv_path", csv, "--data.audio_dir", wavs,
           "--model.sample_rate", "22050", "--data.espeak_voice", ESPEAK_VOICE,
           "--data.cache_dir", args.data_cache or os.path.join(args.work, "cache"),
           "--data.config_path", os.path.join(args.work, "config.json"),
           "--data.batch_size", str(args.batch), "--trainer.max_epochs", str(args.epochs),
           "--trainer.default_root_dir", args.work,
           "--trainer.max_time", time.strftime("00:%H:%M:%S", time.gmtime(args.budget)),
           "--trainer.check_val_every_n_epoch", "5",
           "--trainer.precision", args.precision]
    if gpus >= 1:
        cmd += ["--trainer.accelerator", "gpu", "--trainer.devices", "1"]
    else:
        cmd += ["--trainer.accelerator", "cpu", "--data.num_test_examples", "1",
                "--data.validation_split", "0.34", "--model.mos_metric", "none"]
    last = last_checkpoint(args.work)
    if last:
        log(f"reprise depuis {last}")
        cmd += ["--ckpt_path", last]
    else:
        base = download(BASE_CKPT_URL, os.path.join(args.cache, "fr_FR-siwis-medium.ckpt"))
        cmd += ["--model.warmstart_ckpt", base]
    rc = sh(cmd)
    prune_checkpoints(args.work)
    if rc != 0:
        log(f"entrainement interrompu (code {rc}) ; relancer reprendra depuis last.ckpt")
        return rc
    return export(py, args)


def export(py: str, args) -> int:
    last = last_checkpoint(args.work)
    cfg = os.path.join(args.work, "config.json")
    if not last or not os.path.exists(cfg):
        log("aucun checkpoint/config a exporter")
        return 1
    out = os.path.join(args.work, "export")
    os.makedirs(os.path.join(out, "samples"), exist_ok=True)
    onnx = os.path.join(out, VOICE_NAME + ".onnx")
    rc = sh([py, "-m", "piper.train.export_onnx", "--checkpoint", last, "--output-file", onnx])
    if rc != 0:
        return rc
    config = json.load(open(cfg, encoding="utf-8"))
    config.setdefault("dataset", VOICE_NAME)
    config["plume"] = {"source_checkpoint": os.path.basename(last), "attribution": ATTRIBUTION,
                       "license": "CC-BY-4.0"}
    json.dump(config, open(onnx + ".json", "w", encoding="utf-8"), indent=2, ensure_ascii=False)
    open(os.path.join(out, "LICENSE-ATTRIBUTION.txt"), "w", encoding="utf-8").write(ATTRIBUTION + "\n")
    for i, text in enumerate(TEST_SENTENCES, 1):
        wav = os.path.join(out, "samples", f"extrait_{i}.wav")
        sh([py, "-m", "piper", "-m", onnx, "-c", onnx + ".json", "-f", wav, "--", text])
    size = os.path.getsize(onnx) / 1e6
    log(f"export termine : {onnx} ({size:.1f} Mo) + 5 extraits dans {out}/samples")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", nargs="?", default="train", choices=["train", "export", "setup"])
    ap.add_argument("--dataset", default=None, help="dossier LJSpeech (wavs/ + metadata.csv)")
    ap.add_argument("--work", default="/kaggle/working/train")
    ap.add_argument("--cache", default=None, help="cache du checkpoint de base (defaut : <work>/base)")
    ap.add_argument("--data-cache", default=None, help="cache phonemes/audio (local de preference)")
    ap.add_argument("--epochs", type=int, default=DEFAULT_EPOCHS)
    ap.add_argument("--batch", type=int, default=DEFAULT_BATCH)
    ap.add_argument("--budget", type=float, default=DEFAULT_BUDGET_SEC)
    ap.add_argument("--precision", default="32", help="32 (sur) ou 16-mixed (plus rapide)")
    ap.add_argument("--device", default="auto", choices=["auto", "cpu"])
    ap.add_argument("--skip-install", action="store_true")
    ap.add_argument("--python", default=sys.executable)
    args, _ = ap.parse_known_args()
    args.cache = args.cache or os.path.join(args.work, "base")

    if not args.skip_install:
        install(args.python)
    if args.mode == "setup":
        return 0
    if os.path.isdir("/kaggle/input") and not last_checkpoint(args.work):
        prev = glob.glob("/kaggle/input/**/train/lightning_logs", recursive=True)
        if prev:  # Kaggle : reprise depuis la version precedente de ce kernel
            shutil.copytree(os.path.dirname(prev[0]), args.work, dirs_exist_ok=True)
    if args.mode == "export":
        return export(args.python, args)
    if not args.dataset:  # Kaggle : sortie du kernel « generate » montee en entree
        hits = glob.glob("/kaggle/input/**/dataset/metadata.csv", recursive=True)
        if not hits:
            raise SystemExit("--dataset manquant (dossier avec wavs/ et metadata.csv)")
        args.dataset = os.path.dirname(hits[0])
    return train(args.python, args)


if __name__ == "__main__":
    sys.exit(main())
