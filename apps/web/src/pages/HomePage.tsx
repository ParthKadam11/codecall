import { motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
import { BrandMark } from "../components/BrandMark";
import { Button } from "../components/ui/button";
import { staggerContainer, staggerItem } from "../lib/motion";

export function HomePage() {
  const reduce = useReducedMotion();

  return (
    <main className="shell relative flex min-h-[calc(100vh-3.5rem)] flex-col justify-center gap-14 py-16 lg:flex-row lg:items-center lg:gap-16 lg:py-20">
      <motion.div
        className="max-w-xl flex-1"
        variants={staggerContainer}
        initial={reduce ? false : "initial"}
        animate="animate"
        data-enter
      >
        <motion.div variants={staggerItem} className="mb-7">
          <BrandMark className="size-12" />
        </motion.div>
        <motion.h1
          className="type-display text-[clamp(3.25rem,8vw,5.75rem)] text-ink"
          variants={staggerItem}
        >
          CodeCall
        </motion.h1>
        <motion.p
          className="type-body mt-5 max-w-md text-[17px] text-mute sm:text-[18px]"
          variants={staggerItem}
        >
          Paste a public GitHub repo. Ask out loud or in text. Answers stay
          short and cite real files. Keys stay on your server.
        </motion.p>
        <motion.div
          className="mt-9 flex flex-wrap items-center gap-3"
          variants={staggerItem}
        >
          <Button variant="solid" size="lg" asChild>
            <Link to="/session">Open session</Link>
          </Button>
          <Button variant="quiet" size="lg" asChild>
            <Link to="/how">How it works</Link>
          </Button>
        </motion.div>
        <motion.ul
          className="mt-12 grid max-w-lg gap-5 border-t border-rule/50 pt-8 sm:grid-cols-3"
          variants={staggerItem}
        >
          {[
            ["Index", "Tarball at a commit SHA"],
            ["Ask", "Voice or text, same tools"],
            ["Cite", "Paths that exist only"],
          ].map(([title, body]) => (
            <li key={title}>
              <p className="type-title text-[15px] text-ink">{title}</p>
              <p className="type-body mt-1 text-[13px] text-mute">{body}</p>
            </li>
          ))}
        </motion.ul>
      </motion.div>

      <motion.div
        className="relative w-full max-w-lg flex-1 lg:max-w-none"
        initial={reduce ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.12, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        aria-hidden
      >
        <div className="panel overflow-hidden shadow-[0_24px_60px_rgba(16,20,28,0.12)]">
          <div className="flex items-center gap-2 border-b border-rule/40 px-3.5 py-2.5">
            <span className="size-2 rounded-sm bg-live" />
            <span className="type-meta text-mute">Session</span>
            <span className="ml-auto chip text-mute">Online</span>
          </div>
          <div className="border-b border-rule/40 px-3.5 py-3">
            <p className="type-meta text-mute">Repository</p>
            <p className="mt-1.5 font-mono text-[12px] font-medium tracking-[-0.02em] text-ink">
              sindresorhus/is
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="chip text-ink">Cached</span>
              <span className="chip text-mute">17 files</span>
            </div>
          </div>
          <div className="space-y-3 bg-fog/40 px-3.5 py-4">
            <div className="ml-auto max-w-[85%] rounded-xl bg-accent px-3.5 py-2.5 text-fog">
              <p className="text-[11px] font-semibold text-fog/65">You</p>
              <p className="mt-0.5 text-[13px] font-medium leading-snug">
                Where are named exports defined?
              </p>
            </div>
            <div className="max-w-[90%] rounded-xl bg-elevated px-3.5 py-2.5 text-ink shadow-[inset_0_0_0_1px_var(--rule)]">
              <p className="text-[11px] font-semibold text-mute">CodeCall</p>
              <p className="mt-0.5 text-[13px] font-medium leading-snug">
                Named exports live in source/index.ts beside the type guards.
              </p>
              <p className="mt-1.5 font-mono text-[10px] font-medium text-mute">
                source/index.ts:66
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 border-t border-rule/40 px-3.5 py-2.5">
            <div className="h-9 flex-1 rounded-lg border border-rule/60 bg-elevated px-3 text-[12px] leading-9 text-mute">
              Message the repo
            </div>
            <div className="h-9 rounded-lg bg-accent px-3 text-[12px] font-semibold leading-9 text-fog">
              Send
            </div>
          </div>
        </div>
      </motion.div>
    </main>
  );
}
