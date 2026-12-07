import { ClientEventSchema, type ServerEvent } from "@codecall/shared";
import type { FastifyInstance } from "fastify";
import type { WebSocket } from "ws";
import { verifySession } from "../auth/session.js";
import { budget } from "../budget.js";
import { clientIp as requestClientIp } from "../clientIp.js";
import { env } from "../config.js";
import { runTextTurn } from "../orchestrator/textTurn.js";
import {
  applyVaultPatch,
  emptySessionVault,
  mergeProviderEnv,
  baseProviderEnv,
  normalizeVaultProviders,
  sessionCredentialsView,
  wipeSessionVault,
  withProviderEnv,
  type SessionVault,
} from "../providers/providerEnv.js";
import {
  listProviderCatalog,
  resolveProviders,
} from "../providers/router.js";
import type {
  LlmMessage,
  LlmProvider,
  SttLiveSession,
  SttProvider,
  TtsProvider,
} from "../providers/types.js";
import {
  credentialsWriteRateLimit,
  voiceStartRateLimit,
} from "../rateLimit.js";
import { applyWalletToVault, updateWallet } from "../wallet/store.js";

function send(socket: WebSocket, event: ServerEvent): void {
  if (socket.readyState === socket.OPEN) {
    socket.send(JSON.stringify(event));
  }
}

function displayProviderId(
  preferred: string | undefined,
  resolvedName: string,
): string {
  const p = (preferred || "auto").trim().toLowerCase().replace(/_/g, "-");
  if (!p || p === "auto") return "auto";
  return resolvedName;
}

function emitProviders(
  socket: WebSocket,
  stt: SttProvider,
  tts: TtsProvider,
  llm: LlmProvider,
  path: ReturnType<typeof resolveProviders>["path"],
  llmModel: string,
  vault: SessionVault,
  overrides: { stt?: string; tts?: string; llm?: string },
): void {
  const merged = mergeProviderEnv(baseProviderEnv(), vault);
  withProviderEnv(merged, () => {
    send(socket, {
      type: "providers",
      path,
      stt: displayProviderId(
        overrides.stt ?? vault.values.sttProvider,
        stt.name,
      ),
      tts: displayProviderId(
        overrides.tts ?? vault.values.ttsProvider,
        tts.name,
      ),
      llm: displayProviderId(
        overrides.llm ?? vault.values.llmProvider,
        llm.name,
      ),
      llmModel,
      available: listProviderCatalog({ offerByok: true }),
    });
  });
}

function emitCredentials(socket: WebSocket, vault: SessionVault): void {
  const merged = mergeProviderEnv(baseProviderEnv(), vault);
  const view = sessionCredentialsView(vault, merged);
  send(socket, { type: "credentials", ...view });
}

