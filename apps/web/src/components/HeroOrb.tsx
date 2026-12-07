import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import {
  MODE_FRAMES,
  resolvePreset,
  scaleCounts,
  scaleRadii,
  type OrbState,
} from "thinking-orbs";
import { paintFrame } from "thinking-orbs/engine";
import { cn } from "../lib/cn";

const PRESET_SIZE = 64 as const;

type Props = {
  state: OrbState;
  theme: "dark" | "light";
  speed?: number;
  className?: string;
  /** Optional fixed CSS px; otherwise fills the parent via ResizeObserver. */
  size?: number;
};

/**
 * Hero-scale thinking orb. The stock ThinkingOrb only ships 20/32/64 presets
 * and looks soft when CSS-scaled. This draws the 64 preset geometry onto a
 * frame-sized canvas at up to 3× DPR so the landing orb stays sharp.
 */
export function HeroOrb({
  state,
  theme,
  speed = 1,
  className,
  size: sizeProp,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const dark = theme === "dark";
  const [measured, setMeasured] = useState(168);
  const size = sizeProp ?? measured;

  useEffect(() => {
    if (sizeProp != null) return;
    const host = hostRef.current;
    if (!host) return;
    const update = () => {
      const next = Math.max(64, Math.round(host.clientWidth));
      setMeasured((prev) => (prev === next ? prev : next));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(host);
    return () => ro.disconnect();
  }, [sizeProp]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size < 32) return;

    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const { mode, speed: baseSpeed, opts: presetOpts } = resolvePreset(
      state,
      PRESET_SIZE,
    );
    const geometryScale = size / PRESET_SIZE;
    // Density grows slower than linear size so the field stays crisp, not muddy.
    let opts = scaleCounts(presetOpts, Math.pow(geometryScale, 0.82));
    opts = scaleRadii(opts, geometryScale * 0.9);
    const frameFn = MODE_FRAMES[mode];
    const effSpeed = baseSpeed * speed;

    const draw = (tSec: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      paintFrame(ctx, frameFn(size, tSec, opts), dark);
    };

    if (reduced) {
      draw(0.6);
      return;
    }

    let raf = 0;
    let running = false;
    const loop = () => {
      draw((performance.now() / 1000) * effSpeed);
      if (running) raf = requestAnimationFrame(loop);
    };
    const start = () => {
      if (running) return;
      running = true;
      raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    draw((performance.now() / 1000) * effSpeed);

    let visible = true;
    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(([entry]) => {
            visible = Boolean(entry?.isIntersecting);
            if (visible && document.visibilityState !== "hidden") start();
            else stop();
          })
        : null;
    io?.observe(canvas);

    const onVis = () => {
      if (document.visibilityState === "hidden") stop();
      else if (visible) start();
    };
    document.addEventListener("visibilitychange", onVis);
    if (!io) start();

    return () => {
      stop();
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [state, dark, speed, size, reduced]);

  return (
    <div ref={hostRef} className={cn("home-orb-host", className)}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-hidden
        className="home-orb-canvas"
        style={{ width: size, height: size }}
      />
    </div>
  );
}
