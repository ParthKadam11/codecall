import WebSocket from "ws";
import type { SttHandlers, SttLiveSession, SttProvider } from "./types.js";

type DeepgramMessage = {
  type?: string;
  is_final?: boolean;
  speech_final?: boolean;
  channel?: {
    alternatives?: Array<{ transcript?: string }>;
  };
};

/**
 * Deepgram live STT over WebSocket.
 * Expects PCM s16le mono @ 16 kHz from the client.
 *
 * Important: Deepgram `is_final` only means a *segment* finalized — not that the
 * user stopped talking. We accumulate finals and only emit `onFinal` when
 * `speech_final` is set or an `UtteranceEnd` arrives, so mid-sentence pauses
 * do not start a turn early.
 */
export class DeepgramSttProvider implements SttProvider {
  readonly name = "deepgram";

  constructor(
    private readonly apiKey: string,
    private readonly model = "nova-2",
  ) {}

  async connect(handlers: SttHandlers): Promise<SttLiveSession> {
    const params = new URLSearchParams({
      model: this.model,
      encoding: "linear16",
      sample_rate: "16000",
      channels: "1",
      punctuate: "true",
      interim_results: "true",
      // Longer silence before Deepgram marks speech_final (was 400 — too eager).
      endpointing: "1500",
      utterance_end_ms: "2500",
      vad_events: "true",
    });

    const url = `wss://api.deepgram.com/v1/listen?${params.toString()}`;
    const dg = new WebSocket(url, {
      headers: { Authorization: `Token ${this.apiKey}` },
    });

    let closed = false;
    let committed = "";
    let interim = "";

    const joined = () =>
      [committed, interim].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();

    const emitPartial = () => {
      const text = joined();
      if (text) handlers.onPartial(text);
    };

    const emitFinal = () => {
      const text = joined();
      committed = "";
      interim = "";
      if (text) handlers.onFinal(text);
    };

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error("Deepgram WebSocket open timeout"));
      }, 10_000);
      dg.once("open", () => {
        clearTimeout(timer);
        handlers.onOpen?.();
        resolve();
      });
      dg.once("error", (err) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    });

    dg.on("message", (data) => {
      try {
        const msg = JSON.parse(String(data)) as DeepgramMessage;
        if (msg.type === "UtteranceEnd") {
          emitFinal();
          return;
        }
        if (msg.type && msg.type !== "Results") return;

        const transcript =
          msg.channel?.alternatives?.[0]?.transcript?.trim() ?? "";
        if (!transcript && !msg.speech_final) return;

        if (msg.is_final && transcript) {
          committed = [committed, transcript]
            .filter(Boolean)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();
          interim = "";
          emitPartial();
          if (msg.speech_final) emitFinal();
          return;
        }

        if (msg.speech_final) {
          if (transcript) {
            committed = [committed, transcript]
              .filter(Boolean)
              .join(" ")
              .replace(/\s+/g, " ")
              .trim();
            interim = "";
          }
          emitFinal();
          return;
        }

        if (transcript) {
          interim = transcript;
          emitPartial();
        }
      } catch (err) {
        handlers.onError(err instanceof Error ? err : new Error(String(err)));
      }
    });

    dg.on("error", (err) => {
      handlers.onError(err instanceof Error ? err : new Error(String(err)));
    });

    dg.on("close", () => {
      closed = true;
    });

    return {
      sendPcm16(chunk: Buffer) {
        if (!closed && dg.readyState === WebSocket.OPEN) {
          dg.send(chunk);
        }
      },
      close() {
        if (closed) return;
        closed = true;
        try {
          if (dg.readyState === WebSocket.OPEN) {
            dg.send(JSON.stringify({ type: "CloseStream" }));
          }
        } catch {
          /* ignore */
        }
        dg.close();
      },
    };
  }
}
