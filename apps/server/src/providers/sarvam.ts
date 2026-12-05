import { OpenAiCompatibleLlmProvider } from "./openaiCompatible.js";
import type {
  LlmProvider,
  SttHandlers,
  SttLiveSession,
  SttProvider,
  TtsHandlers,
  TtsProvider,
} from "./types.js";

const SAMPLE_RATE = 16_000;
const SILENCE_FLUSH_MS = 1600;
const MAX_BUFFER_BYTES = SAMPLE_RATE * 2 * 30;

const DEFAULT_BASE = "https://api.sarvam.ai";

function pcm16ToWav(pcm: Buffer, sampleRate = SAMPLE_RATE): Buffer {
  const header = Buffer.alloc(44);
  const dataSize = pcm.length;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcm]);
}

function extractPcmFromWav(wav: Buffer): Buffer {
  if (wav.length < 44 || wav.slice(0, 4).toString("ascii") !== "RIFF") {
    return wav;
  }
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

/** Resample mono s16le PCM to 16 kHz when Sarvam returns another rate. */
function resampleTo16k(pcm: Buffer, fromRate: number): Buffer {
  if (fromRate === SAMPLE_RATE) return pcm;
  const inSamples = pcm.length / 2;
  const outSamples = Math.floor((inSamples * SAMPLE_RATE) / fromRate);
  const out = Buffer.alloc(outSamples * 2);
  for (let i = 0; i < outSamples; i++) {
    const src = (i * fromRate) / SAMPLE_RATE;
    const i0 = Math.floor(src);
    const i1 = Math.min(i0 + 1, inSamples - 1);
    const t = src - i0;
    const s0 = pcm.readInt16LE(i0 * 2);
    const s1 = pcm.readInt16LE(i1 * 2);
    out.writeInt16LE(Math.round(s0 * (1 - t) + s1 * t), i * 2);
  }
  return out;
}

export function createSarvamLlmProvider(opts: {
  apiKey: string;
  model?: string;
  baseUrl?: string;
}): LlmProvider {
  const root = (opts.baseUrl ?? DEFAULT_BASE).replace(/\/$/, "");
  // Chat Completions V2 is OpenAI-compatible.
  const baseUrl = root.endsWith("/v2") ? root : `${root}/v2`;
  return new OpenAiCompatibleLlmProvider({
    name: "sarvam",
    baseUrl,
    apiKey: opts.apiKey,
    model: opts.model ?? "sarvam-105b-conversations",
    bearerAuth: false,
    extraHeaders: {
      "api-subscription-key": opts.apiKey,
    },
  });
}

/**
 * Sarvam Saaras REST STT — buffers PCM, flushes on silence (not live WS).
 * POST /speech-to-text multipart.
 */
export class SarvamSttProvider implements SttProvider {
  readonly name = "sarvam";

  constructor(
    private readonly apiKey: string,
    private readonly opts: {
      baseUrl?: string;
      model?: string;
      mode?: string;
      languageCode?: string;
    } = {},
  ) {}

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
      if (pcm.length < SAMPLE_RATE) return;
      const wav = pcm16ToWav(pcm);
      const form = new FormData();
      form.append(
        "file",
        new Blob([new Uint8Array(wav)], { type: "audio/wav" }),
        "utterance.wav",
      );
      form.append("model", this.opts.model ?? "saaras:v4");
      form.append("mode", this.opts.mode ?? "transcribe");
      if (this.opts.languageCode) {
        form.append("language_code", this.opts.languageCode);
      }

      const root = (this.opts.baseUrl ?? DEFAULT_BASE).replace(/\/$/, "");
      const res = await fetch(`${root}/speech-to-text`, {
        method: "POST",
        headers: { "api-subscription-key": this.apiKey },
        body: form,
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`Sarvam STT ${res.status}: ${body.slice(0, 200)}`);
      }
      const json = (await res.json()) as { transcript?: string; text?: string };
      const text = (json.transcript ?? json.text ?? "").trim();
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

/**
 * Sarvam Bulbul TTS — POST /text-to-speech → base64 WAV chunks.
 */
export class SarvamTtsProvider implements TtsProvider {
  readonly name = "sarvam";

  constructor(
    private readonly apiKey: string,
    private readonly opts: {
      baseUrl?: string;
      model?: string;
      speaker?: string;
      languageCode?: string;
    } = {},
  ) {}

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

    const root = (this.opts.baseUrl ?? DEFAULT_BASE).replace(/\/$/, "");
    try {
      const res = await fetch(`${root}/text-to-speech`, {
        method: "POST",
        headers: {
          "api-subscription-key": this.apiKey,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          text: trimmed,
          target_language_code: this.opts.languageCode ?? "en-IN",
          language_code: this.opts.languageCode ?? "en-IN",
          model: this.opts.model ?? "bulbul:v4-flash",
          speaker: this.opts.speaker ?? "simran_en_customer",
        }),
        signal,
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`Sarvam TTS ${res.status}: ${body.slice(0, 200)}`);
      }

      const json = (await res.json()) as {
        audios?: string[];
        audio?: string;
      };
      const parts = json.audios?.length
        ? json.audios
        : json.audio
          ? [json.audio]
          : [];
      if (!parts.length) {
        throw new Error("Sarvam TTS returned no audio");
      }

      const wav = Buffer.concat(parts.map((b64) => Buffer.from(b64, "base64")));
      let sampleRate = SAMPLE_RATE;
      if (wav.length >= 44 && wav.slice(0, 4).toString("ascii") === "RIFF") {
        sampleRate = wav.readUInt32LE(24) || SAMPLE_RATE;
      }
      const pcm = resampleTo16k(extractPcmFromWav(wav), sampleRate);
      const chunkSize = 3200;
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
      handlers.onError(err instanceof Error ? err : new Error(String(err)));
      throw err;
    }
  }
}
