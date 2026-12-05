import type { TtsHandlers, TtsProvider } from "./types.js";

const OPENAI_PCM_RATE = 24_000;
const TARGET_RATE = 16_000;

/**
 * Downsample mono s16le PCM from 24 kHz (OpenAI) → 16 kHz (session playback).
 */
function downsample24kTo16k(pcm24: Buffer): Buffer {
  const inSamples = pcm24.length / 2;
  const outSamples = Math.floor((inSamples * TARGET_RATE) / OPENAI_PCM_RATE);
  const out = Buffer.alloc(outSamples * 2);
  for (let i = 0; i < outSamples; i++) {
    const src = (i * OPENAI_PCM_RATE) / TARGET_RATE;
    const i0 = Math.floor(src);
    const i1 = Math.min(i0 + 1, inSamples - 1);
    const t = src - i0;
    const s0 = pcm24.readInt16LE(i0 * 2);
    const s1 = pcm24.readInt16LE(i1 * 2);
    out.writeInt16LE(Math.round(s0 * (1 - t) + s1 * t), i * 2);
  }
  return out;
}

/**
 * OpenAI `/v1/audio/speech` BYOK TTS.
 * Requests raw PCM @ 24 kHz, downsamples to 16 kHz for the existing client path.
 * Not held to the hosted ~800 ms Deepgram→Cartesia SLA.
 */
export class OpenAiTtsProvider implements TtsProvider {
  readonly name = "openai";

  constructor(
    private readonly apiKey: string,
    private readonly opts: {
      baseUrl?: string;
      model?: string;
      voice?: string;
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

    const root = (this.opts.baseUrl ?? "https://api.openai.com/v1").replace(
      /\/$/,
      "",
    );
    const url = root.endsWith("/v1")
      ? `${root}/audio/speech`
      : `${root}/v1/audio/speech`;

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          "content-type": "application/json",
          accept: "application/octet-stream",
        },
        body: JSON.stringify({
          model: this.opts.model ?? "tts-1",
          voice: this.opts.voice ?? "alloy",
          input: trimmed,
          response_format: "pcm",
        }),
        signal,
      });

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`OpenAI TTS ${res.status}: ${body.slice(0, 200)}`);
      }

      const pcm24 = Buffer.from(await res.arrayBuffer());
      const pcm = downsample24kTo16k(pcm24);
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
      handlers.onError(err instanceof Error ? err : new Error(String(err)));
      throw err;
    }
  }
}
