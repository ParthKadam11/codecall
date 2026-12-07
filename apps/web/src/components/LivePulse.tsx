import { motion, useReducedMotion } from "motion/react";
import { cn } from "../lib/cn";

type LivePulseProps = {
  active: boolean;
  speaking?: boolean;
  className?: string;
};

/** Compact waveform that answers live call state. */
export function LivePulse({ active, speaking, className }: LivePulseProps) {
  const reduce = useReducedMotion();
  const bars = [0.35, 0.7, 1, 0.55, 0.85, 0.45, 0.65];

  return (
    <div
      className={cn(
        "flex h-7 items-end gap-[3px] rounded-full bg-fill/80 px-2.5 py-1.5",
        className,
      )}
      aria-hidden
    >
      {bars.map((base, i) => (
        <motion.span
          key={i}
          className="w-[3px] origin-bottom rounded-full bg-live"
          animate={
            reduce
              ? { height: 6, opacity: active ? 1 : 0.35 }
              : active
                ? {
                    height: [
                      4 + base * 8,
                      4 + base * (speaking ? 18 : 12),
                      4 + base * 6,
                      4 + base * (speaking ? 16 : 10),
                    ],
                    opacity: 1,
                  }
                : { height: 4, opacity: 0.35 }
          }
          transition={
            active && !reduce
              ? {
                  duration: speaking ? 0.55 : 0.9,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: i * 0.05,
                }
              : { duration: 0.25 }
          }
        />
      ))}
    </div>
  );
}
