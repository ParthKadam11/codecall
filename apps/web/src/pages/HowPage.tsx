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
    <main className="shell max-w-2xl py-16 sm:py-20">
      <motion.div
        variants={staggerContainer}
        initial={reduce ? false : "initial"}
        animate="animate"
      >
        <motion.p className="type-meta text-mute" variants={staggerItem}>
          Product
        </motion.p>
        <motion.h1
          className="type-title mt-3 text-[clamp(2.25rem,5vw,2.85rem)] text-ink"
          variants={staggerItem}
        >
          How CodeCall works
        </motion.h1>
        <motion.p
          className="type-body mt-4 max-w-lg text-[16px] text-mute"
          variants={staggerItem}
        >
          Bring your own keys, then talk or type. Replies stay short. Secrets
          never leave your server.
        </motion.p>

        <motion.ol className="mt-12" variants={staggerContainer}>
          {rows.map(([title, body], i) => (
            <motion.li
              key={title}
              variants={staggerItem}
              className="grid grid-cols-[3rem_minmax(0,1fr)] gap-4 border-t border-rule/50 py-6 first:border-t-0 first:pt-0"
            >
              <span className="font-mono pt-1 text-[12px] font-semibold tabular-nums text-mute">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <p className="type-title text-[18px] text-ink">{title}</p>
                <p className="type-body mt-1.5 text-[15px] text-mute">{body}</p>
              </div>
            </motion.li>
          ))}
        </motion.ol>

        <motion.div className="mt-10" variants={staggerItem}>
          <Button variant="solid" asChild>
            <Link to="/session">Open session</Link>
          </Button>
        </motion.div>
      </motion.div>
    </main>
  );
}
