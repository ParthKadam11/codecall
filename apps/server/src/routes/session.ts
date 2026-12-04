import { ClientEventSchema, type ServerEvent } from "@codecall/shared";
import type { FastifyInstance } from "fastify";
import type { WebSocket } from "ws";
import { budget } from "../budget.js";

function send(socket: WebSocket, event: ServerEvent): void {
  if (socket.readyState === socket.OPEN) {
    socket.send(JSON.stringify(event));
  }
}

//Session WebSocket — wires client events to budget/slots. Full orchestrator (STT→LLM→TTS) attaches here next.
 
export async function sessionRoutes(app: FastifyInstance): Promise<void> {
  app.get("/ws/session", { websocket: true }, (socket) => {
    let voiceHeld = false;

    const release = () => {
      if (voiceHeld) {
        budget.releaseVoiceSlot();
        voiceHeld = false;
      }
    };

    socket.on("message", (raw) => {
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
            send(socket, { type: "state", state: "thinking", detail: "text" });
          }
          break;
        }
        case "end_call": {
          release();
          send(socket, { type: "state", state: "idle" });
          break;
        }
        case "barge_in": {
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
          send(socket, {
            type: "transcript",
            role: "user",
            text: event.text,
            final: true,
          });
          send(socket, { type: "state", state: "thinking" });
          // Stub assistant reply until LLM provider is wired
          const reply =
            "Text path is live. Wire the LLM provider and tools next for real answers.";
          send(socket, {
            type: "transcript",
            role: "assistant",
            text: reply,
            final: true,
          });
          send(socket, { type: "state", state: "idle" });
          break;
        }
        case "audio": {
          // PCM will forward to Deepgram live session once STT is connected
          void event.chunkBase64;
          break;
        }
        default:
          break;
      }
    });

    socket.on("close", release);
    socket.on("error", release);

    send(socket, { type: "state", state: "idle", detail: "connected" });
  });
}
