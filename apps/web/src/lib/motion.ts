/** Shared motion tokens (Emil Kowalski ease-out / product budgets). */

/** Strong ease-out for UI entrances and exits. */
export const easeOut = [0.23, 1, 0.32, 1] as const;

/** Strong ease-in-out for on-screen movement. */
export const easeInOut = [0.77, 0, 0.175, 1] as const;

/** @deprecated Use `easeOut`. Kept for older call sites. */
export const easeOutExpo = easeOut;

export const springSnappy = {
  type: "spring" as const,
  stiffness: 520,
  damping: 34,
  mass: 0.8,
};

export const springSoft = {
  type: "spring" as const,
  stiffness: 420,
  damping: 36,
  mass: 0.85,
};

export const springLayout = {
  type: "spring" as const,
  stiffness: 480,
  damping: 38,
};

/** Route swap: opacity only, under 300ms. */
export const pageSwap = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.18, ease: easeOut },
};

/** Marketing hero: non-uniform wave (lead travels more). Keep travel short on phones. */
const heroTravel =
  typeof window !== "undefined" &&
  window.matchMedia("(max-width: 639px)").matches
    ? 6
    : 12;

export const heroContainer = {
  initial: {},
  animate: {
    transition: {
      staggerChildren: 0.07,
      delayChildren: 0.02,
    },
  },
};

export const heroLead = {
  initial: { opacity: 0, y: heroTravel },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, ease: easeOut },
  },
};

export const heroSupport = {
  initial: { opacity: 0, y: Math.max(4, heroTravel - 4) },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.38, ease: easeOut },
  },
};

export const heroDecoration = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: { duration: 0.28, ease: easeOut },
  },
};

/** Content pages: one container entrance, children already there. */
export const contentEnter = {
  initial: { opacity: 0, y: 8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: easeOut },
  },
};

export const staggerContainer = {
  initial: {},
  animate: {
    transition: { staggerChildren: 0.05, delayChildren: 0.02 },
  },
};

export const staggerItem = {
  initial: { opacity: 0, y: 8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.32, ease: easeOut },
  },
};
