"""Minimal Piper HTTP TTS for cold fallback: POST /api/tts → audio/wav."""

from __future__ import annotations

import os
import subprocess
import tempfile
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

app = FastAPI()
PIPER_BIN = os.environ.get("PIPER_BIN", "piper")
PIPER_MODEL = os.environ.get("PIPER_MODEL", "/opt/piper/en_US-lessac-medium.onnx")


class TtsBody(BaseModel):
    text: str


@app.get("/health")
def health() -> dict[str, str]:
    return {"ok": "true"}


@app.post("/api/tts")
def tts(body: TtsBody) -> Response:
    text = body.text.strip()
    if not text:
        raise HTTPException(400, "empty text")
    if not Path(PIPER_MODEL).exists():
        raise HTTPException(500, f"model missing: {PIPER_MODEL}")

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        out = tmp.name
    try:
        proc = subprocess.run(
            [PIPER_BIN, "--model", PIPER_MODEL, "--output_file", out],
            input=text.encode("utf-8"),
            capture_output=True,
            check=False,
            timeout=60,
        )
        if proc.returncode != 0:
            raise HTTPException(
                500,
                proc.stderr.decode("utf-8", errors="replace")[:400] or "piper failed",
            )
        data = Path(out).read_bytes()
        return Response(content=data, media_type="audio/wav")
    finally:
        Path(out).unlink(missing_ok=True)
