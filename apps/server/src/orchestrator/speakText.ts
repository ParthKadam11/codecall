import type { TtsProvider } from "../providers/types.js";
import { splitSpeakUnits } from "./sentenceFlush.js";

export type SpeakTextResult = {
  tTtsFirstMs?: number;
  charsSpoken: number;
};

/**
 * Sentence-flush text through TTS. Starts audio on the first unit (~sentence or 100 chars).
 */
export async function speakText(opts: {
  text: string;
  tts: TtsProvider;
  onAudio: (chunk: Buffer) => void;
  signal?: AbortSignal;
  startedAt?: number;
}): Promise<SpeakTextResult> {
  const units = splitSpeakUnits(opts.text, 100);
  let tTtsFirstMs: number | undefined;
  let charsSpoken = 0;
  const t0 = opts.startedAt ?? Date.now();

  for (const unit of units) {
    if (opts.signal?.aborted) {
      throw new Error("TTS aborted");
    }
    charsSpoken += unit.length;
    await opts.tts.synthesize(
      unit,
      {
        onAudio(chunk) {
          if (tTtsFirstMs == null) tTtsFirstMs = Date.now() - t0;
          opts.onAudio(chunk);
        },
        onDone() {},
        onError() {
          /* synthesize promise rejects */
        },
      },
      opts.signal,
    );
  }

  return { tTtsFirstMs, charsSpoken };
}
