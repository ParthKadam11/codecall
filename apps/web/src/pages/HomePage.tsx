import { motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
import { BrandMark } from "../components/BrandMark";
import { Button } from "../components/ui/button";
import { staggerContainer, staggerItem } from "../lib/motion";

export function HomePage() {
  const reduce = useReducedMotion();

  return (
    <main className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-5xl flex-col justify-center px-5 py-20 sm:px-6">
      <motion.div
        className="max-w-xl"
        variants={staggerContainer}
        initial={reduce ? false : "initial"}
        animate="animate"
      >
        <motion.div variants={staggerItem} className="mb-6">
          <BrandMark className="size-14" />
        </motion.div>
        <motion.p className="type-meta mb-5 text-mute" variants={staggerItem}>
          Voice over code
        </motion.p>
        <motion.h1
          className="type-display text-[clamp(3rem,9vw,5.5rem)] text-ink"
          variants={staggerItem}
        >
          CodeCall
        </motion.h1>
        <motion.p
          className="type-body mt-5 max-w-md text-[18px] text-mute sm:text-[19px]"
          variants={staggerItem}
        >
          Ask a public GitHub repo out loud. Bring your own provider keys — we
          don’t host model spend. Short answers, real file cites.
        </motion.p>
        <motion.div
          className="mt-10 flex flex-wrap items-center gap-3"
          variants={staggerItem}
        >
          <Button variant="solid" size="lg" asChild>
            <Link to="/session">Start</Link>
          </Button>
          <Button variant="quiet" size="lg" asChild>
            <Link to="/how">How it works</Link>
          </Button>
        </motion.div>
      </motion.div>

      <motion.div
        className="mt-20 grid max-w-5xl gap-8 border-t border-rule/60 pt-10 sm:grid-cols-3"
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      >
        {[
          ["Index", "Tarball at a SHA."],
          ["Ask", "Voice or text."],
          ["Cite", "Real paths only."],
        ].map(([title, body]) => (
          <div key={title}>
            <p className="type-title text-[17px] text-ink">{title}</p>
            <p className="type-body mt-1 text-[14px] text-mute">{body}</p>
          </div>
        ))}
      </motion.div>
    </main>
  );
}
