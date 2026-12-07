import WebSocket from "ws";
import type { TtsHandlers, TtsProvider } from "./types.js";

const CARTESIA_VERSION = "2024-11-13";
/** Match Deepgram mic path — PCM s16le mono @ 16 kHz. */
export const CARTESIA_SAMPLE_RATE = 16_000;
/** Default Cartesia English voice — override with CARTESIA_VOICE_ID. */
const DEFAULT_VOICE_ID = "47c38ca4-5f35-497b-b1a3-415245fb35e1"; // Daniel - Modern Assistant

type CartesiaMessage = {
  type?: string;
  data?: string;
  done?: boolean;
  error?: string;
  message?: string;
  status_code?: number;
  context_id?: string;
};

/**
 * Cartesia streaming TTS over WebSocket.
 * Emits raw PCM s16le mono @ 16 kHz chunks via handlers.onAudio.
 */
export class CartesiaTtsProvider implements TtsProvider {
  readonly name = "cartesia";

  constructor(
    private readonly apiKey: string,
    private readonly voiceId: string = DEFAULT_VOICE_ID,
    private readonly modelId = "sonic-latest",
  ) {}

  async synthesize(
    text: string,
    handlers: TtsHandlers,
    signal?: AbortSignal,
  ): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed) {
      handlers.onDone();
      return;
    }
    if (signal?.aborted) {
      const err = new Error("TTS aborted before start");
      handlers.onError(err);
      throw err;
    }

    const contextId = crypto.randomUUID();
    const url = `wss://api.cartesia.ai/tts/websocket?cartesia_version=${CARTESIA_VERSION}`;
    const ws = new WebSocket(url, {
      headers: {
        "X-API-Key": this.apiKey,
        "Cartesia-Version": CARTESIA_VERSION,
      },
    });

    let settled = false;
    let onAbort: (() => void) | undefined;

    const closeWs = () => {
      try {
        if (
          ws.readyState === WebSocket.OPEN ||
          ws.readyState === WebSocket.CONNECTING
        ) {
          ws.close();
        }
      } catch {
        /* ignore */
      }
    };

    try {
      await new Promise<void>((resolve, reject) => {
        const succeed = () => {
          if (settled) return;
          settled = true;
          closeWs();
          handlers.onDone();
          resolve();
        };

        const fail = (err: Error) => {
          if (settled) return;
          settled = true;
          closeWs();
          handlers.onError(err);
          reject(err);
        };

        onAbort = () => {
          try {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  context_id: contextId,
                  cancel: true,
                }),
              );
            }
          } catch {
            /* ignore */
          }
          fail(new Error("TTS aborted"));
        };
        signal?.addEventListener("abort", onAbort, { once: true });

        const timer = setTimeout(() => {
          fail(new Error("Cartesia WebSocket open timeout"));
        }, 10_000);

        ws.once("unexpected-response", (_req, res) => {
          const chunks: Buffer[] = [];
          res.on("data", (c: Buffer) => chunks.push(c));
          res.on("end", () => {
            const body = Buffer.concat(chunks).toString("utf8").slice(0, 240);
            const status = res.statusCode ?? 0;
            const hint =
              status === 401 || status === 403
                ? "Check your Cartesia API key in Settings / wallet."
                : "Cartesia WebSocket handshake failed.";
            fail(
              new Error(
                `Cartesia HTTP ${status}: ${hint}${body ? ` (${body})` : ""}`,
              ),
            );
          });
        });

        ws.once("open", () => {
          clearTimeout(timer);
          if (signal?.aborted) {
            onAbort?.();
            return;
          }
          try {
            ws.send(
              JSON.stringify({
                model_id: this.modelId,
                transcript: trimmed,
                voice: {
                  mode: "id",
                  id: this.voiceId || DEFAULT_VOICE_ID,
                },
                language: "en",
                context_id: contextId,
                output_format: {
                  container: "raw",
                  encoding: "pcm_s16le",
                  sample_rate: CARTESIA_SAMPLE_RATE,
                },
                add_timestamps: false,
                continue: false,
              }),
            );
          } catch (err) {
            fail(err instanceof Error ? err : new Error(String(err)));
          }
        });

        ws.on("message", (raw) => {
          if (settled) return;
          try {
            const msg = JSON.parse(String(raw)) as CartesiaMessage;
            if (
              msg.type === "error" ||
              (msg.status_code != null && msg.status_code >= 400)
            ) {
              fail(
                new Error(
                  msg.error ??
                    msg.message ??
                    `Cartesia error ${msg.status_code ?? ""}`.trim(),
                ),
              );
              return;
            }
            if (msg.type === "chunk" && msg.data) {
              const buf = Buffer.from(msg.data, "base64");
              if (buf.length > 0) handlers.onAudio(buf);
              if (msg.done) succeed();
              return;
            }
            if (msg.type === "done" || msg.done) {
              succeed();
            }
          } catch (err) {
            fail(err instanceof Error ? err : new Error(String(err)));
          }
        });

        ws.once("error", (err) => {
          clearTimeout(timer);
          fail(err instanceof Error ? err : new Error(String(err)));
        });

        ws.once("close", () => {
          clearTimeout(timer);
          if (!settled) succeed();
        });
      });
    } finally {
      if (onAbort) signal?.removeEventListener("abort", onAbort);
    }
  }
}
