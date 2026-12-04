import type { CallState } from "@codecall/shared";
import * as ScrollArea from "@radix-ui/react-scroll-area";
import { LoaderCircle, Mic, Pause, Play, RefreshCw } from "lucide-react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ImpactFlash } from "../components/ImpactFlash";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { VoiceOrb } from "../components/VoiceOrb";
import { useImpactFlash } from "../hooks/useImpactFlash";
import { fetchHealth, indexRepo } from "../lib/api";
import { cn } from "../lib/cn";
import { armCoyote, COYOTE_MS, inCoyote } from "../lib/feel";
import { pcm16ToBase64, startMicPcm, type MicHandle } from "../lib/mic";
import { springLayout, springSoft } from "../lib/motion";
import { PcmPlayer } from "../lib/playback";
import {
  SessionClient,
  applyServerEvent,
  type TranscriptLine,
} from "../lib/session";

type Line = TranscriptLine & { pending?: boolean };

function roleLabel(role: TranscriptLine["role"]): string {
  if (role === "user") return "You";
  if (role === "assistant") return "CodeCall";
  return "System";
}

function statusParts(
  callState: CallState,
  voiceStarting: boolean,
  micLive: boolean,
  wsStatus: string,
): string[] {
  const parts: string[] = [];
  if (voiceStarting) parts.push("Starting");
  else if (callState === "tool_pending") parts.push("Tools");
  else if (callState === "idle") parts.push("Idle");
  else parts.push(callState.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase()));

  if (micLive) parts.push("Mic on");
  else if (callState !== "idle" || voiceStarting) parts.push("Mic off");

  if (wsStatus === "connecting") parts.push("Connecting");
  else if (wsStatus === "closed" || wsStatus === "error") parts.push("Offline");

  return parts;
}

function voiceOrbState(
  callState: CallState,
  voiceStarting: boolean,
): "idle" | "listening" | "thinking" | "speaking" | "paused" {
  if (voiceStarting || callState === "listening") return "listening";
  if (callState === "speaking") return "speaking";
  if (callState === "thinking" || callState === "tool_pending") return "thinking";
  if (callState === "queued") return "paused";
  return "idle";
}

