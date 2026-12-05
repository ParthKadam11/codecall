/**
 * Zero-key browser voice demo (Web Speech API).
 * Not held to the hosted ~800 ms SLA — Chrome desktop recommended.
 */

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognition(): SpeechRecognitionCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function browserLiteSupported(): boolean {
  return Boolean(getSpeechRecognition() && "speechSynthesis" in window);
}

export type BrowserLiteHandle = {
  stop: () => void;
};

export function startBrowserListen(opts: {
  onPartial: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
}): BrowserLiteHandle | null {
  const Ctor = getSpeechRecognition();
  if (!Ctor) {
    opts.onError("Web Speech recognition is not supported in this browser.");
    return null;
  }

  let stopped = false;
  const rec = new Ctor();
  rec.continuous = true;
  rec.interimResults = true;
  rec.lang = "en-US";

  rec.onresult = (ev) => {
    let interim = "";
    let finalText = "";
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const row = ev.results[i];
      if (!row) continue;
      const piece = row[0]?.transcript ?? "";
      if (row.isFinal) finalText += piece;
      else interim += piece;
    }
    if (interim.trim()) opts.onPartial(interim.trim());
    if (finalText.trim()) {
      opts.onPartial("");
      opts.onFinal(finalText.trim());
    }
  };

  rec.onerror = (ev) => {
    if (stopped) return;
    const code = ev.error ?? "speech_error";
    if (code === "aborted" || code === "no-speech") return;
    opts.onError(`Browser speech: ${code}`);
  };

  rec.onend = () => {
    // Chrome stops after pauses — restart while lite session is active.
    if (stopped) return;
    try {
      rec.start();
    } catch {
      /* already started */
    }
  };

  try {
    rec.start();
  } catch (err) {
    opts.onError(
      err instanceof Error ? err.message : "Could not start browser speech",
    );
    return null;
  }

  return {
    stop() {
      stopped = true;
      try {
        rec.onend = null;
        rec.stop();
      } catch {
        try {
          rec.abort();
        } catch {
          /* ignore */
        }
      }
    },
  };
}

export function speakBrowserLite(text: string): void {
  if (!("speechSynthesis" in window)) return;
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(cleaned);
  utter.rate = 1.05;
  window.speechSynthesis.speak(utter);
}

export function stopBrowserSpeak(): void {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}
