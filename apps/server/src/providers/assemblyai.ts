import WebSocket from "ws";
import type { SttHandlers, SttLiveSession, SttProvider } from "./types.js";

type AssemblyMessage = {
  message_type?: string;
  text?: string;
  audio_start?: number;
  audio_end?: number;
};

/**
 * AssemblyAI realtime STT (v2 WebSocket).
 * Expects PCM s16le mono @ 16 kHz from the client.
 */
export class AssemblyAiSttProvider implements SttProvider {
  readonly name = "assemblyai";

  constructor(private readonly apiKey: string) {}

  async connect(handlers: SttHandlers): Promise<SttLiveSession> {
    const url =
      "wss://api.assemblyai.com/v2/realtime/ws?sample_rate=16000";
    const ws = new WebSocket(url, {
      headers: { Authorization: this.apiKey },
    });

    let closed = false;

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error("AssemblyAI WebSocket open timeout"));
      }, 10_000);
      ws.once("open", () => {
        clearTimeout(timer);
        handlers.onOpen?.();
        resolve();
      });
      ws.once("error", (err) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    });

    ws.on("message", (data) => {
      try {
        const msg = JSON.parse(String(data)) as AssemblyMessage;
        const text = (msg.text ?? "").trim();
        if (!text) return;
        if (msg.message_type === "FinalTranscript") {
          handlers.onFinal(text);
          return;
        }
        if (
          msg.message_type === "PartialTranscript" ||
          msg.message_type === "SessionBegins"
        ) {
          if (msg.message_type === "PartialTranscript") {
            handlers.onPartial(text);
          }
        }
      } catch (err) {
        handlers.onError(err instanceof Error ? err : new Error(String(err)));
      }
    });

    ws.on("error", (err) => {
      if (!closed) {
        handlers.onError(err instanceof Error ? err : new Error(String(err)));
      }
    });

    ws.on("close", () => {
      closed = true;
    });

    return {
      sendPcm16(chunk: Buffer) {
        if (closed || ws.readyState !== WebSocket.OPEN) return;
        // AssemblyAI v2 expects base64 JSON frames for PCM.
        ws.send(
          JSON.stringify({
            audio_data: chunk.toString("base64"),
          }),
        );
      },
      close() {
        if (closed) return;
        closed = true;
        try {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ terminate_session: true }));
          }
        } catch {
          /* ignore */
        }
        ws.close();
      },
    };
  }
}