export function SessionPage() {
  const reduce = useReducedMotion();
  const { flash, triggerImpact } = useImpactFlash();

  const [url, setUrl] = useState("https://github.com/sindresorhus/is");
  const [repoId, setRepoId] = useState<string | null>(null);
  const [repoStatus, setRepoStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [callState, setCallState] = useState<CallState>("idle");
  const [wsStatus, setWsStatus] = useState<
    "connecting" | "open" | "closed" | "error"
  >("closed");
  const [transcript, setTranscript] = useState<Line[]>([]);
  const [partial, setPartial] = useState("");
  const [textInput, setTextInput] = useState("");
  const [degradeHint, setDegradeHint] = useState<string | null>(null);
  const [micLive, setMicLive] = useState(false);
  const [voiceStarting, setVoiceStarting] = useState(false);

  const sessionRef = useRef<SessionClient | null>(null);
  const micRef = useRef<MicHandle | null>(null);
  const playerRef = useRef<PcmPlayer | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const historyEndRef = useRef<HTMLDivElement | null>(null);
  const indexingRef = useRef(false);
  const pendingUserRef = useRef<string | null>(null);
  const sendCoyoteRef = useRef(0);
  const voiceCoyoteRef = useRef(0);
  const bargeCoyoteRef = useRef(0);

  const pushTranscript = (line: TranscriptLine) => {
    if (
      line.role === "user" &&
      pendingUserRef.current &&
      line.text === pendingUserRef.current
    ) {
      pendingUserRef.current = null;
      setTranscript((prev) =>
        prev.map((l) =>
          l.pending && l.role === "user" && l.text === line.text
            ? { ...l, pending: false }
            : l,
        ),
      );
      return;
    }
    setTranscript((prev) => [...prev, line]);
  };

  const stopMic = () => {
    micRef.current?.stop();
    micRef.current = null;
    setMicLive(false);
  };

  const stopPlayback = () => {
    playerRef.current?.stop();
  };

  const forceClearLocal = () => {
    stopMic();
    stopPlayback();
    setVoiceStarting(false);
    indexingRef.current = false;
    setBusy(false);
    pendingUserRef.current = null;
  };

  const connectSession = () => {
    sessionRef.current?.close();
    const player = playerRef.current ?? new PcmPlayer();
    playerRef.current = player;
    const client = new SessionClient({
      onStatus: setWsStatus,
      onEvent: (event) => {
        if (event.type === "error") {
          const code = event.code;
          if (
            code === "stt_stub" ||
            code === "tts_stub" ||
            code === "voice_unavailable" ||
            code === "llm_budget"
          ) {
            setDegradeHint(event.message);
          }
          if (code === "voice_unavailable" || code === "llm_budget") {
            forceClearLocal();
            setCallState("idle");
          }
        }
        applyServerEvent(event, {
          setState: (s, detail) => {
            if (s === "queued" || detail === "degraded_to_text") {
              forceClearLocal();
              setCallState("idle");
              return;
            }
            setCallState(s);
            if (s === "listening" || s === "speaking") setVoiceStarting(false);
            if (s === "speaking") armCoyote(bargeCoyoteRef, COYOTE_MS * 2);
          },
          pushTranscript,
          setError,
          setPartial,
          onAudio(chunkBase64, mime) {
            player.enqueueBase64(chunkBase64, mime);
          },
          onBargeLocal() {
            player.stop();
          },
        });
      },
    });
    sessionRef.current = client;
    client.connect();
  };

  useEffect(() => {
    const player = new PcmPlayer();
    playerRef.current = player;
    connectSession();
    return () => {
      forceClearLocal();
      player.close();
      playerRef.current = null;
      sessionRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (callState === "idle" || callState === "queued" || callState === "error") {
      stopMic();
      stopPlayback();
      setVoiceStarting(false);
    }
  }, [callState]);

  useEffect(() => {
    fetchHealth()
      .then((h) => {
        const missing: string[] = [];
        if (!h.providers.deepgramConfigured && h.providers.stt.includes("stub")) {
          missing.push("listening");
        }
        if (!h.providers.cartesiaConfigured && h.providers.tts.includes("stub")) {
          missing.push("speech");
        }
        if (missing.length) {
          setDegradeHint(`Voice ${missing.join(" / ")} unavailable. Text still works.`);
        }
      })
      .catch(() => setDegradeHint("Server offline."));
  }, [repoId, callState, wsStatus]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    historyEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [transcript, partial]);

  const canCall = Boolean(repoId) && wsStatus === "open";
  const liveActive =
    voiceStarting ||
    callState === "listening" ||
    callState === "speaking" ||
    callState === "thinking" ||
    callState === "tool_pending";
  const status = useMemo(
    () => statusParts(callState, voiceStarting, micLive, wsStatus),
    [callState, voiceStarting, micLive, wsStatus],
  );
  const orb = voiceOrbState(callState, voiceStarting);

  const chatLines = useMemo(() => {
    const keep = 6;
    return transcript.slice(-keep);
  }, [transcript]);

  async function onIndex() {
    if (indexingRef.current) return;
    indexingRef.current = true;
    armCoyote(sendCoyoteRef);
    setBusy(true);
    setError(null);
    setRepoStatus(null);
    try {
      const res = await indexRepo(url);
      setRepoId(res.repoId);
      const files =
        typeof res.fileCount === "number" ? `${res.fileCount} files` : null;
      setRepoStatus(
        [res.message ?? res.status, files].filter(Boolean).join(" · "),
      );
      triggerImpact();
      armCoyote(voiceCoyoteRef, COYOTE_MS * 2);
    } catch (e) {
      setRepoId(null);
      setRepoStatus(null);
      setError(e instanceof Error ? e.message : "Index failed");
    } finally {
      indexingRef.current = false;
      setBusy(false);
    }
  }

  async function startVoice() {
    if (!repoId) return;
    if (!canCall && !inCoyote(voiceCoyoteRef)) return;
    setError(null);
    setVoiceStarting(true);
    setCallState("listening");
    try {
      stopMic();
      stopPlayback();
      await playerRef.current?.unlock();
      const mic = await startMicPcm((pcm) => {
        sessionRef.current?.send({
          type: "audio",
          chunkBase64: pcm16ToBase64(pcm),
          mime: "audio/pcm",
        });
      });
      micRef.current = mic;
      setMicLive(true);
      sessionRef.current?.send({
        type: "start_call",
        repoId,
        mode: "voice",
      });
      triggerImpact();
      armCoyote(bargeCoyoteRef, COYOTE_MS * 2);
    } catch (e) {
      setVoiceStarting(false);
      setCallState("idle");
      stopMic();
      setError(
        e instanceof Error
          ? e.message
          : "Microphone permission is required",
      );
    }
  }

  function pauseVoice() {
    if (callState === "speaking") {
      stopPlayback();
      armCoyote(bargeCoyoteRef);
      try {
        sessionRef.current?.send({ type: "barge_in" });
      } catch {
        /* ignore */
      }
      setCallState("listening");
      return;
    }
    forceClearLocal();
    setCallState("idle");
    try {
      sessionRef.current?.send({ type: "end_call" });
    } catch {
      /* ignore */
    }
  }

  function sendText() {
    const text = textInput.trim();
    if (!text) return;
    if (wsStatus !== "open" && !inCoyote(sendCoyoteRef)) {
      setError("Disconnected. Reconnect to send.");
      return;
    }
    armCoyote(sendCoyoteRef);
    setTextInput("");
    pendingUserRef.current = text;
    setTranscript((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", text, pending: true },
    ]);
    try {
      sessionRef.current?.send({
        type: "text_message",
        text,
        ...(repoId ? { repoId } : {}),
      });
    } catch {
      pendingUserRef.current = null;
      setTranscript((prev) =>
        prev.map((l) =>
          l.pending && l.text === text
            ? { ...l, pending: false, text: `${text} (failed)` }
            : l,
        ),
      );
      setError("Send failed.");
    }
  }

  function reconnect() {
    forceClearLocal();
    setError(null);
    setDegradeHint(null);
    setCallState("idle");
    connectSession();
  }

  return (
    <main className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-5xl flex-col gap-8 px-5 py-8 sm:px-6 sm:py-10">
      <ImpactFlash active={flash} />

      <motion.section
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springSoft}
      >
        <h2 className="type-title text-[15px] text-ink">Repository Link</h2>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-stretch">
          <Input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void onIndex();
            }}
            placeholder="https://github.com/owner/repo"
            aria-label="GitHub repository URL"
            className="min-h-[3.25rem] flex-1"
          />
          <Button
            variant="solid"
            className="h-[3.25rem] shrink-0 px-6"
            disabled={busy}
            onClick={() => void onIndex()}
          >
            {busy ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
            ) : (
              "Link"
            )}
          </Button>
        </div>
        <p
          className={cn(
            "type-meta mt-2.5 truncate",
            repoId ? "text-live" : "text-mute",
          )}
        >
          {repoId ? repoId : wsStatus === "open" ? "Ready" : wsStatus}
          {repoStatus ? ` · ${repoStatus}` : ""}
        </p>
        <AnimatePresence>
          {error ? (
            <motion.p
              key="err"
              role="alert"
              className="mt-2 text-[13px] font-medium text-danger"
              initial={reduce ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              {error}
            </motion.p>
          ) : null}
        </AnimatePresence>
        <AnimatePresence>
          {degradeHint ? (
            <motion.p
              key="deg"
              className="mt-2 text-[12px] font-medium text-mute"
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              {degradeHint}{" "}
              <button
                type="button"
                className="cursor-pointer text-ink underline-offset-2 hover:underline"
                onClick={() => setDegradeHint(null)}
              >
                Dismiss
              </button>
            </motion.p>
          ) : null}
        </AnimatePresence>
      </motion.section>

      <motion.section
        className="flex flex-wrap items-center gap-4"
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.04 }}
      >
        <VoiceOrb state={orb} />
        <div className="min-w-0 flex-1">
          <p className="type-meta text-mute">System</p>
          <p className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-ink">
            {status.join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="solid"
            disabled={liveActive || (!canCall && !inCoyote(voiceCoyoteRef))}
            onClick={() => void startVoice()}
          >
            <Play className="size-3.5" aria-hidden />
            Start
          </Button>
          <Button
            variant="quiet"
            disabled={!liveActive}
            onClick={pauseVoice}
          >
            <Pause className="size-3.5" aria-hidden />
            Pause
          </Button>
          {wsStatus !== "open" ? (
            <Button variant="ghost" onClick={reconnect}>
              <RefreshCw className="size-3.5" aria-hidden />
              Reconnect
            </Button>
          ) : null}
        </div>
      </motion.section>

      <div className="grid min-h-0 flex-1 gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(16rem,0.85fr)]">
        <motion.section
          className="flex min-h-[28rem] flex-col"
          aria-label="Chat"
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...springSoft, delay: 0.08 }}
        >
          <div className="mb-3 flex items-center gap-2">
            <Mic className="size-3.5 text-mute" aria-hidden />
            <h2 className="type-title text-[15px] text-ink">Chat</h2>
          </div>

          <div className="flex min-h-0 flex-1 flex-col rounded-[24px] bg-elevated px-4 py-4 sm:px-5">
            <ScrollArea.Root className="min-h-0 flex-1">
              <ScrollArea.Viewport className="h-full max-h-[min(22rem,42vh)] w-full">
                {chatLines.length === 0 && !partial ? (
                  <p className="type-body py-8 text-center text-[14px] text-mute">
                    Ask about the repo.
                  </p>
                ) : null}
                <AnimatePresence initial={false}>
                  {chatLines.map((line) => {
                    const isUser = line.role === "user";
                    const isSystem = line.role === "system";
                    return (
                      <motion.article
                        key={line.id}
                        layout
                        initial={reduce ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={springLayout}
                        className={cn(
                          "mb-4 max-w-[95%]",
                          isUser ? "ml-auto" : "mr-auto",
                          line.pending && "opacity-60",
                        )}
                      >
                        <div
                          className={cn(
                            "rounded-2xl px-4 py-3",
                            isUser
                              ? "bg-accent text-fog"
                              : isSystem
                                ? "bg-fill text-mute"
                                : "bg-fog text-ink",
                          )}
                        >
                          <p
                            className={cn(
                              "mb-1 text-[11px] font-semibold tracking-[-0.01em]",
                              isUser ? "text-fog/70" : "text-mute",
                            )}
                          >
                            {roleLabel(line.role)}
                            {line.pending ? "…" : ""}
                          </p>
                          <p
                            className={cn(
                              "m-0 text-[15px] font-medium leading-relaxed tracking-[-0.011em]",
                              isSystem && "text-[13px]",
                            )}
                          >
                            {line.text}
                          </p>
                        </div>
                      </motion.article>
                    );
                  })}
                </AnimatePresence>
                {partial ? (
                  <article className="mb-4 ml-auto max-w-[95%] opacity-60">
                    <div className="rounded-2xl bg-accent/80 px-4 py-3 text-fog">
                      <p className="mb-1 text-[11px] font-semibold text-fog/70">You</p>
                      <p className="m-0 text-[15px] font-medium leading-relaxed">
                        {partial}
                      </p>
                    </div>
                  </article>
                ) : null}
                <div ref={chatEndRef} />
              </ScrollArea.Viewport>
            </ScrollArea.Root>

            <div className="mt-4 flex items-end gap-2 border-t border-rule/50 pt-4">
              <Input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") sendText();
                }}
                placeholder="Message the repo"
                aria-label="Text message"
                className="min-h-[3rem]"
              />
              <Button
                variant="solid"
                className="h-[3rem] shrink-0 px-5"
                disabled={wsStatus !== "open" && !inCoyote(sendCoyoteRef)}
                onClick={sendText}
              >
                Send
              </Button>
            </div>
          </div>
        </motion.section>

        <motion.section
          className="flex min-h-[28rem] flex-col"
          aria-label="History"
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...springSoft, delay: 0.1 }}
        >
          <h2 className="type-title mb-3 text-[15px] text-ink">History</h2>
          <ScrollArea.Root className="min-h-0 flex-1">
            <ScrollArea.Viewport className="h-full max-h-[min(32rem,58vh)] w-full pr-2">
              {transcript.length === 0 ? (
                <p className="type-body text-[14px] text-mute">No turns yet.</p>
              ) : null}
              {transcript.map((line) => (
                <article
                  key={`hist-${line.id}`}
                  className="mb-4 border-b border-rule/40 pb-3 last:border-b-0"
                >
                  <p className="type-meta mb-1 text-mute">
                    {roleLabel(line.role)}
                    {line.pending ? "…" : ""}
                  </p>
                  <p
                    className={cn(
                      "m-0 text-[13px] font-medium leading-relaxed text-ink",
                      line.role === "system" && "text-mute",
                      line.pending && "opacity-60",
                    )}
                  >
                    {line.text}
                  </p>
                </article>
              ))}
              <div ref={historyEndRef} />
            </ScrollArea.Viewport>
            <ScrollArea.Scrollbar
              orientation="vertical"
              className="flex w-1 touch-none select-none p-0.5"
            >
              <ScrollArea.Thumb className="relative flex-1 rounded-full bg-ink/15" />
            </ScrollArea.Scrollbar>
          </ScrollArea.Root>
        </motion.section>
      </div>
    </main>
  );
}
