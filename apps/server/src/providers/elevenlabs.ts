import type { TtsHandlers, TtsProvider } from "./types.js";

/**
 * ElevenLabs HTTP TTS → PCM s16le @ 16 kHz (matches session playback).
 * Not held to the hosted Deepgram→Cartesia ~800 ms SLA.
 */
export class ElevenLabsTtsProvider implements TtsProvider {
  readonly name = "elevenlabs";

  constructor(
    private readonly apiKey: string,
    private readonly opts: {
      voiceId?: string;
      modelId?: string;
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

    const voiceId = this.opts.voiceId || "21m00Tcm4TlvDq8ikWAM";
    const modelId = this.opts.modelId || "eleven_turbo_v2_5";
    const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=pcm_16000`;

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "xi-api-key": this.apiKey,
          "content-type": "application/json",
          accept: "audio/pcm",
        },
        body: JSON.stringify({
          text: trimmed,
          model_id: modelId,
        }),
        signal,
      });

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`ElevenLabs TTS ${res.status}: ${body.slice(0, 200)}`);
      }

      const pcm = Buffer.from(await res.arrayBuffer());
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
