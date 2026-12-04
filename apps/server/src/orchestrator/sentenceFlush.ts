const SENTENCE_END = /[.?!](?:\s|$)/;

/**
 * Split spoken text into flush units: sentence end (.?!) or ~maxChars at a word break.
 */
export function splitSpeakUnits(
  text: string,
  maxChars = 100,
): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];

  const units: string[] = [];
  let buf = "";

  const flush = () => {
    const piece = buf.trim();
    if (piece) units.push(piece);
    buf = "";
  };

  for (let i = 0; i < cleaned.length; i++) {
    buf += cleaned[i];
    const endMatch = buf.match(SENTENCE_END);
    if (endMatch && endMatch.index != null) {
      const cut = endMatch.index + 1;
      const piece = buf.slice(0, cut).trim();
      if (piece) units.push(piece);
      buf = buf.slice(cut);
      continue;
    }
    if (buf.length >= maxChars) {
      const sp = buf.lastIndexOf(" ");
      if (sp > maxChars * 0.4) {
        const piece = buf.slice(0, sp).trim();
        if (piece) units.push(piece);
        buf = buf.slice(sp + 1);
      } else {
        flush();
      }
    }
  }
  flush();
  return units;
}

/** Incremental flusher for LLM token streams. */
export class SentenceFlusher {
  private buf = "";

  constructor(
    private readonly onFlush: (unit: string) => void | Promise<void>,
    private readonly maxChars = 100,
  ) {}

  async push(token: string): Promise<void> {
    this.buf += token;
    while (true) {
      const end = this.buf.match(SENTENCE_END);
      if (end && end.index != null) {
        const cut = end.index + 1;
        const piece = this.buf.slice(0, cut).trim();
        this.buf = this.buf.slice(cut);
        if (piece) await this.onFlush(piece);
        continue;
      }
      if (this.buf.length >= this.maxChars) {
        const sp = this.buf.lastIndexOf(" ");
        if (sp > this.maxChars * 0.4) {
          const piece = this.buf.slice(0, sp).trim();
          this.buf = this.buf.slice(sp + 1);
          if (piece) await this.onFlush(piece);
          continue;
        }
      }
      break;
    }
  }

  async end(): Promise<void> {
    const piece = this.buf.replace(/\s+/g, " ").trim();
    this.buf = "";
    if (piece) await this.onFlush(piece);
  }
}
