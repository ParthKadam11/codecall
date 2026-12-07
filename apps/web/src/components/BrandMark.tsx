import { cn } from "../lib/cn";

type BrandMarkProps = {
  className?: string;
  /** Listening/recording — green mark + red pip. */
  live?: boolean;
  title?: string;
};

/**
 * Code brackets + voice bars — fixed brand colors (not theme-inverted).
 * Plate stays near-black; marks stay light so the logo reads the same in light/dark.
 */
export function BrandMark({
  className,
  live = false,
  title = "CodeCall",
}: BrandMarkProps) {
  const mark = live ? "#3dcf7a" : "#eef1f5";

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("size-7 shrink-0", className)}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      <rect width="64" height="64" rx="12" fill="#10141c" />
      <path
        d="M22 18.5 12.5 32 22 45.5"
        stroke={mark}
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M42 18.5 51.5 32 42 45.5"
        stroke={mark}
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="26.2" y="24" width="3.6" height="16" rx="1.8" fill={mark} />
      <rect x="30.2" y="18" width="3.6" height="28" rx="1.8" fill={mark} />
      <rect x="34.2" y="24" width="3.6" height="16" rx="1.8" fill={mark} />
      {live ? <circle cx="52" cy="12" r="4.2" fill="#d70015" /> : null}
    </svg>
  );
}
