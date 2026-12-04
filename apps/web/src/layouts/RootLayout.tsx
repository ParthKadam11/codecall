import { Agentation } from "agentation";
import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { SiteHeader } from "../components/site-header";
import { easeOutExpo } from "../lib/motion";

export function RootLayout() {
  const location = useLocation();
  const reduce = useReducedMotion();

  return (
    <div className="flex min-h-screen flex-col bg-fog">
      <SiteHeader />
      <div className="relative flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            className="min-h-full"
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.28, ease: easeOutExpo }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </div>
      {import.meta.env.DEV ? <Agentation appName="CodeCall" /> : null}
    </div>
  );
}
