# Self-hosted language detection worker (CPU): FFmpeg → Silero VAD → faster-whisper → PaddleOCR → FastText lid.176.
FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg libgl1 libglib2.0-0 curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
RUN curl -fsSL -o /app/lid.176.ftz https://dl.fbaipublicfiles.com/fasttext/supervised-models/lid.176.ftz
COPY main.py .
ENV FASTTEXT_MODEL=/app/lid.176.ftz WHISPER_MODEL=small POLL_SECONDS=15 BATCH=3
CMD ["python", "-u", "main.py"]
