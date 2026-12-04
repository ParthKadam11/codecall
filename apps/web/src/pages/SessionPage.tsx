import type { CallState } from "@codecall/shared";
import * as ScrollArea from "@radix-ui/react-scroll-area";
import {
  ChevronDown,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ImpactFlash } from "../components/ImpactFlash";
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

const spring = { type: "spring" as const, stiffness: 420, damping: 34 };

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
  const [showMore, setShowMore] = useState(false);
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
            code === "voice_unavailable"
          ) {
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
    logEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [transcript, partial]);

  const canCall = Boolean(repoId) && wsStatus === "open";
  const stateLabel = useMemo(
    () => (voiceStarting ? "starting" : callState.replaceAll("_", " ")),
    [callState, voiceStarting],
  );
  const liveActive =
    voiceStarting ||
    callState === "listening" ||
    callState === "speaking" ||
    callState === "thinking" ||
    callState === "tool_pending";
  const bargeArmed = callState !== "idle" || inCoyote(bargeCoyoteRef);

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

  function endCall() {
    forceClearLocal();
    setCallState("idle");
    try {
      sessionRef.current?.send({ type: "end_call" });
    } catch {
      /* ignore */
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
    <main className="mx-auto grid min-h-[calc(100vh-3rem)] max-w-5xl grid-rows-1 px-5 sm:px-6 lg:grid-cols-[17.5rem_minmax(0,1fr)] lg:gap-10">
      <ImpactFlash active={flash} />

      <aside className="flex flex-col gap-8 border-b border-rule py-8 lg:border-b-0 lg:py-10">
        <div>
          <div className="flex gap-2">
            <Input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void onIndex();
              }}
              placeholder="github.com/owner/repo"
              aria-label="GitHub repository URL"
            />
            <Button
              variant="quiet"
              className="shrink-0"
              disabled={busy}
              onClick={() => void onIndex()}
            >
              {busy ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
              ) : (
                "Load"
              )}
            </Button>
          </div>
          <p
            className={cn(
              "mt-2 text-[12px]",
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
                className="mt-2 rounded-xl bg-danger-soft px-3 py-2 text-[13px] text-danger"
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
                className="mt-2 text-[12px] text-mute"
                initial={reduce ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                {degradeHint}{" "}
                <button
                  type="button"
                  className="cursor-pointer text-blue"
                  onClick={() => setDegradeHint(null)}
                >
                  Dismiss
                </button>
              </motion.p>
            ) : null}
          </AnimatePresence>
        </div>

        <div>
          <div className="mb-3 flex items-center gap-2">
            <span
              className={cn(
                "size-1.5 rounded-full",
                liveActive ? "bg-blue" : "bg-rule",
              )}
              aria-hidden
            />
            <p className="text-[15px] font-medium capitalize tracking-[-0.01em]">
              {stateLabel}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="solid"
              disabled={!canCall && !inCoyote(voiceCoyoteRef)}
              onClick={() => void startVoice()}
            >
              Start
            </Button>
            <Button variant="quiet" onClick={endCall}>
              End
            </Button>
          </div>
        </div>

        <div className="flex gap-2">
          <Input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") sendText();
            }}
            placeholder="Message"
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

        <div>
          <button
            type="button"
            className="flex cursor-pointer items-center gap-1 text-[12px] text-mute hover:text-ink"
            aria-expanded={showMore}
            onClick={() => setShowMore((v) => !v)}
          >
            More
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform",
                showMore && "rotate-180",
              )}
              aria-hidden
            />
          </button>
          <AnimatePresence initial={false}>
            {showMore ? (
              <motion.div
                className="mt-3 space-y-2"
                initial={reduce ? false : { height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                <Button
                  variant="quiet"
                  className="w-full"
                  disabled={!bargeArmed}
                  onClick={bargeIn}
                >
                  Barge in
                </Button>
                {wsStatus !== "open" ? (
                  <Button
                    variant="solid"
                    className="w-full"
                    onClick={reconnect}
                  >
                    <RefreshCw className="size-3.5" aria-hidden />
                    Reconnect
                  </Button>
                ) : (
                  <p className="text-[12px] text-mute">
                    Mic {micLive ? "on" : "off"}
                  </p>
                )}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </aside>

      <section className="min-h-0 py-8 lg:py-10" aria-label="Transcript">
        <ScrollArea.Root className="h-[min(36rem,calc(100vh-6rem))] overflow-hidden">
          <ScrollArea.Viewport className="h-full w-full">
            {transcript.length === 0 && !partial ? (
              <p className="pt-2 text-[15px] text-mute">No messages yet.</p>
            ) : null}

            <AnimatePresence initial={false}>
              {transcript.map((line) => (
                <motion.article
                  key={line.id}
                  layout
                  initial={reduce ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={spring}
                  className="border-b border-rule/80 py-4 last:border-b-0"
                >
                  <p
                    className={cn(
                      "mb-1 text-[12px] font-medium",
                      line.role === "user"
                        ? "text-blue"
                        : line.role === "system"
                          ? "text-warn"
                          : "text-mute",
                    )}
                  >
                    {roleLabel(line.role)}
                    {line.pending ? "…" : ""}
                  </p>
                  <p
                    className={cn(
                      "m-0 max-w-2xl text-[15px] leading-relaxed text-ink",
                      line.role === "system" && "text-[13px] text-mute",
                      line.pending && "opacity-60",
                    )}
                  >
                    {line.text}
                  </p>
                </motion.article>
              ))}
            </AnimatePresence>

            {partial ? (
              <article className="border-b border-rule/80 py-4 opacity-55">
                <p className="mb-1 text-[12px] font-medium text-blue">You</p>
                <p className="m-0 max-w-2xl text-[15px] leading-relaxed">
                  {partial}
                </p>
              </article>
            ) : null}
            <div ref={logEndRef} />
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar
            orientation="vertical"
            className="flex w-1 touch-none select-none p-0.5"
          >
            <ScrollArea.Thumb className="relative flex-1 rounded-full bg-ink/15" />
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>
      </section>
    </main>
  );
}
