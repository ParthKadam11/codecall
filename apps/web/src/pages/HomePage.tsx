import { motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/button";

export function HomePage() {
  const reduce = useReducedMotion();

  return (
    <main className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-5xl flex-col items-center justify-center px-5 text-center sm:px-6">
      <motion.h1
        className="text-[clamp(2.75rem,8vw,5rem)] font-semibold tracking-[-0.045em] text-ink"
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      >
        CodeCall
      </motion.h1>
      <motion.p
        className="mt-3 max-w-md text-[19px] leading-snug text-mute sm:text-[21px]"
        initial={reduce ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
      >
        Talk to any public GitHub repo.
      </motion.p>
      <motion.div
        className="mt-8"
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
      >
        <Button variant="solid" size="lg" asChild>
          <Link to="/session">Start</Link>
        </Button>
      </motion.div>
    </main>
  );
}
