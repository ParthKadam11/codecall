import { useEffect, useState } from "react";
import { Cpu, FileCode2, KeyRound, Mic, Package } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { ThinkingOrb, type OrbState } from "thinking-orbs";
import { useTheme } from "../hooks/useTheme";
import {
  heroContainer,
  heroDecoration,
  heroLead,
  heroSupport,
} from "../lib/motion";
import "../components/landing/home.css";

const ORB_CYCLE: OrbState[] = ["listening", "composing", "listening", "searching"];

const FLOW = [
  { icon: Mic, label: "Ask by voice" },
  { icon: Package, label: "Index @ SHA" },
  { icon: FileCode2, label: "Cite real files" },
  { icon: KeyRound, label: "BYOK keys" },
  { icon: Cpu, label: "Local models" },
] as const;

export function HomePage() {
  const reduce = useReducedMotion();
  const { theme } = useTheme();
  const orbTheme = theme === "dark" ? "dark" : "light";
  const [orbState, setOrbState] = useState<OrbState>("listening");

  useEffect(() => {
    if (reduce) {
      setOrbState("listening");
      return;
    }
    let i = 0;
    const id = window.setInterval(() => {
      i = (i + 1) % ORB_CYCLE.length;
      setOrbState(ORB_CYCLE[i]!);
    }, 3200);
    return () => window.clearInterval(id);
  }, [reduce]);

  const status =
    orbState === "composing"
      ? "Speaking"
      : orbState === "searching"
        ? "Searching index"
        : "Listening";

  return (
    <main className="shell home">
      <motion.section
        className="home-hero"
        variants={heroContainer}
        initial={reduce ? false : "initial"}
        animate="animate"
      >
        <motion.div className="home-copy" variants={heroLead}>
          <h1 className="home-title">Talk to any public GitHub repo</h1>
          <p className="home-lead">
            Short spoken answers with real file cites. Bring your own keys. They
            stay on your server.
          </p>
        </motion.div>

        <motion.div className="home-stage" aria-hidden variants={heroSupport}>
          <div className="home-orb-wrap">
            <div className="home-orb-glow" />
            <div className="home-orb-frame">
              <ThinkingOrb
                state={orbState}
                size={64}
                theme={orbTheme}
                speed={1.05}
                className="home-orb-canvas"
              />
            </div>
            <motion.div className="home-chip" data-pos="tl" variants={heroDecoration}>
              <span className="home-chip-dot" />
              {status}
            </motion.div>
            <motion.div className="home-chip" data-pos="br" variants={heroDecoration}>
              source/index.ts:66
            </motion.div>
          </div>
        </motion.div>

        <motion.ul
          className="home-flow"
          aria-label="Product capabilities"
          variants={heroSupport}
        >
          {FLOW.map((item, i) => {
            const Icon = item.icon;
            return (
              <li key={item.label}>
                {i > 0 ? <span aria-hidden className="home-flow-rule" /> : null}
                <span className="home-flow-item">
                  <Icon className="size-3.5" strokeWidth={2} aria-hidden />
                  <span>{item.label}</span>
                </span>
              </li>
            );
          })}
        </motion.ul>
      </motion.section>
    </main>
  );
}
