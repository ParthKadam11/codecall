import { ArrowRight, FileSearch, Mic, Radio } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
import { SignalField } from "../components/SignalField";
import { Button } from "../components/ui/button";

const spring = { type: "spring" as const, stiffness: 380, damping: 32 };

const steps = [
  {
    icon: FileSearch,
    title: "Index a repo",
    body: "Paste a public GitHub URL. We fetch the tarball by SHA and cache it.",
  },
  {
    icon: Mic,
    title: "Talk or type",
    body: "Deepgram listens live. Text mode shares the same tools and memory.",
  },
  {
    icon: Radio,
    title: "Hear grounded answers",
    body: "Cartesia speaks short replies that cite real files and lines.",
  },
] as const;

export function HomePage() {
  const reduce = useReducedMotion();

  return (
    <div>
      <section className="mx-auto grid max-w-[1440px] gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-14 lg:px-10 lg:py-24">
        <div className="flex flex-col gap-6">
          <motion.p
            className="type-micro text-cobalt"
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={spring}
          >
            Applied voice AI for codebases
          </motion.p>
          <motion.h1
            className="type-brand max-w-[10ch] text-[clamp(3.75rem,11vw,7.5rem)] text-ink"
            initial={reduce ? false : { opacity: 0, y: 36, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ ...spring, delay: 0.05 }}
          >
            CodeCall
          </motion.h1>
          <motion.p
            className="type-display max-w-[18ch] text-[clamp(1.35rem,2.8vw,2rem)] leading-[1.1] text-ink"
            initial={reduce ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...spring, delay: 0.12 }}
          >
            Talk to any public GitHub repo.
          </motion.p>
          <motion.p
            className="type-ui max-w-md text-[1.05rem] leading-relaxed text-mute"
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...spring, delay: 0.18 }}
          >
            Index once, then ask by voice or text. The agent searches the cache
            and answers with citations — no invented paths.
          </motion.p>
          <motion.div
            className="flex flex-wrap gap-3 pt-1"
            initial={reduce ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...spring, delay: 0.24 }}
          >
            <Button variant="solid" size="lg" asChild>
              <Link to="/session">
                Open session
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </Button>
            <Button variant="ghost" size="lg" asChild>
              <Link to="/how">How it works</Link>
            </Button>
          </motion.div>
        </div>

        <motion.div
          initial={reduce ? false : { opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...spring, delay: 0.2 }}
        >
          <SignalField className="min-h-[260px] lg:min-h-[380px]" active speaking={false} />
        </motion.div>
      </section>

      <section className="border-y border-rule/70 bg-snow/60">
        <div className="mx-auto grid max-w-[1440px] gap-0 px-5 sm:px-8 lg:grid-cols-3 lg:px-10">
          {steps.map((step, i) => (
            <motion.article
              key={step.title}
              className="border-b border-rule/70 py-10 last:border-b-0 lg:border-b-0 lg:border-r lg:border-rule/70 lg:px-8 lg:py-14 lg:first:pl-0 lg:last:border-r-0 lg:last:pr-0"
              initial={reduce ? false : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ ...spring, delay: i * 0.06 }}
            >
              <step.icon className="mb-4 size-5 text-cobalt" aria-hidden />
              <h2 className="type-display mb-2 text-[1.35rem]">{step.title}</h2>
              <p className="type-ui max-w-sm text-[0.98rem] leading-relaxed text-mute">
                {step.body}
              </p>
            </motion.article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-10 lg:py-24">
        <div className="flex flex-col items-start justify-between gap-8 border border-ink/20 bg-ink px-6 py-10 text-snow sm:flex-row sm:items-center sm:px-10">
          <div className="max-w-xl">
            <h2 className="type-display text-[clamp(1.6rem,3vw,2.2rem)] leading-tight">
              Ready when the repo is.
            </h2>
            <p className="type-ui mt-2 text-[1rem] text-snow/70">
              Open a session, load a public URL, and start talking.
            </p>
          </div>
          <Button
            variant="signal"
            size="lg"
            className="border-snow bg-snow text-ink hover:border-cobalt hover:bg-cobalt hover:text-snow"
            asChild
          >
            <Link to="/session">
              Go to /session
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
