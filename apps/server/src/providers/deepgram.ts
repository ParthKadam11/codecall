import WebSocket from "ws";
import type { SttHandlers, SttLiveSession, SttProvider } from "./types.js";

type DeepgramResults = {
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
      endpointing: "400",
      utterance_end_ms: "1000",
    });

    const url = `wss://api.deepgram.com/v1/listen?${params.toString()}`;
    const dg = new WebSocket(url, {
      headers: { Authorization: `Token ${this.apiKey}` },
    });

    let closed = false;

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
        const msg = JSON.parse(String(data)) as DeepgramResults;
        if (msg.type && msg.type !== "Results") return;
        const transcript = msg.channel?.alternatives?.[0]?.transcript?.trim() ?? "";
        if (!transcript) return;
        if (msg.is_final || msg.speech_final) {
          handlers.onFinal(transcript);
        } else {
          handlers.onPartial(transcript);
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
