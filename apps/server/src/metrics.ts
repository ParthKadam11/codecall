import type { TurnTiming } from "@codecall/shared";

const MAX = 200;
const turns: TurnTiming[] = [];

export function recordTurnTiming(timing: TurnTiming): void {
  turns.push(timing);
  if (turns.length > MAX) turns.shift();
}

function percentile(sorted: number[], p: number): number | null {
  if (!sorted.length) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx] ?? null;
}

export function latencySnapshot() {
  const noToolHosted = turns.filter(
    (t) => t.path === "hosted" && (t.tToolMs == null || t.tToolMs === 0) && t.tTtsFirstMs != null,
  );
  const tts = noToolHosted
    .map((t) => t.tTtsFirstMs!)
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);

  return {
    samples: turns.length,
    noToolHostedSamples: tts.length,
    noToolHostedTtsFirstMs: {
      p50: percentile(tts, 50),
      p90: percentile(tts, 90),
      targetP50Ms: 800,
      meetsTarget:
        tts.length >= 5 && percentile(tts, 50) != null
          ? (percentile(tts, 50) as number) <= 800
          : null,
    },
    recent: turns.slice(-10),
  };
}
