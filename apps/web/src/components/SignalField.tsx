import { motion, useReducedMotion } from "motion/react";
import { useMemo } from "react";
import { cn } from "../lib/cn";

type SignalFieldProps = {
  active: boolean;
  speaking: boolean;
  className?: string;
};

export function SignalField({ active, speaking, className }: SignalFieldProps) {
  const reduce = useReducedMotion();
  const bars = useMemo(() => Array.from({ length: 28 }, (_, i) => i), []);

  return (
    <div
      className={cn(
        "relative isolate overflow-hidden border border-ink/20 bg-gradient-to-br from-white/70 via-snow/40 to-fog",
        className,
      )}
      aria-hidden
    >
      <motion.div
        className="absolute -right-10 -top-16 size-56 rounded-full bg-cobalt/10 blur-2xl"
        animate={
          reduce
            ? undefined
            : {
                x: speaking ? [0, 18, -8, 0] : active ? [0, 10, 0] : 0,
                y: speaking ? [0, -12, 8, 0] : active ? [0, 6, 0] : 0,
                opacity: active ? 0.9 : 0.35,
              }
        }
        transition={{
          duration: speaking ? 2.4 : 5.5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />

      <div className="absolute inset-0 flex items-end justify-between gap-[3px] px-5 pb-5 pt-10">
        {bars.map((i) => {
          const base = 18 + ((i * 37) % 42);
          const peak = speaking ? base + 38 : active ? base + 18 : base * 0.45;
          return (
            <motion.span
              key={i}
              className="w-full origin-bottom rounded-[1px] bg-ink/80"
              style={{ height: `${base}%` }}
              animate={
                reduce
                  ? { height: `${active ? base : base * 0.4}%`, opacity: 0.55 }
                  : {
                      height: [
                        `${base * 0.55}%`,
                        `${peak}%`,
                        `${base * 0.7}%`,
                        `${base * 0.55}%`,
                      ],
                      opacity: active ? [0.35, 0.95, 0.55, 0.35] : 0.22,
                      backgroundColor: speaking
                        ? [
                            "rgba(18,21,26,0.75)",
                            "rgba(37,88,214,0.95)",
                            "rgba(18,21,26,0.75)",
                          ]
                        : "rgba(18,21,26,0.75)",
                    }
              }
              transition={{
                duration: speaking ? 0.55 + (i % 5) * 0.08 : 1.6 + (i % 7) * 0.12,
                repeat: Infinity,
                ease: "easeInOut",
                delay: i * 0.03,
              }}
            />
          );
        })}
      </div>

      <motion.div
        className="absolute left-5 top-4 type-micro text-mute"
        animate={{ opacity: active ? 1 : 0.55 }}
      >
        {speaking ? "speaking" : active ? "listening" : "standby"}
      </motion.div>
    </div>
  );
}
