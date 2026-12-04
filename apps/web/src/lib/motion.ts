/** Shared motion curves — design-engineering springs. */

export const easeOutExpo = [0.16, 1, 0.3, 1] as const;

export const springSnappy = {
  type: "spring" as const,
  stiffness: 520,
  damping: 34,
  mass: 0.8,
};

export const springSoft = {
  type: "spring" as const,
  stiffness: 380,
  damping: 32,
  mass: 0.9,
};

export const springLayout = {
  type: "spring" as const,
  stiffness: 420,
  damping: 36,
};

export const pageEnter = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.55, ease: easeOutExpo },
};

export const staggerContainer = {
  initial: {},
  animate: {
    transition: { staggerChildren: 0.06, delayChildren: 0.04 },
  },
};

export const staggerItem = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.45, ease: easeOutExpo },
};
