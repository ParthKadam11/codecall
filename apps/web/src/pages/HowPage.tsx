import { motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/button";

const spring = { type: "spring" as const, stiffness: 380, damping: 32 };

const sections = [
  {
    title: "Ingest",
    body: "Public GitHub tarballs are downloaded by commit SHA, unpacked safely, and cached on disk. No git clone. No execution of repo code.",
  },
  {
    title: "Tools",
    body: "The agent can list files, read ranges, and search the cache. Citations point at real paths and line numbers.",
  },
  {
    title: "Voice path",
    body: "Deepgram live STT ends your turn. A fast LLM answers in one or two spoken sentences. Cartesia streams TTS with sentence flush.",
  },
  {
    title: "Cost control",
    body: "Voice slots and daily budgets live on the server. When voice is full, text keeps working on the same stack.",
  },
] as const;

export function HowPage() {
  const reduce = useReducedMotion();

  return (
    <div className="mx-auto max-w-[880px] px-5 py-12 sm:px-8 lg:py-16">
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={spring}
      >
        <p className="type-micro text-mute">/how</p>
        <h1 className="type-display mt-3 text-[clamp(2.2rem,5vw,3.4rem)] leading-[1.05]">
          How CodeCall works
        </h1>
        <p className="type-ui mt-4 max-w-2xl text-[1.05rem] leading-relaxed text-mute">
          Cascaded voice you own: mic and barge-in in the browser, keys and
          providers on the server. Built as a portfolio-grade Applied AI slice,
          not a black-box voice platform.
        </p>
      </motion.div>

      <div className="mt-12 space-y-0 border-t border-rule">
        {sections.map((section, i) => (
          <motion.article
            key={section.title}
            className="grid gap-3 border-b border-rule py-8 sm:grid-cols-[8rem_1fr] sm:gap-8"
            initial={reduce ? false : { opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ ...spring, delay: i * 0.04 }}
          >
            <h2 className="type-display text-[1.25rem]">{section.title}</h2>
            <p className="type-ui text-[1rem] leading-relaxed text-mute">
              {section.body}
            </p>
          </motion.article>
        ))}
      </div>

      <div className="mt-10">
        <Button variant="solid" asChild>
          <Link to="/session">Open a session</Link>
        </Button>
      </div>
    </div>
  );
}
