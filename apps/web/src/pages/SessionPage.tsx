import type { CallState } from "@codecall/shared";
import * as ScrollArea from "@radix-ui/react-scroll-area";
import { Separator } from "@radix-ui/react-separator";
import {
  ChevronDown,
  ChevronRight,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useReducedMotion,
} from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ImpactFlash } from "../components/ImpactFlash";
import { SignalField } from "../components/SignalField";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { useImpactFlash } from "../hooks/useImpactFlash";
import { fetchHealth, indexRepo } from "../lib/api";
import { cn } from "../lib/cn";
import { armCoyote, COYOTE_MS, inCoyote } from "../lib/feel";
import { pcm16ToBase64, startMicPcm, type MicHandle } from "../lib/mic";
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

const spring = { type: "spring" as const, stiffness: 380, damping: 32 };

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
  const [healthLine, setHealthLine] = useState("");
  const [degradeHint, setDegradeHint] = useState<string | null>(null);
  const [micLive, setMicLive] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [voiceStarting, setVoiceStarting] = useState(false);

  const sessionRef = useRef<SessionClient | null>(null);
  const micRef = useRef<MicHandle | null>(null);
  const playerRef = useRef<PcmPlayer | null>(null);
  const logEndRef = useRef<HTMLDivElement | null>(null);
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

  /** Deadlock freedom: hard local reset so the desk never stays stuck. */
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
          if (code === "stt_stub" || code === "tts_stub" || code === "voice_unavailable") {
            setDegradeHint(event.message);
          }
        }
        applyServerEvent(event, {
          setState: (s) => {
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once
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
        setHealthLine(
          `${h.providers.stt} / ${h.providers.tts} / ${h.providers.llm}`,
        );
        const missing: string[] = [];
        if (!h.providers.deepgramConfigured && h.providers.stt.includes("stub")) {
          missing.push("speech-to-text");
        }
        if (!h.providers.cartesiaConfigured && h.providers.tts.includes("stub")) {
          missing.push("speech synthesis");
        }
        if (missing.length) {
          setDegradeHint(
            `Voice ${missing.join(" and ")} unavailable. Text chat still works.`,
          );
        }
      })
      .catch(() => {
        setHealthLine("server offline");
        setDegradeHint("Server unreachable. Retry when it is back.");
      });
  }, [repoId, callState, wsStatus]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [transcript, partial]);

  const canCall = Boolean(repoId) && wsStatus === "open";
  const stateLabel = useMemo(() => callState.replaceAll("_", " "), [callState]);
  const liveActive =
    voiceStarting ||
    callState === "listening" ||
    callState === "speaking" ||
    callState === "thinking" ||
    callState === "tool_pending";
  const speaking = callState === "speaking";
  const bargeArmed =
    callState !== "idle" || inCoyote(bargeCoyoteRef) || speaking;

  const repoScent = useMemo(() => {
    try {
      const u = new URL(url);
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts[0] && parts[1]) return `${parts[0]}/${parts[1]}`;
    } catch {
      /* ignore */
    }
    return null;
  }, [url]);

  async function onIndex() {
    if (indexingRef.current && !inCoyote(sendCoyoteRef)) return;
    if (indexingRef.current) return;
    indexingRef.current = true;
    armCoyote(sendCoyoteRef);
    setBusy(true);
    setError(null);
    setRepoStatus("Indexing…");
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
          : "Microphone permission is required for voice",
      );
    }
  }

  function endCall() {
    forceClearLocal();
    setCallState("idle");
    try {
      sessionRef.current?.send({ type: "end_call" });
    } catch {
      /* socket may be down — local clear still happened */
    }
  }

  function bargeIn() {
    if (!bargeArmed && callState === "idle") return;
    stopPlayback();
    armCoyote(bargeCoyoteRef);
    try {
      sessionRef.current?.send({ type: "barge_in" });
    } catch {
      /* ignore */
    }
    setCallState("listening");
  }

  function sendText() {
    const text = textInput.trim();
    if (!text) return;
    if (wsStatus !== "open" && !inCoyote(sendCoyoteRef)) {
      setError("Session disconnected. Reconnect, then send again.");
      return;
    }
    armCoyote(sendCoyoteRef);
    setTextInput("");
    pendingUserRef.current = text;
    // Optimistic UI — show the turn before the server echoes it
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
            ? { ...l, pending: false, text: `${text} (failed to send)` }
            : l,
        ),
      );
      setError("Could not send. Check the connection and retry.");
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
    <div className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-[1440px] flex-col px-5 sm:px-8 lg:px-10">
      <ImpactFlash active={flash} />

      <div className="flex flex-wrap items-center gap-2 border-b border-rule/70 py-4">
        <nav
          className="type-ui flex items-center gap-1 text-[0.85rem] text-mute"
          aria-label="Breadcrumb"
        >
          <Link to="/" className="hover:text-ink">
            Home
          </Link>
          <ChevronRight className="size-3.5 opacity-50" aria-hidden />
          <span className="text-ink">Session</span>
        </nav>
        <span className="type-ui ml-auto font-mono text-[0.75rem] text-mute">
          /session
        </span>
      </div>

      <AnimatePresence>
        {degradeHint ? (
          <motion.div
            key="degrade"
            className="type-ui mt-4 flex flex-wrap items-center gap-3 border border-warn/40 bg-warn/10 px-3 py-2.5 text-[0.88rem] text-ink"
            initial={reduce ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <span className="flex-1">{degradeHint}</span>
            <Button
              variant="ghost"
              className="!px-2.5 !py-1.5 text-[0.8rem]"
              onClick={() => setDegradeHint(null)}
            >
              Dismiss
            </Button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="grid flex-1 gap-0 lg:grid-cols-[minmax(17rem,22rem)_minmax(0,1fr)]">
        <aside className="flex flex-col gap-5 border-b border-rule/70 py-6 lg:border-b-0 lg:border-r lg:pr-6">
          {/* Progressive disclosure: primary path first */}
          <div>
            <p className="type-micro mb-1 text-mute">Repository</p>
            <p className="type-ui mb-3 text-[0.82rem] text-mute">
              {repoScent
                ? `Will index ${repoScent}`
                : "Paste a public github.com/owner/repo URL"}
            </p>
            <div className="flex flex-col gap-2">
              <Input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void onIndex();
                }}
                placeholder="https://github.com/owner/repo"
                aria-label="GitHub repository URL"
              />
              <Button
                variant="solid"
                disabled={busy}
                onClick={() => void onIndex()}
              >
                {busy ? (
                  <span className="inline-flex items-center gap-2">
                    <LoaderCircle className="size-4 animate-spin" aria-hidden />
                    Indexing
                  </span>
                ) : repoScent ? (
                  `Load ${repoScent}`
                ) : (
                  "Load repo"
                )}
              </Button>
            </div>
            <p
              className={cn(
                "type-ui mt-3 text-[0.82rem]",
                repoId ? "text-live" : "text-mute",
              )}
            >
              {repoId
                ? `Ready · ${repoId}${repoStatus ? ` · ${repoStatus}` : ""}`
                : "No repo loaded yet"}
            </p>
            <AnimatePresence>
              {error ? (
                <motion.p
                  key="err"
                  role="alert"
                  className="type-ui mt-3 bg-danger-soft px-3 py-2 text-[0.88rem] text-danger"
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                >
                  {error}
                </motion.p>
              ) : null}
            </AnimatePresence>
          </div>

          <SignalField
            className="min-h-[120px]"
            active={liveActive || micLive}
            speaking={speaking}
          />

          <div>
            <p className="type-micro mb-1 text-mute">Call</p>
            <p className="type-ui mb-3 text-[0.82rem] text-mute">
              {repoId
                ? "Start voice to talk about this repo"
                : "Load a repo before starting voice"}
            </p>
            <LayoutGroup>
              <div className="mb-3 flex items-center gap-3">
                <motion.span
                  layout
                  className={cn(
                    "size-2.5 rounded-full",
                    liveActive ? "bg-cobalt" : "bg-rule",
                  )}
                  animate={
                    liveActive && !reduce
                      ? { scale: [1, 1.35, 1], opacity: [1, 0.55, 1] }
                      : { scale: 1, opacity: 1 }
                  }
                  transition={{
                    duration: 1.3,
                    repeat: liveActive ? Infinity : 0,
                    ease: "easeInOut",
                  }}
                />
                <motion.p
                  key={stateLabel}
                  className="type-display text-[1.4rem] leading-none"
                  initial={reduce ? false : { y: 8, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.2 }}
                >
                  {voiceStarting ? "starting" : stateLabel}
                </motion.p>
              </div>
            </LayoutGroup>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="signal"
                disabled={!canCall && !inCoyote(voiceCoyoteRef)}
                onClick={() => void startVoice()}
              >
                Start voice
              </Button>
              <Button onClick={endCall}>End</Button>
            </div>
          </div>

          <div>
            <p className="type-micro mb-1 text-mute">Ask in text</p>
            <p className="type-ui mb-3 text-[0.82rem] text-mute">
              Always available — works when voice is busy or offline
            </p>
            <div className="flex gap-2">
              <Input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") sendText();
                }}
                placeholder={
                  repoId ? "Ask about this repo" : "Load a repo first"
                }
                aria-label="Text message"
              />
              <Button
                variant="solid"
                className="shrink-0"
                disabled={wsStatus !== "open" && !inCoyote(sendCoyoteRef)}
                onClick={sendText}
              >
                Send
              </Button>
            </div>
          </div>

          {/* Progressive disclosure — advanced controls */}
          <div className="border-t border-rule/70 pt-4">
            <button
              type="button"
              className="type-ui flex w-full cursor-pointer items-center justify-between text-[0.88rem] text-mute hover:text-ink"
              aria-expanded={showAdvanced}
              onClick={() => setShowAdvanced((v) => !v)}
            >
              More controls
              <ChevronDown
                className={cn(
                  "size-4 transition-transform",
                  showAdvanced && "rotate-180",
                )}
                aria-hidden
              />
            </button>
            <AnimatePresence initial={false}>
              {showAdvanced ? (
                <motion.div
                  key="adv"
                  className="mt-3 space-y-3 overflow-hidden"
                  initial={reduce ? false : { height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22 }}
                >
                  <Button
                    className="w-full"
                    disabled={!bargeArmed}
                    onClick={bargeIn}
                  >
                    Barge in
                  </Button>
                  <p className="type-ui text-[0.78rem] text-mute">
                    Mic {micLive ? "open" : "closed"}
                    {healthLine ? ` · ${healthLine}` : ""}
                  </p>
                  <p
                    className={cn(
                      "type-ui text-[0.78rem]",
                      wsStatus === "open" ? "text-live" : "text-danger",
                    )}
                  >
                    Socket {wsStatus}
                  </p>
                  {wsStatus !== "open" ? (
                    <Button
                      variant="solid"
                      className="w-full"
                      onClick={reconnect}
                    >
                      <RefreshCw className="size-3.5" aria-hidden />
                      Reconnect
                    </Button>
                  ) : null}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </aside>

        <section className="flex min-h-0 flex-col lg:pl-6" aria-label="Transcript">
          <div className="flex items-center justify-between border-b border-rule/70 py-4">
            <p className="type-micro text-mute">Transcript</p>
            {busy ? (
              <span className="type-ui inline-flex items-center gap-1.5 text-[0.78rem] text-mute">
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
                Still indexing
              </span>
            ) : null}
          </div>
          <ScrollArea.Root className="h-[min(32rem,calc(100vh-14rem))] flex-1 overflow-hidden">
            <ScrollArea.Viewport className="h-full w-full py-3">
              {transcript.length === 0 && !partial ? (
                <p className="type-ui my-10 max-w-md text-mute">
                  Load a repo, then start voice or send a question. Turns show
                  up here.
                </p>
              ) : null}

              <AnimatePresence initial={false}>
                {transcript.map((line) => (
                  <motion.article
                    key={line.id}
                    layout
                    initial={reduce ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={spring}
                    className="py-3.5"
                  >
                    <div
                      className={cn(
                        "type-micro mb-1.5",
                        line.role === "user"
                          ? "text-cobalt"
                          : line.role === "system"
                            ? "text-warn"
                            : "text-ink",
                      )}
                    >
                      {roleLabel(line.role)}
                      {line.pending ? " · sending" : ""}
                    </div>
                    <p
                      className={cn(
                        "type-ui m-0 max-w-2xl text-[1rem] leading-relaxed",
                        line.role === "system" && "text-[0.88rem] text-mute",
                        line.pending && "opacity-70",
                      )}
                    >
                      {line.text}
                    </p>
                    <Separator className="mt-3.5 h-px w-full bg-rule/60" />
                  </motion.article>
                ))}
              </AnimatePresence>

              {partial ? (
                <article className="py-3.5 opacity-60">
                  <div className="type-micro mb-1.5 text-cobalt">You</div>
                  <p className="type-ui m-0 max-w-2xl italic leading-relaxed">
                    {partial}
                  </p>
                </article>
              ) : null}
              <div ref={logEndRef} />
            </ScrollArea.Viewport>
            <ScrollArea.Scrollbar
              orientation="vertical"
              className="flex w-1.5 touch-none select-none bg-transparent p-0.5"
            >
              <ScrollArea.Thumb className="relative flex-1 rounded-full bg-ink/25" />
            </ScrollArea.Scrollbar>
          </ScrollArea.Root>
        </section>
      </div>
    </div>
  );
}
