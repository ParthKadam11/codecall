import { ClientEventSchema, type ServerEvent } from "@codecall/shared";
import type { FastifyInstance } from "fastify";
import type { WebSocket } from "ws";
import { budget } from "../budget.js";
import { runTextTurn } from "../orchestrator/textTurn.js";
import { resolveLlm } from "../providers/router.js";
import type { LlmMessage } from "../providers/types.js";

function send(socket: WebSocket, event: ServerEvent): void {
  if (socket.readyState === socket.OPEN) {
    socket.send(JSON.stringify(event));
  }
}

export async function sessionRoutes(app: FastifyInstance): Promise<void> {
  app.get("/ws/session", { websocket: true }, (socket) => {
    let voiceHeld = false;
    let turnAbort: AbortController | null = null;
    let activeRepoId: string | null = null;
    const history: LlmMessage[] = [];
    const llm = resolveLlm();

    const release = () => {
      if (voiceHeld) {
        budget.releaseVoiceSlot();
        voiceHeld = false;
      }
    };

    const handleMessage = async (raw: unknown) => {
      let json: unknown;
      try {
        json = JSON.parse(String(raw));
      } catch {
        send(socket, {
          type: "error",
          code: "bad_json",
          message: "Payload must be JSON",
          recoverable: true,
        });
        return;
      }

      const parsed = ClientEventSchema.safeParse(json);
      if (!parsed.success) {
        send(socket, {
          type: "error",
          code: "bad_event",
          message: parsed.error.issues[0]?.message ?? "Invalid client event",
          recoverable: true,
        });
        return;
      }

      const event = parsed.data;

      switch (event.type) {
        case "start_call": {
          activeRepoId = event.repoId.toLowerCase();
          if (event.mode === "voice") {
            const gate = budget.canStartVoice();
            if (!gate.ok) {
              send(socket, {
                type: "error",
                code: "voice_unavailable",
                message: gate.reason,
                recoverable: true,
              });
              send(socket, {
                type: "state",
                state: "queued",
                detail: gate.reason,
              });
              return;
            }
            budget.acquireVoiceSlot();
            voiceHeld = true;
            send(socket, { type: "state", state: "listening" });
          } else {
            send(socket, { type: "state", state: "idle", detail: "text" });
          }
          break;
        }
        case "end_call": {
          turnAbort?.abort();
          turnAbort = null;
          release();
          send(socket, { type: "state", state: "idle" });
          break;
        }
        case "barge_in": {
          turnAbort?.abort();
          turnAbort = null;
          send(socket, { type: "state", state: "listening", detail: "barge_in" });
          break;
        }
        case "mute": {
          send(socket, {
            type: "state",
            state: event.muted ? "idle" : "listening",
            detail: event.muted ? "muted" : "unmuted",
          });
          break;
        }
        case "text_message": {
          turnAbort?.abort();
          turnAbort = new AbortController();
          send(socket, {
            type: "transcript",
            role: "user",
            text: event.text,
            final: true,
          });
          send(socket, { type: "state", state: "thinking" });

          if (event.repoId) activeRepoId = event.repoId.toLowerCase();
          const { reply } = await runTextTurn({
            llm,
            history,
            userText: event.text,
            repoId: activeRepoId ?? undefined,
            emit: (e) => send(socket, e),
            signal: turnAbort.signal,
          });

          history.push({ role: "user", content: event.text });
          history.push({ role: "assistant", content: reply });
          // Keep follow-up context bounded
          while (history.length > 12) history.shift();

          send(socket, { type: "state", state: "idle" });
          break;
        }
        case "audio": {
          void event.chunkBase64;
          break;
        }
        default:
          break;
      }
    };

    socket.on("message", (raw) => {
      void handleMessage(raw);
    });

    socket.on("close", () => {
      turnAbort?.abort();
      release();
    });
    socket.on("error", () => {
      turnAbort?.abort();
      release();
    });

    send(socket, { type: "state", state: "idle", detail: "connected" });
  });
}
