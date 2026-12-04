import { AnimatePresence, motion, useReducedMotion } from "motion/react";

/** One-frame punch of contrast — impact frame. */
export function ImpactFlash({ active }: { active: boolean }) {
  const reduce = useReducedMotion();
  if (reduce) return null;

  return (
    <AnimatePresence>
      {active ? (
        <motion.div
          key="impact"
          className="pointer-events-none fixed inset-0 z-[100] bg-cobalt/25 mix-blend-multiply"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 0] }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.09, times: [0, 0.35, 1], ease: "linear" }}
          aria-hidden
        />
      ) : null}
    </AnimatePresence>
  );
}