export async function sessionRoutes(app: FastifyInstance): Promise<void> {
  app.get("/ws/session", { websocket: true }, (socket, req) => {
    const clientIp = requestClientIp(req);
    let voiceHeld = false;
    let turnAbort: AbortController | null = null;
    let activeRepoId: string | null = null;
    let sttSession: SttLiveSession | null = null;
    let turnInFlight = false;
    let maxCallTimer: ReturnType<typeof setTimeout> | null = null;
    const history: LlmMessage[] = [];
    const vault = emptySessionVault();
    let walletUserId: string | null = null;

    const cookieHeader = req.headers.cookie ?? "";
    const cookieMatch = /(?:^|;\s*)codecall_session=([^;]+)/.exec(cookieHeader);
    const cookieToken = cookieMatch
      ? decodeURIComponent(cookieMatch[1]!)
      : null;
    const bootSession = verifySession(cookieToken);
    if (bootSession) {
      walletUserId = bootSession.uid;
      applyWalletToVault(bootSession.uid, vault);
    }

    let bundle = resolveProviders(undefined, vault);
    let llm = bundle.llmProvider;
    let stt = bundle.sttProvider;
    let tts = bundle.ttsProvider;
    const overrides: { stt?: string; tts?: string; llm?: string } = {};
    if (vault.values.sttProvider) overrides.stt = vault.values.sttProvider;
    if (vault.values.ttsProvider) overrides.tts = vault.values.ttsProvider;
    if (vault.values.llmProvider) overrides.llm = vault.values.llmProvider;
    if (overrides.stt || overrides.tts || overrides.llm) {
      bundle = resolveProviders(overrides, vault);
      llm = bundle.llmProvider;
      stt = bundle.sttProvider;
      tts = bundle.ttsProvider;
    }

    const clearMaxCallTimer = () => {
      if (maxCallTimer) {
        clearTimeout(maxCallTimer);
        maxCallTimer = null;
      }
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

    const refreshBundle = () => {
      bundle = resolveProviders(overrides, vault);
      llm = bundle.llmProvider;
      stt = bundle.sttProvider;
      tts = bundle.ttsProvider;
    };

    const pushProviders = () => {
      emitProviders(
        socket,
        stt,
        tts,
        llm,
        bundle.path,
        bundle.llmModel ?? "",
        vault,
        overrides,
      );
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
        case "auth": {
          const session = verifySession(event.token);
          if (!session) {
            send(socket, {
              type: "error",
              code: "auth_failed",
              message: "Sign-in expired. Sign in with Google again.",
              recoverable: true,
            });
            break;
          }
          walletUserId = session.uid;
          wipeSessionVault(vault);
          applyWalletToVault(session.uid, vault);
          normalizeVaultProviders(vault);
          if (vault.values.sttProvider) overrides.stt = vault.values.sttProvider;
          if (vault.values.ttsProvider) overrides.tts = vault.values.ttsProvider;
          if (vault.values.llmProvider) overrides.llm = vault.values.llmProvider;
          refreshBundle();
          emitCredentials(socket, vault);
          pushProviders();
          break;
        }
        case "set_credentials": {
          // Idempotent reconnect/start pushes shouldn't burn the bucket.
          const incomingSecrets = event.secrets ?? {};
          const incomingValues = event.values ?? {};
          const noopRefresh =
            !event.clear &&
            Object.entries(incomingSecrets).every(
              ([k, v]) =>
                vault.secrets[k as keyof typeof vault.secrets] === v,
            ) &&
            Object.entries(incomingValues).every(
              ([k, v]) =>
                vault.values[k as keyof typeof vault.values] === v,
            ) &&
            (Object.keys(incomingSecrets).length > 0 ||
              Object.keys(incomingValues).length > 0);

          if (!noopRefresh) {
            const rl = credentialsWriteRateLimit(clientIp);
            if (!rl.ok) {
              send(socket, {
                type: "error",
                code: "rate_limited",
                message: `Too many credential updates. Retry in ${rl.retryAfterSec}s.`,
                recoverable: true,
              });
              break;
            }
          }
          if (voiceHeld && event.values?.sttProvider) {
            send(socket, {
              type: "error",
              code: "provider_locked",
              message: "Pause voice before changing speech-to-text.",
              recoverable: true,
            });
            break;
          }
          applyVaultPatch(vault, {
            clear: event.clear,
            secrets: event.secrets,
            values: event.values,
          });
          if (vault.values.sttProvider) {
            overrides.stt = vault.values.sttProvider;
          }
          if (vault.values.ttsProvider) {
            overrides.tts = vault.values.ttsProvider;
          }
          if (vault.values.llmProvider) {
            overrides.llm = vault.values.llmProvider;
          }
          refreshBundle();
          if (walletUserId) {
            // Persist BYOK into the signed-in wallet (encrypted at rest).
            try {
              updateWallet(walletUserId, {
                ...(event.secrets ?? {}),
                ...(event.values ?? {}),
              });
            } catch {
              /* non-fatal */
            }
          }
          emitCredentials(socket, vault);
          pushProviders();
          break;
        }
        case "set_providers": {
          const catalog = withProviderEnv(
            mergeProviderEnv(baseProviderEnv(), vault),
            () => listProviderCatalog({ offerByok: true }),
          );
          const pick = (
            kind: "stt" | "tts" | "llm",
            id: string | undefined,
          ): string | undefined => {
            if (!id) return undefined;
            const opt = catalog.find(
              (o) =>
                o.kind === kind &&
                o.id.toLowerCase().replace(/_/g, "-") ===
                  id.toLowerCase().replace(/_/g, "-"),
            );
            if (!opt) {
              send(socket, {
                type: "error",
                code: "provider_unknown",
                message: `Unknown ${kind} provider: ${id}`,
                recoverable: true,
              });
              return undefined;
            }
            if (!opt.available) {
              send(socket, {
                type: "error",
                code: "provider_unavailable",
                message: `${opt.label} is not available`,
                recoverable: true,
              });
              return undefined;
            }
            if (opt.id.startsWith("stub")) {
              const hasReal = catalog.some(
                (o) =>
                  o.kind === kind && o.available && !o.id.startsWith("stub"),
              );
              if (hasReal) {
                send(socket, {
                  type: "error",
                  code: "provider_unavailable",
                  message: `Refuse stub ${kind} while a real provider is configured`,
                  recoverable: true,
                });
                return undefined;
              }
            }
            return opt.id;
          };

          if (event.stt && voiceHeld) {
            send(socket, {
              type: "error",
              code: "provider_locked",
              message: "Pause voice before changing speech-to-text.",
              recoverable: true,
            });
            break;
          }

          const nextStt = pick("stt", event.stt);
          const nextTts = pick("tts", event.tts);
          const nextLlm = pick("llm", event.llm);
          if (event.stt && !nextStt) break;
          if (event.tts && !nextTts) break;
          if (event.llm && !nextLlm) break;

          if (nextStt) {
            overrides.stt = nextStt;
            vault.values.sttProvider = nextStt;
          }
          if (nextTts) {
            overrides.tts = nextTts;
            vault.values.ttsProvider = nextTts;
          }
          if (nextLlm) {
            overrides.llm = nextLlm;
            vault.values.llmProvider = nextLlm;
          }

          refreshBundle();
          pushProviders();
          break;
        }
        case "start_call": {
          activeRepoId = event.repoId.toLowerCase();
          if (event.mode === "voice") {
            refreshBundle();
            if (stt.name === "browser-lite" || tts.name === "browser-lite") {
              send(socket, {
                type: "error",
                code: "browser_lite",
                message:
                  "Browser lite is client Web Speech — use the Lite / Start path in the UI (not server mic PCM).",
                recoverable: true,
              });
              send(socket, { type: "state", state: "idle" });
              break;
            }
            if (stt.name === "stub-stt") {
              send(socket, {
                type: "error",
                code: "stt_stub",
                message: walletUserId
                  ? "No STT key in your wallet. Open Settings, add Deepgram/AssemblyAI/OpenAI, Save."
                  : "No STT configured. Sign in with Google or open Settings and add your speech key.",
                recoverable: true,
              });
              send(socket, { type: "state", state: "idle" });
              break;
            }
            if (tts.name === "stub-tts") {
              send(socket, {
                type: "error",
                code: "tts_stub",
                message: walletUserId
                  ? "No TTS key in your wallet. Open Settings, add Cartesia/ElevenLabs/OpenAI, Save."
                  : "No TTS configured. Sign in with Google or open Settings and add your voice key.",
                recoverable: true,
              });
              send(socket, { type: "state", state: "idle" });
              break;
            }

            const rl = voiceStartRateLimit(clientIp);
            if (!rl.ok) {
              degradeToText(
                `Too many voice starts. Retry in ${rl.retryAfterSec}s.`,
              );
              break;
            }
            const gate = budget.canStartVoice();
            if (!gate.ok) {
              degradeToText(gate.reason);
              break;
            }
            budget.acquireVoiceSlot();
            voiceHeld = true;
            armMaxCallTimer();

            try {
              sttSession?.close();
              sttSession = await stt.connect({
                onPartial(text) {
                  send(socket, { type: "partial_transcript", text });
                },
                onFinal(text) {
                  void runUtterance(text);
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
              if (stt.name === "openai") {
                send(socket, {
                  type: "error",
                  code: "stt_byok",
                  message:
                    "Using OpenAI Whisper BYOK (utterance STT; not held to the ~800 ms hosted SLA).",
                  recoverable: true,
                });
              } else if (stt.name === "assemblyai") {
                send(socket, {
                  type: "error",
                  code: "stt_byok",
                  message:
                    "Using AssemblyAI realtime STT (not held to the ~800 ms hosted SLA).",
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
              if (tts.name === "openai") {
                send(socket, {
                  type: "error",
                  code: "tts_byok",
                  message:
                    "Using OpenAI TTS BYOK (not held to the ~800 ms hosted SLA).",
                  recoverable: true,
                });
              } else if (tts.name === "elevenlabs") {
                send(socket, {
                  type: "error",
                  code: "tts_byok",
                  message:
                    "Using ElevenLabs TTS BYOK (not held to the ~800 ms hosted SLA).",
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
          send(socket, {
            type: "state",
            state: "listening",
            detail: "barge_in",
          });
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
          const creds = sessionCredentialsView(
            vault,
            mergeProviderEnv(baseProviderEnv(), vault),
          );
          if (!creds.ready.llm && llm.name === "stub-llm") {
            send(socket, {
              type: "error",
              code: "llm_credentials",
              message:
                "Add your LLM API key in Settings before asking — CodeCall does not host model spend.",
              recoverable: true,
            });
            break;
          }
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
      wipeSessionVault(vault);
    });
    socket.on("error", () => {
      turnAbort?.abort();
      releaseVoice();
      wipeSessionVault(vault);
    });

    send(socket, { type: "state", state: "idle", detail: "connected" });
    emitCredentials(socket, vault);
    pushProviders();
  });
}
