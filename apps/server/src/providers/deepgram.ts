import WebSocket from "ws";
import type { SttHandlers, SttLiveSession, SttProvider } from "./types.js";

type DeepgramMessage = {
  type?: string;
  is_final?: boolean;
  speech_final?: boolean;
  channel?: {
    alternatives?: Array<{ transcript?: string; confidence?: number }>;
  };
};

/**
 * Deepgram live STT over WebSocket.
 * Expects PCM s16le mono @ 16 kHz from the client.
 *
 * `is_final` is a segment boundary only. We accumulate segments and emit
 * `onFinal` on `speech_final` or `UtteranceEnd`.
 */
export class DeepgramSttProvider implements SttProvider {
  readonly name = "deepgram";

  constructor(
    private readonly apiKey: string,
    private readonly model = "nova-3",
  ) {}

  async connect(handlers: SttHandlers): Promise<SttLiveSession> {
    const params = new URLSearchParams({
      model: this.model,
      encoding: "linear16",
      sample_rate: "16000",
      channels: "1",
      language: "en-US",
      punctuate: "true",
      smart_format: "true",
      filler_words: "false",
      interim_results: "true",
      endpointing: "900",
      utterance_end_ms: "1800",
      vad_events: "true",
    });
    // Nova-3 keyterm prompting for coding / product vocabulary.
    for (const term of [
      "CodeCall",
      "GitHub",
      "TypeScript",
      "WebSocket",
      "Deepgram",
      "Cartesia",
      "repo",
      "repository",
      "function",
      "endpoint",
    ]) {
      params.append("keyterm", term);
    }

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
      let settled = false;
      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) reject(err);
        else resolve();
      };
      const timer = setTimeout(() => {
        finish(new Error("Deepgram WebSocket open timeout"));
      }, 10_000);
      dg.once("open", () => {
        handlers.onOpen?.();
        finish();
      });
      // Node `ws` surfaces handshake failures as "Unexpected server response: NNN"
      // unless we read the HTTP body here.
      dg.once("unexpected-response", (_req, res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => {
          const body = Buffer.concat(chunks).toString("utf8").slice(0, 240);
          const status = res.statusCode ?? 0;
          const hint =
            status === 401 || status === 403
              ? "Check your Deepgram API key in Settings / wallet."
              : status === 400
                ? "Deepgram rejected the stream config."
                : "Deepgram WebSocket handshake failed.";
          finish(
            new Error(
              `Deepgram HTTP ${status}: ${hint}${body ? ` (${body})` : ""}`,
            ),
          );
        });
      });
      dg.once("error", (err) => {
        finish(err instanceof Error ? err : new Error(String(err)));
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

        const alt = msg.channel?.alternatives?.[0];
        const transcript = alt?.transcript?.trim() ?? "";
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
