FROM python:3.11-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg espeak-ng \
    && rm -rf /var/lib/apt/lists/*

# Hugging Face Spaces : utilisateur non root d'UID 1000
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    HF_HOME=/home/user/.cache/huggingface \
    PYTHONUNBUFFERED=1
WORKDIR /home/user/app

COPY --chown=user requirements.txt .
RUN pip install --no-cache-dir --user torch==2.6.0 --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir --user -r requirements.txt

COPY --chown=user app.py voices.py ./
# Pre-telechargement du modele et des voix dans l'image (demarrage plus rapide)
RUN python -c "from kokoro import KPipeline; import voices; \
p=KPipeline(lang_code='f', repo_id='hexgrad/Kokoro-82M'); \
[p.load_voice(n.split(':')[0]) for v in voices.VOICES.values() for n in v['style'].split('+')]"

EXPOSE 7860
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "7860", "--workers", "1"]
