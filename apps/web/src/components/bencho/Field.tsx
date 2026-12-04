import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import "./label-input/LabelInput.css";
import "./bencho-tokens.css";

type FieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
  className?: string;
  width?: number | string;
  corner?: number;
  "aria-label"?: string;
};

const H = 52;
const S = 0.78;
const IN = 0.75;

/** Controlled Bencho-style floating label field. */
export function Field({
  label,
  value,
  onChange,
  type = "text",
  onKeyDown,
  className,
  width = "100%",
  corner = 20,
  "aria-label": ariaLabel,
}: FieldProps) {
  const r = Math.min(H / 2, Math.max(0, corner));
  const id = `fld-${useId().replace(/:/g, "")}`;
  const [focus, setFocus] = useState(false);
  const [boxW, setBoxW] = useState(280);
  const box = useRef<HTMLDivElement | null>(null);
  const lab = useRef<HTMLLabelElement | null>(null);
  const [lw, setLw] = useState(40);

  useLayoutEffect(() => {
    if (lab.current) setLw(lab.current.offsetWidth);
  }, [label]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setBoxW(el.offsetWidth || 280);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = boxW;
  const up = focus || value.length > 0;
  const lx = Math.max(14, r + 4);
  const x0 = Math.max(r * 0.6, lx - 5);
  const x1 = lx + lw * S + 5;
  const a = r - IN;
  const R = W - IN;
  const B = H - IN;
  const mid = W / 2;
  const nm = (x0 + x1) / 2;
  const gapL = `M${nm},${IN} L${x0},${IN}`;
  const gapR = `M${nm},${IN} L${x1},${IN}`;
  const right =
    r > 0
      ? `M${x1},${IN} L${W - r},${IN} A${a},${a} 0 0 1 ${R},${r} L${R},${H - r} A${a},${a} 0 0 1 ${W - r},${B} L${mid},${B}`
      : `M${x1},${IN} L${R},${IN} L${R},${B} L${mid},${B}`;
  const left =
    r > 0
      ? `M${x0},${IN} L${r},${IN} A${a},${a} 0 0 0 ${IN},${r} L${IN},${H - r} A${a},${a} 0 0 0 ${r},${B} L${mid},${B}`
      : `M${x0},${IN} L${IN},${IN} L${IN},${B} L${mid},${B}`;

  return (
    <div
      className={["lbi", "lbi-fill", className].filter(Boolean).join(" ")}
      data-up={up}
      data-focus={focus}
      data-filled={value.length > 0}
      style={{ width, paddingTop: 12 }}
    >
      <div
        ref={box}
        className="lbi-box"
        style={
          {
            width: "100%",
            height: H,
            borderRadius: r,
            "--lbi-x": `${lx}px`,
          } as CSSProperties
        }
      >
        <svg className="lbi-ring" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
          <path d={right} />
          <path d={left} />
          <path className="lbi-gap" d={gapL} pathLength={1} />
          <path className="lbi-gap" d={gapR} pathLength={1} />
        </svg>

        <label className="lbi-label" htmlFor={id} ref={lab}>
          {[...label].map((ch, i) => (
            <span key={`${ch}${i}`} style={{ "--i": i } as CSSProperties}>
              {ch === " " ? "\u00a0" : ch}
            </span>
          ))}
        </label>

        <input
          id={id}
          className="lbi-field"
          type={type}
          value={value}
          aria-label={ariaLabel ?? label}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          autoComplete="off"
          spellCheck={false}
          style={{ paddingRight: lx }}
        />
      </div>
    </div>
  );
}
