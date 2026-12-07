import { motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/button";
import { staggerContainer, staggerItem } from "../lib/motion";

const rows = [
  [
    "Keys",
    "Bring your own LLM and voice keys. They stay on the server for your live session.",
  ],
  [
    "Index",
    "We pull a public GitHub tarball and cache it by commit SHA. No reckless full clones.",
  ],
  [
    "Ask",
    "Voice and text share the same tools, history, and cite rules.",
  ],
  [
    "Cite",
    "Answers only name files and lines that exist in the indexed tree.",
  ],
] as const;

export function HowPage() {
  const reduce = useReducedMotion();

  return (
    <main className="shell page-y max-w-2xl">
      <motion.div
        variants={staggerContainer}
        initial={reduce ? false : "initial"}
        animate="animate"
      >
        <motion.h1
          className="font-display text-[clamp(1.85rem,4.5vw,2.75rem)] font-bold leading-[1.05] tracking-[-0.04em] text-ink"
          variants={staggerItem}
        >
          How it works
        </motion.h1>
        <motion.p
          className="type-body mt-3 max-w-lg text-[15px] text-mute sm:text-[16px]"
          variants={staggerItem}
        >
          Bring your own keys, then talk or type. Replies stay short. Secrets
          never leave your server.
        </motion.p>

        <motion.ol className="mt-8 sm:mt-10" variants={staggerContainer}>
          {rows.map(([title, body], i) => (
            <motion.li
              key={title}
              variants={staggerItem}
              className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 border-t border-rule py-5 first:border-t-0 first:pt-0"
            >
              <span className="font-mono pt-1 text-[12px] font-semibold tabular-nums text-mute">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <p className="type-title text-[16px] text-ink sm:text-[17px]">{title}</p>
                <p className="type-body mt-1.5 text-[14px] text-mute sm:text-[15px]">{body}</p>
              </div>
            </motion.li>
          ))}
        </motion.ol>

        <motion.div className="mt-8" variants={staggerItem}>
          <Button variant="solid" asChild>
            <Link to="/signup">Sign up</Link>
          </Button>
        </motion.div>
      </motion.div>
    </main>
  );
}
