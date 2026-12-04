import { AnimatePresence, motion, useReducedMotion } from "motion/react";

/** Quiet confirmation flash. */
export function ImpactFlash({ active }: { active: boolean }) {
  const reduce = useReducedMotion();
  if (reduce) return null;

  return (
    <AnimatePresence>
      {active ? (
        <motion.div
          key="impact"
          className="pointer-events-none fixed inset-0 z-[100] bg-blue/[0.08]"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 0] }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14, times: [0, 0.35, 1] }}
          aria-hidden
        />
      ) : null}
    </AnimatePresence>
  );
}
