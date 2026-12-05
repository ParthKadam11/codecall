import type { SttHandlers, SttLiveSession, SttProvider } from "./types.js";

const SAMPLE_RATE = 16_000;
/** Flush utterance after this much quiet (cold / BYOK path; not held to 800 ms SLA). */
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

export type WhisperSttOpts = {
  /** Bearer token — required for OpenAI cloud; optional for local Whisper HTTP. */
  apiKey?: string;
  name?: string;
  model?: string;
};

/**
 * OpenAI-compatible transcriptions API (multipart WAV).
 * Used for local Whisper HTTP (`whisper-http`) and OpenAI BYOK (`openai`).
 * Buffers PCM and flushes on silence — not true live streaming STT.
 */
export class WhisperSttProvider implements SttProvider {
  readonly name: string;
  private readonly apiKey?: string;
  private readonly model: string;

  constructor(
    private readonly baseUrl: string,
    opts: WhisperSttOpts = {},
  ) {
    this.name = opts.name ?? "whisper-http";
    this.apiKey = opts.apiKey;
    this.model = opts.model ?? "whisper-1";
  }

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
      form.append("model", this.model);
      form.append("response_format", "json");

      const root = this.baseUrl.replace(/\/$/, "");
      const url = root.endsWith("/v1")
        ? `${root}/audio/transcriptions`
        : `${root}/v1/audio/transcriptions`;
      const headers: Record<string, string> = {};
      if (this.apiKey) headers.authorization = `Bearer ${this.apiKey}`;

      const res = await fetch(url, { method: "POST", headers, body: form });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(
          `${this.name} ${res.status}: ${body.slice(0, 200)}`,
        );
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

/** OpenAI cloud Whisper via BYOK (`OPENAI_API_KEY` / `LLM_API_KEY`). */
export function createOpenAiSttProvider(
  apiKey: string,
  baseUrl = "https://api.openai.com/v1",
): SttProvider {
  return new WhisperSttProvider(baseUrl, {
    apiKey,
    name: "openai",
    model: "whisper-1",
  });
}
