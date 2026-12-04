import type { CallState, TurnTiming } from "@codecall/shared";
import * as ScrollArea from "@radix-ui/react-scroll-area";
import { BorderBeam } from "border-beam";
import {
  Coins,
  History,
  LoaderCircle,
  Mic,
  RefreshCw,
  Search,
  Sparkles,
  Volume2,
  Wrench,
  X,
} from "lucide-react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ThinkingOrb } from "thinking-orbs";
import { ImpactFlash } from "../components/ImpactFlash";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { useImpactFlash } from "../hooks/useImpactFlash";
import { useTheme } from "../hooks/useTheme";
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
  type TurnMeta,
} from "../lib/session";

type Line = TranscriptLine & { pending?: boolean };

type RepoInfo = {
  repoId: string;
  cacheHit: boolean;
  fileCount: number | null;
  shaShort: string | null;
};

function roleLabel(role: TranscriptLine["role"]): string {
  if (role === "user") return "You";
  if (role === "assistant") return "CodeCall";
  return "System";
}

function statusLabel(
  callState: CallState,
  voiceStarting: boolean,
  holdingTalk: boolean,
  wsStatus: string,
): string {
  if (wsStatus === "connecting") return "Connecting";
  if (wsStatus === "closed" || wsStatus === "error") return "Offline";
  if (voiceStarting) return "Opening mic";
  if (holdingTalk || callState === "listening") return "Listening";
  if (callState === "tool_pending") return "Looking up code";
  if (callState === "thinking") return "Thinking";
  if (callState === "speaking") return "Speaking";
  if (callState === "idle") return "Ready";
  return callState.replaceAll("_", " ");
}

function orbState(
  callState: CallState,
  voiceStarting: boolean,
  holdingTalk: boolean,
  wsStatus: string,
): "breathing" | "listening" | "working" | "searching" | "composing" | "connecting" {
  if (wsStatus === "connecting" || voiceStarting) return "connecting";
  if (holdingTalk || callState === "listening") return "listening";
  if (callState === "speaking") return "composing";
  if (callState === "tool_pending") return "searching";
  if (callState === "thinking") return "working";
  return "breathing";
}

function formatMs(ms?: number): string | null {
  if (ms == null || !Number.isFinite(ms)) return null;
  return `${Math.round(ms)}ms`;
}

function MetaPills({ meta, dark }: { meta?: TurnMeta; dark?: boolean }) {
  if (!meta) return null;
  const items: Array<{ key: string; icon: typeof Sparkles; label: string }> = [];
  const llm = formatMs(meta.llmMs);
  const tts = formatMs(meta.ttsMs);
  const tool = formatMs(meta.toolMs);
  if (llm) items.push({ key: "llm", icon: Sparkles, label: llm });
  if (tts) items.push({ key: "tts", icon: Volume2, label: tts });
  if (tool) items.push({ key: "tool", icon: Wrench, label: tool });
  if (meta.tools?.length) {
    items.push({
      key: "tools",
      icon: Search,
      label: meta.tools.slice(-2).join(", "),
    });
  }
  if (meta.costUsd != null && meta.costUsd > 0) {
    items.push({
      key: "cost",
      icon: Coins,
      label: `~$${meta.costUsd.toFixed(3)}`,
    });
  }
  if (!items.length) return null;

  return (
    <span className="ml-auto flex max-w-[70%] flex-wrap items-center justify-end gap-1">
      {items.map(({ key, icon: Icon, label }) => (
        <span
          key={key}
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tracking-[-0.01em]",
            dark ? "bg-fog/15 text-fog/80" : "bg-fill text-mute",
          )}
          title={label}
        >
          <Icon className="size-2.5 shrink-0 opacity-80" aria-hidden />
          <span className="truncate">{label}</span>
        </span>
      ))}
    </span>
  );
}

