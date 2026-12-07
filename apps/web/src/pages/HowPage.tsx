import { motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/button";
import { useAuth } from "../hooks/useAuth";
import { contentEnter } from "../lib/motion";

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
    "Voice and text share the same tools, history, and cite rules. Hosted path (Deepgram → Groq → Cartesia) typically lands first audio around 0.6s.",
  ],
  [
    "Cite",
    "Answers only name files and lines that exist in the indexed tree.",
  ],
] as const;

export function HowPage() {
  const reduce = useReducedMotion();
  const { ready, signedIn } = useAuth();

  return (
    <main className="shell page-y safe-pb max-w-2xl">
      <motion.div
        initial={reduce ? false : contentEnter.initial}
        animate={contentEnter.animate}
      >
        <h1 className="font-display text-[clamp(1.85rem,4.5vw,2.75rem)] font-bold leading-[1.05] tracking-[-0.04em] text-ink">
          How it works
        </h1>
        <p className="type-body mt-3 max-w-lg text-[15px] text-mute sm:text-[16px]">
          Bring your own keys, then talk or type. Replies stay short. Secrets
          never leave your server.
        </p>

        <ol className="mt-8 sm:mt-10">
          {rows.map(([title, body], i) => (
            <li
              key={title}
              className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 border-t border-rule py-5 first:border-t-0 first:pt-0"
            >
              <span className="font-mono pt-1 text-[12px] font-semibold tabular-nums text-mute">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <p className="type-title text-[16px] text-ink sm:text-[17px]">
                  {title}
                </p>
                <p className="type-body mt-1.5 text-[14px] text-mute sm:text-[15px]">
                  {body}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-8">
          {ready ? (
            <Button variant="solid" asChild>
              {signedIn ? (
                <Link to="/session">Go to session</Link>
              ) : (
                <Link to="/signup">Sign up</Link>
              )}
            </Button>
          ) : null}
        </div>
      </motion.div>
    </main>
  );
}
