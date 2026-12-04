import { motion, useReducedMotion } from "motion/react";
import { cn } from "../lib/cn";

type VoiceOrbProps = {
  state: "idle" | "listening" | "thinking" | "speaking" | "paused";
  className?: string;
};

const BARS = [0.35, 0.7, 1, 0.55, 0.9, 0.45, 0.75, 0.5, 0.85];

/** Compact voice state orb with equalizer bars. */
export function VoiceOrb({ state, className }: VoiceOrbProps) {
  const reduce = useReducedMotion();
  const active = state === "listening" || state === "speaking";
  const thinking = state === "thinking";

  return (
    <div
      className={cn(
        "relative flex size-14 items-center justify-center rounded-full bg-fill",
        className,
      )}
      aria-hidden
    >
      {(active || thinking) && !reduce ? (
        <motion.span
          className="absolute inset-0 rounded-full bg-ink/10"
          animate={{ scale: [1, 1.18, 1], opacity: [0.55, 0.15, 0.55] }}
          transition={{
            duration: state === "speaking" ? 0.9 : 1.4,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
      ) : null}
      <div className="relative z-[1] flex h-6 items-end gap-[3px]">
        {BARS.map((base, i) => (
          <motion.span
            key={i}
            className="w-[2.5px] origin-bottom rounded-full bg-ink"
            animate={
              reduce
                ? { height: 5, opacity: 0.35 }
                : active
                  ? {
                      height: [
                        4 + base * 6,
                        4 + base * (state === "speaking" ? 16 : 12),
                        4 + base * 5,
                        4 + base * (state === "speaking" ? 14 : 10),
                      ],
                      opacity: 1,
                    }
                  : thinking
                    ? {
                        height: [4, 4 + base * 10, 4],
                        opacity: [0.35, 1, 0.35],
                      }
                    : { height: 4, opacity: 0.3 }
            }
            transition={
              active || thinking
                ? {
                    duration: state === "speaking" ? 0.5 : thinking ? 1.1 : 0.85,
                    repeat: Infinity,
                    ease: "easeInOut",
                    delay: i * 0.04,
                  }
                : { duration: 0.2 }
            }
          />
        ))}
      </div>
    </div>
  );
}