export function SessionPage() {
  const reduce = useReducedMotion();
  const { theme } = useTheme();
  const { flash, triggerImpact } = useImpactFlash();
  const beamTheme = theme === "dark" ? "dark" : "light";
  const orbTheme = theme === "dark" ? "dark" : "light";

  const [url, setUrl] = useState("");
  const [repo, setRepo] = useState<RepoInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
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
  const [historyOpen, setHistoryOpen] = useState(false);
  const [holdingTalk, setHoldingTalk] = useState(false);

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
  const turnToolsRef = useRef<string[]>([]);
  const turnCitesRef = useRef<string[]>([]);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Synchronous hold flag so async mic setup cannot outlive a quick click. */
  const pttHeldRef = useRef(false);
  const pttGenRef = useRef(0);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 1800);
  };

  const attachMetaToLastAssistant = (patch: Partial<TurnMeta>) => {
    setTranscript((prev) => {
      for (let i = prev.length - 1; i >= 0; i--) {
        if (prev[i]?.role !== "assistant") continue;
        const next = [...prev];
        const line = next[i]!;
        next[i] = {
          ...line,
          meta: {
            ...line.meta,
            ...patch,
            tools: patch.tools ?? line.meta?.tools,
            cites: patch.cites ?? line.meta?.cites,
          },
        };
        return next;
      }
      return prev;
    });
  };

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
    if (line.role === "assistant") {
      const tools = turnToolsRef.current.length
        ? [...turnToolsRef.current]
        : undefined;
      const cites = turnCitesRef.current.length
        ? [...turnCitesRef.current]
        : undefined;
      turnToolsRef.current = [];
      turnCitesRef.current = [];
      setTranscript((prev) => [...prev, { ...line, meta: { tools, cites } }]);
      return;
    }
    if (line.role === "system") return;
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
    setHoldingTalk(false);
    pttHeldRef.current = false;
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
              showToast("Switched to text");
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
          onTiming(timing: TurnTiming) {
            attachMetaToLastAssistant({
              llmMs: timing.tLlmFirstMs,
              ttsMs: timing.tTtsFirstMs,
              toolMs: timing.tToolMs,
              costUsd: timing.estimatedCostUsd,
            });
          },
          onTool(name, phase) {
            if (phase === "start") {
              turnToolsRef.current = [...turnToolsRef.current, name];
            }
          },
          onCite(path, startLine, endLine) {
            turnCitesRef.current = [
              ...turnCitesRef.current,
              `${path}:${startLine}-${endLine}`,
            ];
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
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      player.close();
      playerRef.current = null;
      sessionRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
          setDegradeHint(
            `Voice ${missing.join(" / ")} unavailable. Text still works.`,
          );
        }
      })
      .catch(() => setDegradeHint("Server offline."));
  }, [repo?.repoId, callState, wsStatus]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    historyEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [transcript, partial, historyOpen]);

  const status = statusLabel(callState, voiceStarting, holdingTalk, wsStatus);
  const prevStatusRef = useRef(status);
  useEffect(() => {
    if (prevStatusRef.current === status) return;
    prevStatusRef.current = status;
    if (
      status === "Listening" ||
      status === "Speaking" ||
      status === "Looking up code" ||
      status === "Indexed" ||
      status === "Cache hit"
    ) {
      showToast(status);
    }
  }, [status]);

  const canCall = Boolean(repo?.repoId) && wsStatus === "open";

  async function onIndex() {
    if (indexingRef.current) return;
    indexingRef.current = true;
    armCoyote(sendCoyoteRef);
    setBusy(true);
    setError(null);
    setRepo(null);
    try {
      const res = await indexRepo(url);
      setRepo({
        repoId: res.repoId,
        cacheHit: Boolean(res.cacheHit),
        fileCount: typeof res.fileCount === "number" ? res.fileCount : null,
        shaShort: typeof res.sha === "string" ? res.sha.slice(0, 7) : null,
      });
      showToast(res.cacheHit ? "Cached" : "Indexed");
      triggerImpact();
      armCoyote(voiceCoyoteRef, COYOTE_MS * 2);
    } catch (e) {
      setRepo(null);
      setError(e instanceof Error ? e.message : "Index failed");
    } finally {
      indexingRef.current = false;
      setBusy(false);
    }
  }

  async function beginHold() {
    if (!repo?.repoId) return;
    if (!canCall && !inCoyote(voiceCoyoteRef)) return;
    if (pttHeldRef.current) return;

    pttHeldRef.current = true;
    const gen = ++pttGenRef.current;
    setError(null);
    setVoiceStarting(true);
    setHoldingTalk(true);
    setCallState("listening");
    setPartial("");

    try {
      stopMic();
      stopPlayback();
      await playerRef.current?.unlock();
      if (!pttHeldRef.current || gen !== pttGenRef.current) {
        forceClearLocal();
        setCallState("idle");
        return;
      }
      const mic = await startMicPcm((pcm) => {
        if (!pttHeldRef.current) return;
        sessionRef.current?.send({
          type: "audio",
          chunkBase64: pcm16ToBase64(pcm),
          mime: "audio/pcm",
        });
      });
      if (!pttHeldRef.current || gen !== pttGenRef.current) {
        mic.stop();
        forceClearLocal();
        setCallState("idle");
        try {
          sessionRef.current?.send({ type: "end_call" });
        } catch {
          /* ignore */
        }
        return;
      }
      micRef.current = mic;
      setMicLive(true);
      sessionRef.current?.send({
        type: "start_call",
        repoId: repo.repoId,
        mode: "voice",
      });
      setVoiceStarting(false);
      triggerImpact();
    } catch (e) {
      pttHeldRef.current = false;
      setVoiceStarting(false);
      setHoldingTalk(false);
      setCallState("idle");
      stopMic();
      setError(
        e instanceof Error
          ? e.message
          : "Microphone permission is required",
      );
    }
  }

  function endHold() {
    if (!pttHeldRef.current && !holdingTalk && !voiceStarting) return;
    pttHeldRef.current = false;
    pttGenRef.current += 1;
    setHoldingTalk(false);
    setVoiceStarting(false);
    stopMic();
    stopPlayback();
    setPartial("");
    try {
      // Server flushes the buffered utterance, speaks the reply, then idles.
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
    turnToolsRef.current = [];
    turnCitesRef.current = [];
    setTranscript((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", text, pending: true },
    ]);
    try {
      sessionRef.current?.send({
        type: "text_message",
        text,
        ...(repo?.repoId ? { repoId: repo.repoId } : {}),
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

  const holding = holdingTalk || voiceStarting;
  const talkDisabled = (!canCall && !inCoyote(voiceCoyoteRef)) || busy;

  return (
    <main className="relative mx-auto flex min-h-[calc(100vh-3rem)] max-w-5xl flex-col gap-4 px-5 py-6 sm:px-6 sm:py-8">
      <ImpactFlash active={flash} />

      {/* Compact repo row */}
      <motion.section
        initial={reduce ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springSoft}
        className="flex flex-col gap-2"
      >
        <div className="flex items-center gap-2">
          <Input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void onIndex();
            }}
            placeholder="https://github.com/owner/repo"
            aria-label="GitHub repository URL"
            className="h-9 min-h-0 flex-1 rounded-full px-3 text-[13px]"
          />
          <Button
            variant="solid"
            size="md"
            className="h-9 shrink-0 rounded-full px-4 text-[13px]"
            disabled={busy || !url.trim()}
            onClick={() => void onIndex()}
          >
            {busy ? (
              <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
            ) : (
              "Link"
            )}
          </Button>
          {wsStatus !== "open" ? (
            <Button
              variant="ghost"
              className="h-9 px-3 text-[13px]"
              onClick={reconnect}
            >
              <RefreshCw className="size-3.5" aria-hidden />
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold",
              wsStatus === "open" ? "bg-live/15 text-live" : "bg-fill text-mute",
            )}
          >
            {wsStatus === "open" ? "Online" : wsStatus}
          </span>
          {repo ? (
            <>
              <span className="inline-flex items-center rounded-full bg-fill px-2 py-0.5 text-[11px] font-semibold text-ink">
                {repo.repoId}
              </span>
              <span className="inline-flex items-center rounded-full bg-fill px-2 py-0.5 text-[11px] font-semibold text-mute">
                {repo.cacheHit ? "Cached" : "Fresh"}
              </span>
              {repo.fileCount != null ? (
                <span className="inline-flex items-center rounded-full bg-fill px-2 py-0.5 text-[11px] font-semibold text-mute">
                  {repo.fileCount} files
                </span>
              ) : null}
            </>
          ) : (
            <span className="text-[11px] font-medium text-mute">
              Paste a public GitHub URL
            </span>
          )}
        </div>
        <AnimatePresence>
          {error ? (
            <motion.p
              key="err"
              role="alert"
              className="text-[12px] font-medium text-danger"
              initial={reduce ? false : { opacity: 0, y: 2 }}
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
              className="text-[11px] font-medium text-mute"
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

      {/* Single chat window: voice + history + messages */}
      <motion.section
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[20px] bg-elevated"
        aria-label="Chat"
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springSoft, delay: 0.04 }}
      >
        {/* In-window chrome */}
        <div className="flex items-center gap-3 border-b border-rule/40 px-3 py-2.5 sm:px-4">
          <ThinkingOrb
            state={orbState(callState, voiceStarting, holdingTalk, wsStatus)}
            size={32}
            theme={orbTheme}
            aria-label={status}
          />
          <div className="relative min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold tracking-[-0.02em] text-ink">
              {status}
              {micLive ? " · mic" : ""}
            </p>
            <AnimatePresence mode="wait">
              {toast ? (
                <motion.p
                  key={toast}
                  className="absolute left-0 top-full mt-0.5 text-[11px] font-medium text-mute"
                  initial={reduce ? false : { opacity: 0, y: -2 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                >
                  {toast}
                </motion.p>
              ) : null}
            </AnimatePresence>
          </div>

          <div className="flex items-center gap-1.5">
            {holding ? (
              <BorderBeam
                size="sm"
                colorVariant="mono"
                theme={beamTheme}
                strength={0.75}
                active
              >
                <button
                  type="button"
                  disabled={talkDisabled && !holding}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    void beginHold();
                  }}
                  onPointerUp={(e) => {
                    e.preventDefault();
                    endHold();
                  }}
                  onPointerCancel={() => endHold()}
                  onContextMenu={(e) => e.preventDefault()}
                  className={cn(
                    "inline-flex h-8 select-none items-center gap-1.5 rounded-full bg-accent px-3 text-[12px] font-semibold text-fog",
                    "cursor-pointer outline-none active:scale-[0.98]",
                    "disabled:pointer-events-none disabled:opacity-40",
                  )}
                  aria-pressed
                  aria-label="Hold to talk"
                >
                  <Mic className="size-3.5" aria-hidden />
                  Hold
                </button>
              </BorderBeam>
            ) : (
              <button
                type="button"
                disabled={talkDisabled}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  void beginHold();
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  endHold();
                }}
                onPointerCancel={() => endHold()}
                onContextMenu={(e) => e.preventDefault()}
                className={cn(
                  "inline-flex h-8 select-none items-center gap-1.5 rounded-full bg-fill px-3 text-[12px] font-semibold text-ink",
                  "cursor-pointer outline-none transition-colors hover:bg-accent-soft active:scale-[0.98]",
                  "disabled:pointer-events-none disabled:opacity-40",
                  "focus-visible:ring-2 focus-visible:ring-ink/20",
                )}
                aria-pressed={false}
                aria-label="Hold to talk"
              >
                <Mic className="size-3.5" aria-hidden />
                Hold
              </button>
            )}

            <button
              type="button"
              className={cn(
                "inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-mute",
                "hover:bg-fill hover:text-ink",
                historyOpen && "bg-fill text-ink",
              )}
              aria-pressed={historyOpen}
              aria-label="History"
              onClick={() => setHistoryOpen((v) => !v)}
            >
              <History className="size-3.5" aria-hidden />
            </button>
          </div>
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col px-3 pb-3 pt-2 sm:px-4">
          <AnimatePresence>
            {historyOpen ? (
              <motion.div
                key="history"
                className="absolute inset-0 z-20 flex flex-col bg-elevated px-3 py-3 sm:px-4"
                initial={reduce ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={springSoft}
              >
                <div className="mb-2 flex items-center gap-2">
                  <h3 className="text-[13px] font-semibold text-ink">History</h3>
                  <button
                    type="button"
                    className="ml-auto inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-mute hover:bg-fill hover:text-ink"
                    aria-label="Close history"
                    onClick={() => setHistoryOpen(false)}
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </div>
                <ScrollArea.Root className="min-h-0 flex-1">
                  <ScrollArea.Viewport className="h-full w-full pr-1">
                    {transcript.length === 0 ? (
                      <p className="text-[13px] text-mute">No turns yet.</p>
                    ) : null}
                    {transcript.map((line) => (
                      <article
                        key={`hist-${line.id}`}
                        className="mb-3 border-b border-rule/40 pb-2.5 last:border-b-0"
                      >
                        <div className="mb-1 flex items-center gap-2">
                          <p className="text-[11px] font-semibold text-mute">
                            {roleLabel(line.role)}
                          </p>
                          <MetaPills meta={line.meta} />
                        </div>
                        <p className="m-0 text-[13px] font-medium leading-relaxed text-ink">
                          {line.text}
                        </p>
                      </article>
                    ))}
                    <div ref={historyEndRef} />
                  </ScrollArea.Viewport>
                </ScrollArea.Root>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <ScrollArea.Root className="min-h-0 flex-1">
            <ScrollArea.Viewport className="h-[min(26rem,52vh)] w-full">
              {transcript.length === 0 && !partial ? (
                <p className="py-8 text-center text-[13px] text-mute">
                  Hold the mic to talk, or type below.
                </p>
              ) : null}
              <AnimatePresence initial={false}>
                {transcript.map((line) => {
                  const isUser = line.role === "user";
                  return (
                    <motion.article
                      key={line.id}
                      layout
                      initial={reduce ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={springLayout}
                      className={cn(
                        "mb-3 max-w-[min(40rem,94%)]",
                        isUser ? "ml-auto" : "mr-auto",
                        line.pending && "opacity-60",
                      )}
                    >
                      <div
                        className={cn(
                          "rounded-2xl px-3.5 py-2.5",
                          isUser ? "bg-accent text-fog" : "bg-fog text-ink",
                        )}
                      >
                        <div className="mb-1 flex items-center gap-2">
                          <p
                            className={cn(
                              "text-[11px] font-semibold tracking-[-0.01em]",
                              isUser ? "text-fog/70" : "text-mute",
                            )}
                          >
                            {roleLabel(line.role)}
                            {line.pending ? "…" : ""}
                          </p>
                          {!isUser ? <MetaPills meta={line.meta} /> : null}
                        </div>
                        <p className="m-0 text-[14px] font-medium leading-relaxed tracking-[-0.011em]">
                          {line.text}
                        </p>
                        {line.meta?.cites?.length ? (
                          <p
                            className={cn(
                              "mt-1.5 text-[10px] font-medium",
                              isUser ? "text-fog/60" : "text-mute",
                            )}
                          >
                            {line.meta.cites.slice(0, 2).join(" · ")}
                          </p>
                        ) : null}
                      </div>
                    </motion.article>
                  );
                })}
              </AnimatePresence>
              {partial ? (
                <article className="mb-3 ml-auto max-w-[min(40rem,94%)] opacity-70">
                  <div className="rounded-2xl bg-accent/80 px-3.5 py-2.5 text-fog">
                    <p className="mb-1 text-[11px] font-semibold text-fog/70">
                      You
                    </p>
                    <p className="m-0 text-[14px] font-medium leading-relaxed">
                      {partial}
                    </p>
                  </div>
                </article>
              ) : null}
              <div ref={chatEndRef} />
            </ScrollArea.Viewport>
          </ScrollArea.Root>

          <div className="mt-2 flex items-center gap-2 border-t border-rule/40 pt-2.5">
            <Input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") sendText();
              }}
              placeholder="Message the repo"
              aria-label="Text message"
              className="h-9 min-h-0 rounded-full px-3 text-[13px]"
            />
            <Button
              variant="solid"
              className="h-9 shrink-0 rounded-full px-4 text-[13px]"
              disabled={wsStatus !== "open" && !inCoyote(sendCoyoteRef)}
              onClick={sendText}
            >
              Send
            </Button>
          </div>
        </div>
      </motion.section>
    </main>
  );
}
