import type { SttHandlers, SttLiveSession, SttProvider } from "./types.js";

const SAMPLE_RATE = 16_000;
/** Flush utterance after this much quiet (cold path; not held to 800 ms SLA). */
const SILENCE_FLUSH_MS = 1600;
const MAX_BUFFER_BYTES = SAMPLE_RATE * 2 * 30; // ~30s PCM16 mono

function pcm16ToWav(pcm: Buffer, sampleRate = SAMPLE_RATE): Buffer {
  const header = Buffer.alloc(44);
  const dataSize = pcm.length;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcm]);
}

/**
 * Cold faster-whisper HTTP fallback.
 * Expects OpenAI-compatible POST {base}/v1/audio/transcriptions (multipart file).
 * Buffers PCM and flushes on silence — not a true live STT.
 */
export class WhisperSttProvider implements SttProvider {
  readonly name = "whisper-http";

  constructor(private readonly baseUrl: string) {}

  async connect(handlers: SttHandlers): Promise<SttLiveSession> {
    let closed = false;
    let buffer = Buffer.alloc(0);
    let flushTimer: ReturnType<typeof setTimeout> | null = null;
    let inFlight: Promise<void> | null = null;

    const clearFlush = () => {
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
    };

    const transcribe = async (pcm: Buffer) => {
      if (pcm.length < SAMPLE_RATE) return; // <0.5s — ignore noise blips
      const wav = pcm16ToWav(pcm);
      const form = new FormData();
      form.append(
        "file",
        new Blob([new Uint8Array(wav)], { type: "audio/wav" }),
        "utterance.wav",
      );
      form.append("model", "whisper-1");
      form.append("response_format", "json");

      const url = `${this.baseUrl.replace(/\/$/, "")}/v1/audio/transcriptions`;
      const res = await fetch(url, { method: "POST", body: form });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`Whisper HTTP ${res.status}: ${body.slice(0, 200)}`);
      }
      const json = (await res.json()) as { text?: string };
      const text = (json.text ?? "").trim();
      if (text) handlers.onFinal(text);
    };

    const flush = () => {
      clearFlush();
      if (closed || buffer.length === 0) return;
      const pcm = buffer;
      buffer = Buffer.alloc(0);
      inFlight = transcribe(pcm)
        .catch((err) => {
          handlers.onError(err instanceof Error ? err : new Error(String(err)));
        })
        .finally(() => {
          inFlight = null;
        });
    };

    const scheduleFlush = () => {
      clearFlush();
      flushTimer = setTimeout(flush, SILENCE_FLUSH_MS);
    };

    handlers.onOpen?.();

    return {
      sendPcm16(chunk: Buffer) {
        if (closed || chunk.length === 0) return;
        if (buffer.length + chunk.length > MAX_BUFFER_BYTES) {
          // Drop oldest half to stay bounded
          buffer = buffer.subarray(Math.floor(buffer.length / 2));
        }
        buffer = Buffer.concat([buffer, chunk]);
        handlers.onPartial("(listening…)");
        scheduleFlush();
      },
      close() {
        closed = true;
        clearFlush();
        flush();
        void inFlight;
      },
    };
  }
}
