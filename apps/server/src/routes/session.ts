import { ClientEventSchema, type ServerEvent } from "@codecall/shared";
import type { FastifyInstance } from "fastify";
import type { WebSocket } from "ws";
import { budget } from "../budget.js";
import { env } from "../config.js";
import { runTextTurn } from "../orchestrator/textTurn.js";
import { resolveLlm, resolveStt, resolveTts } from "../providers/router.js";
import type { LlmMessage, SttLiveSession } from "../providers/types.js";
import { voiceStartRateLimit } from "../rateLimit.js";

function send(socket: WebSocket, event: ServerEvent): void {
  if (socket.readyState === socket.OPEN) {
    socket.send(JSON.stringify(event));
  }
}

export async function sessionRoutes(app: FastifyInstance): Promise<void> {
  app.get("/ws/session", { websocket: true }, (socket, req) => {
    const clientIp = req.ip || "unknown";
    let voiceHeld = false;
    let turnAbort: AbortController | null = null;
    let activeRepoId: string | null = null;
    let sttSession: SttLiveSession | null = null;
    let turnInFlight = false;
    let maxCallTimer: ReturnType<typeof setTimeout> | null = null;
    /** PTT: accumulate STT until the client releases (end_call). */
    let speechBuffer = "";
    const history: LlmMessage[] = [];
    const llm = resolveLlm();
    const stt = resolveStt();
    const tts = resolveTts();

    const clearMaxCallTimer = () => {
      if (maxCallTimer) {
        clearTimeout(maxCallTimer);
        maxCallTimer = null;
      }
    };

    const takeSpeechBuffer = (): string => {
      const text = speechBuffer.replace(/\s+/g, " ").trim();
      speechBuffer = "";
      return text;
    };

    const appendSpeech = (text: string) => {
      const next = text.trim();
      if (!next) return;
      speechBuffer = [speechBuffer, next]
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    };

    const releaseVoice = () => {
      clearMaxCallTimer();
      sttSession?.close();
      sttSession = null;
      if (voiceHeld) {
        budget.releaseVoiceSlot();
        voiceHeld = false;
      }
    };

    /** Drop the voice slot and push the client into text-only mode. */
    const degradeToText = (
      message: string,
      code: string = "voice_unavailable",
    ) => {
      releaseVoice();
      send(socket, { type: "error", code, message, recoverable: true });
      send(socket, {
        type: "state",
        state: "idle",
        detail: "degraded_to_text",
      });
    };

    const armMaxCallTimer = () => {
      clearMaxCallTimer();
      maxCallTimer = setTimeout(() => {
        if (!voiceHeld) return;
        turnAbort?.abort();
        turnAbort = null;
        turnInFlight = false;
        degradeToText(
          `Voice call limit (${env.maxCallDurationSec}s) reached. Continuing in text.`,
        );
      }, env.maxCallDurationSec * 1000);
    };

    const runUtterance = async (userText: string) => {
      const text = userText.trim();
      if (!text || turnInFlight) return;
      turnInFlight = true;
      turnAbort?.abort();
      turnAbort = new AbortController();

      // Mid-call voice budget: keep answering in text, drop the slot.
      if (voiceHeld && !budget.canContinueVoice()) {
        degradeToText("Daily voice budget reached. Continuing in text.");
      }

      send(socket, {
        type: "transcript",
        role: "user",
        text,
        final: true,
      });
      send(socket, { type: "state", state: "thinking" });

      try {
        const { reply } = await runTextTurn({
          llm,
          history,
          userText: text,
          repoId: activeRepoId ?? undefined,
          speak: voiceHeld
            ? {
                tts,
                onAudio(chunk) {
                  send(socket, {
                    type: "audio",
                    chunkBase64: chunk.toString("base64"),
                    mime: "audio/pcm;rate=16000",
                  });
                },
              }
            : undefined,
          emit: (e) => send(socket, e),
          signal: turnAbort.signal,
        });
        history.push({ role: "user", content: text });
        history.push({ role: "assistant", content: reply });
        while (history.length > 12) history.shift();
      } finally {
        turnInFlight = false;
        if (voiceHeld && !budget.canContinueVoice()) {
          degradeToText("Daily voice budget reached. Continuing in text.");
        } else if (voiceHeld && !budget.canUseLlm()) {
          degradeToText(
            "Daily LLM budget spent. Continuing in text.",
            "llm_budget",
          );
        } else if (voiceHeld) {
          send(socket, { type: "state", state: "listening" });
        } else {
          send(socket, { type: "state", state: "idle" });
        }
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
            const rl = voiceStartRateLimit(clientIp);
            if (!rl.ok) {
              degradeToText(
                `Too many voice starts. Retry in ${rl.retryAfterSec}s.`,
              );
              return;
            }
            const gate = budget.canStartVoice();
            if (!gate.ok) {
              degradeToText(gate.reason);
              return;
            }
            budget.acquireVoiceSlot();
            voiceHeld = true;
            speechBuffer = "";
            armMaxCallTimer();

            try {
              sttSession?.close();
              sttSession = await stt.connect({
                onPartial(text) {
                  send(socket, { type: "partial_transcript", text });
                },
                onFinal(text) {
                  // Do not answer mid-hold — buffer until push-to-talk release.
                  appendSpeech(text);
                  send(socket, {
                    type: "partial_transcript",
                    text: speechBuffer,
                  });
                },
                onError(err) {
                  send(socket, {
                    type: "error",
                    code: "stt_error",
                    message: err.message,
                    recoverable: true,
                  });
                },
              });
              if (stt.name === "stub-stt") {
                send(socket, {
                  type: "error",
                  code: "stt_stub",
                  message:
                    "No STT configured. Set DEEPGRAM_API_KEY (hosted) or WHISPER_URL (cold fallback).",
                  recoverable: true,
                });
              } else if (stt.name === "whisper-http") {
                send(socket, {
                  type: "error",
                  code: "stt_fallback",
                  message:
                    "Using cold Whisper HTTP STT (not held to the ~800 ms hosted SLA).",
                  recoverable: true,
                });
              }
              if (tts.name === "stub-tts") {
                send(socket, {
                  type: "error",
                  code: "tts_stub",
                  message:
                    "No TTS configured. Set CARTESIA_API_KEY (hosted) or PIPER_URL (cold fallback).",
                  recoverable: true,
                });
              } else if (tts.name === "piper-http") {
                send(socket, {
                  type: "error",
                  code: "tts_fallback",
                  message:
                    "Using cold Piper HTTP TTS (not held to the ~800 ms hosted SLA).",
                  recoverable: true,
                });
              }
              send(socket, { type: "state", state: "listening" });
            } catch (err) {
              releaseVoice();
              send(socket, {
                type: "error",
                code: "stt_connect_failed",
                message:
                  err instanceof Error
                    ? err.message
                    : "Could not connect speech-to-text",
                recoverable: true,
              });
              send(socket, { type: "state", state: "idle" });
            }
          } else {
            send(socket, { type: "state", state: "idle", detail: "text" });
          }
          break;
        }
        case "end_call": {
          // Close mic first so no more audio arrives, then answer the held utterance.
          sttSession?.close();
          sttSession = null;
          clearMaxCallTimer();
          const held = takeSpeechBuffer();
          if (held && voiceHeld) {
            await runUtterance(held);
          }
          turnAbort?.abort();
          turnAbort = null;
          releaseVoice();
          send(socket, { type: "state", state: "idle" });
          break;
        }
        case "barge_in": {
          turnAbort?.abort();
          turnAbort = null;
          turnInFlight = false;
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
          if (event.repoId) activeRepoId = event.repoId.toLowerCase();
          await runUtterance(event.text);
          break;
        }
        case "audio": {
          if (!sttSession || !voiceHeld) break;
          try {
            const buf = Buffer.from(event.chunkBase64, "base64");
            if (buf.length > 0) sttSession.sendPcm16(buf);
          } catch {
            send(socket, {
              type: "error",
              code: "bad_audio",
              message: "Invalid audio chunk",
              recoverable: true,
            });
          }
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
      releaseVoice();
    });
    socket.on("error", () => {
      turnAbort?.abort();
      releaseVoice();
    });

    send(socket, { type: "state", state: "idle", detail: "connected" });
  });
}
