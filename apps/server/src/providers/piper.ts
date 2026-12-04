import type { TtsHandlers, TtsProvider } from "./types.js";

/**
 * Cold Piper HTTP fallback.
 * POST {base}/api/tts JSON `{ text }` → audio/wav or raw PCM s16le.
 * Not held to the hosted ~800 ms SLA.
 */
export class PiperTtsProvider implements TtsProvider {
  readonly name = "piper-http";

  constructor(private readonly baseUrl: string) {}

  async synthesize(
    text: string,
    handlers: TtsHandlers,
    signal?: AbortSignal,
  ): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed) {
      handlers.onDone();
      return;
    }
    if (signal?.aborted) {
      const err = new Error("TTS aborted before start");
      handlers.onError(err);
      throw err;
    }

    const url = `${this.baseUrl.replace(/\/$/, "")}/api/tts`;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "audio/*" },
        body: JSON.stringify({ text: trimmed }),
        signal,
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`Piper HTTP ${res.status}: ${body.slice(0, 200)}`);
      }

      const buf = Buffer.from(await res.arrayBuffer());
      const mime = (res.headers.get("content-type") ?? "").toLowerCase();
      const pcm =
        mime.includes("wav") || buf.slice(0, 4).toString("ascii") === "RIFF"
          ? extractPcmFromWav(buf)
          : buf;

      const chunkSize = 3200; // 100 ms @ 16 kHz mono s16le
      for (let i = 0; i < pcm.length; i += chunkSize) {
        if (signal?.aborted) {
          const err = new Error("TTS aborted");
          handlers.onError(err);
          throw err;
        }
        handlers.onAudio(pcm.subarray(i, Math.min(i + chunkSize, pcm.length)));
      }
      handlers.onDone();
    } catch (err) {
      if (signal?.aborted) {
        handlers.onError(err instanceof Error ? err : new Error(String(err)));
        throw err;
      }
      handlers.onError(err instanceof Error ? err : new Error(String(err)));
      throw err;
    }
  }
}

function extractPcmFromWav(wav: Buffer): Buffer {
  if (wav.length < 44 || wav.slice(0, 4).toString("ascii") !== "RIFF") {
    return wav;
  }
  // Find "data" chunk
  let offset = 12;
  while (offset + 8 <= wav.length) {
    const id = wav.slice(offset, offset + 4).toString("ascii");
    const size = wav.readUInt32LE(offset + 4);
    if (id === "data") {
      return wav.subarray(offset + 8, offset + 8 + size);
    }
    offset += 8 + size;
  }
  return wav.subarray(44);
}
