import type { ServerEvent } from "@codecall/shared";
import { budget } from "../budget.js";
import type { TtsProvider } from "../providers/types.js";
import { speakText } from "./speakText.js";

/** Spec: tool/search turns should play filler by ~700 ms if still waiting. */
export const TOOL_FILLER_MS = 700;

const LINES = [
  "Let me look.",
  "One moment.",
  "Checking the repo.",
] as const;

export type ToolFillerHandle = {
  /** Cancel a pending filler, or abort one already speaking. */
  cancel: () => void;
  /** True if filler audio was started. */
  started: () => boolean;
};

/**
 * Arm a voice filler for long tool turns. If tools finish before TOOL_FILLER_MS,
 * nothing plays. If they run longer, speak a short line once so the call is not silent.
 */
export function armToolFiller(opts: {
  tts: TtsProvider;
  onAudio: (chunk: Buffer) => void;
  emit: (event: ServerEvent) => void;
  turnId: string;
  signal?: AbortSignal;
  delayMs?: number;
}): ToolFillerHandle {
  let started = false;
  let cancelled = false;
  const abort = new AbortController();
  const delay = opts.delayMs ?? TOOL_FILLER_MS;
  const line = LINES[Math.floor(Math.random() * LINES.length)]!;

  const onParentAbort = () => {
    cancelled = true;
    abort.abort();
  };
  opts.signal?.addEventListener("abort", onParentAbort, { once: true });

  const timer = setTimeout(() => {
    void (async () => {
      if (cancelled || opts.signal?.aborted || abort.signal.aborted) return;
      started = true;
      opts.emit({ type: "speak", text: line, turnId: opts.turnId });
      try {
        const spoken = await speakText({
          text: line,
          tts: opts.tts,
          onAudio: opts.onAudio,
          signal: abort.signal,
        });
        if (spoken.charsSpoken > 0) {
          budget.recordVoiceSpend(spoken.charsSpoken * 0.000015);
        }
      } catch {
        /* aborted or TTS error — final answer still proceeds */
      }
    })();
  }, delay);

  return {
    cancel() {
      cancelled = true;
      clearTimeout(timer);
      abort.abort();
      opts.signal?.removeEventListener("abort", onParentAbort);
    },
    started: () => started,
  };
}
