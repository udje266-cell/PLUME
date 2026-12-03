"""Serveur de voix PLUME : synthese vocale (Kokoro-82M, CPU) exposee en HTTP.

POST /tts  {text, lang, voice}  -> audio/mpeg
GET  /health                    -> etat du serveur
GET  /voices                    -> voix disponibles
Authentification : en-tete Authorization: Bearer <VOICE_SERVER_TOKEN>.
"""
from __future__ import annotations

import asyncio
import hmac
import io
import logging
import os
import subprocess
import time

import numpy as np
import soundfile as sf
import torch
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from voices import DEFAULT_VOICE, VOICES

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("plume-voice")

SAMPLE_RATE = 24000
MAX_CHARS = int(os.environ.get("MAX_CHARS", "5000"))
MAX_QUEUE = int(os.environ.get("MAX_QUEUE", "8"))
MP3_BITRATE = os.environ.get("MP3_BITRATE", "64k")
TOKEN = os.environ.get("VOICE_SERVER_TOKEN", "")
KOKORO_REPO = "hexgrad/Kokoro-82M"

app = FastAPI(title="PLUME voice server", docs_url=None, redoc_url=None)
_lock = asyncio.Lock()          # une seule synthese lourde a la fois
_waiting = 0
_pipelines: dict[str, object] = {}


class TTSRequest(BaseModel):
    text: str = Field(min_length=1)
    lang: str = Field(default="fr", pattern="^(fr|en)$")
    voice: str | None = None


def require_token(authorization: str = Header(default="")) -> None:
    if not TOKEN:
        raise HTTPException(503, "VOICE_SERVER_TOKEN non configure sur le serveur")
    expected = f"Bearer {TOKEN}"
    if not hmac.compare_digest(authorization.encode(), expected.encode()):
        raise HTTPException(401, "Jeton invalide")


def _pipeline(lang_code: str):
    from kokoro import KPipeline
    if lang_code not in _pipelines:
        shared = next(iter(_pipelines.values())).model if _pipelines else True
        _pipelines[lang_code] = KPipeline(lang_code=lang_code, repo_id=KOKORO_REPO, model=shared)
    return _pipelines[lang_code]


def _style(pipe, spec: str):
    """'a' ou 'a:0.6+b:0.4' -> nom de voix ou melange pondere des styles."""
    if "+" not in spec:
        return spec
    total = None
    for part in spec.split("+"):
        name, weight = part.split(":")
        vec = pipe.load_voice(name) * float(weight)
        total = vec if total is None else total + vec
    return total


def _synthesize(text: str, voice_id: str) -> bytes:
    cfg = VOICES[voice_id]
    pipe = _pipeline(cfg["kokoro_lang"])
    chunks = [a.numpy() for _, _, a in pipe(text, voice=_style(pipe, cfg["style"]), speed=cfg["speed"])]
    if not chunks:
        raise ValueError("Aucun audio produit")
    buf = io.BytesIO()
    sf.write(buf, np.concatenate(chunks), SAMPLE_RATE, format="WAV")
    proc = subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-i", "pipe:0", "-ac", "1", "-b:a", MP3_BITRATE, "-f", "mp3", "pipe:1"],
        input=buf.getvalue(), capture_output=True, check=True, timeout=120,
    )
    return proc.stdout


@app.on_event("startup")
async def warmup() -> None:
    torch.set_num_threads(max(1, os.cpu_count() or 1))
    if not TOKEN:
        log.warning("VOICE_SERVER_TOKEN absent : /tts refusera toutes les requetes")
    await asyncio.to_thread(_synthesize, "Bonjour.", DEFAULT_VOICE["fr"])
    await asyncio.to_thread(_synthesize, "Hello.", DEFAULT_VOICE["en"])
    log.info("Modeles charges")


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "engine": "kokoro-82m", "busy": _lock.locked(), "waiting": _waiting,
            "voices": len(VOICES)}


@app.get("/voices")
async def voices() -> dict:
    return {"voices": [{"id": k, "lang": v["lang"], "name": v["name"], "gender": v["gender"]}
                       for k, v in VOICES.items()]}


@app.post("/tts", dependencies=[Depends(require_token)])
async def tts(req: TTSRequest) -> Response:
    global _waiting
    text = req.text.strip()
    if not text or len(text) > MAX_CHARS:
        raise HTTPException(413, f"Texte vide ou trop long (max {MAX_CHARS} caracteres)")
    voice_id = req.voice or DEFAULT_VOICE[req.lang]
    if voice_id not in VOICES or VOICES[voice_id]["lang"] != req.lang:
        raise HTTPException(400, "Voix inconnue pour cette langue")
    if _waiting >= MAX_QUEUE:
        raise HTTPException(429, "Serveur occupe, reessayez plus tard")
    _waiting += 1
    try:
        async with _lock:
            started = time.time()
            mp3 = await asyncio.to_thread(_synthesize, text, voice_id)
    except Exception:
        log.exception("Echec de synthese")
        raise HTTPException(500, "Echec de la synthese vocale") from None
    finally:
        _waiting -= 1
    log.info("tts voice=%s chars=%d %.1fs", voice_id, len(text), time.time() - started)
    return Response(content=mp3, media_type="audio/mpeg")
