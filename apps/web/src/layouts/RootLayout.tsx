import { Agentation } from "agentation";
import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { SiteHeader } from "../components/site-header";
import { pageSwap } from "../lib/motion";

export function RootLayout() {
  const location = useLocation();
  const reduce = useReducedMotion();

  return (
    <div className="flex min-h-dvh flex-col bg-fog">
      <SiteHeader />
      <div className="relative flex min-h-0 flex-1 flex-col">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={location.pathname}
            className="flex w-full min-h-[calc(100dvh-3.5rem-env(safe-area-inset-top,0px))] flex-1 flex-col"
            initial={reduce ? false : pageSwap.initial}
            animate={pageSwap.animate}
            exit={reduce ? undefined : pageSwap.exit}
            transition={pageSwap.transition}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </div>
      {import.meta.env.DEV ? <Agentation appName="CodeCall" /> : null}
    </div>
  );
}
