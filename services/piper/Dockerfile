# Cold Piper TTS. Point CodeCall PIPER_URL here. Keep stopped until fallback.
FROM python:3.11-slim-bookworm

WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends curl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && pip install --no-cache-dir fastapi uvicorn

# Download a small en_US Piper voice + binary release when building.
ARG PIPER_TAG=2023.11.14-2
RUN curl -fsSL -o /tmp/piper.tar.gz \
  "https://github.com/rhasspy/piper/releases/download/${PIPER_TAG}/piper_amd64.tar.gz" \
  && mkdir -p /opt/piper \
  && tar -xzf /tmp/piper.tar.gz -C /opt/piper \
  && rm /tmp/piper.tar.gz \
  && curl -fsSL -o /opt/piper/en_US-lessac-medium.onnx \
  "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/en_US-lessac-medium.onnx" \
  && curl -fsSL -o /opt/piper/en_US-lessac-medium.onnx.json \
  "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/en_US-lessac-medium.onnx.json"

ENV PATH="/opt/piper/piper:${PATH}"
ENV PIPER_MODEL=/opt/piper/en_US-lessac-medium.onnx

COPY server.py .
EXPOSE 5000
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "5000"]
