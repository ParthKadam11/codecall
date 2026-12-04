# Cold ASR fallback. Point CodeCall WHISPER_URL at an OpenAI-compatible
# POST /v1/audio/transcriptions server. Keep this service stopped until needed.
FROM python:3.11-slim-bookworm

WORKDIR /app
RUN pip install --no-cache-dir "faster-whisper" "fastapi" "uvicorn" "python-multipart"

COPY server.py .
EXPOSE 8000
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8000"]
