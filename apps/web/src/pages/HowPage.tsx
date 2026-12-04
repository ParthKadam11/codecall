import { Link } from "react-router-dom";
import { Button } from "../components/ui/button";

const rows = [
  ["Index", "Public GitHub tarball, cached by SHA."],
  ["Ask", "Voice or text on the same tools."],
  ["Cite", "Answers point at real files and lines."],
] as const;

export function HowPage() {
  return (
    <main className="mx-auto max-w-xl px-5 py-16 sm:px-6">
      <h1 className="text-[32px] font-semibold tracking-[-0.03em] text-ink">
        How
      </h1>
      <ul className="mt-10 space-y-6">
        {rows.map(([title, body]) => (
          <li key={title}>
            <p className="text-[17px] font-semibold text-ink">{title}</p>
            <p className="mt-1 text-[15px] leading-relaxed text-mute">{body}</p>
          </li>
        ))}
      </ul>
      <div className="mt-12">
        <Button variant="solid" asChild>
          <Link to="/session">Start</Link>
        </Button>
      </div>
    </main>
  );
}
