import type { CallState } from "@codecall/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { fetchHealth, indexRepo } from "./lib/api";
import { pcm16ToBase64, startMicPcm, type MicHandle } from "./lib/mic";
import { PcmPlayer } from "./lib/playback";
import {
  SessionClient,
  applyServerEvent,
  type TranscriptLine,
} from "./lib/session";

function roleLabel(role: TranscriptLine["role"]): string {
  if (role === "user") return "You";
  if (role === "assistant") return "CodeCall";
  return "System";
}

export function App() {
  const [url, setUrl] = useState("https://github.com/sindresorhus/is");
  const [repoId, setRepoId] = useState<string | null>(null);
  const [repoStatus, setRepoStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [callState, setCallState] = useState<CallState>("idle");
  const [wsStatus, setWsStatus] = useState<
    "connecting" | "open" | "closed" | "error"
  >("closed");
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [partial, setPartial] = useState("");
  const [textInput, setTextInput] = useState("");
  const [healthLine, setHealthLine] = useState("");
  const [micLive, setMicLive] = useState(false);

  const sessionRef = useRef<SessionClient | null>(null);
  const micRef = useRef<MicHandle | null>(null);
  const playerRef = useRef<PcmPlayer | null>(null);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  const pushTranscript = (line: TranscriptLine) => {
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

  useEffect(() => {
    const player = new PcmPlayer();
    playerRef.current = player;
    const client = new SessionClient({
      onStatus: setWsStatus,
      onEvent: (event) =>
        applyServerEvent(event, {
          setState: setCallState,
          pushTranscript,
          setError,
          setPartial,
          onAudio(chunkBase64, mime) {
            player.enqueueBase64(chunkBase64, mime);
          },
          onBargeLocal() {
            player.stop();
          },
        }),
    });
    sessionRef.current = client;
    client.connect();
    return () => {
      stopMic();
      player.close();
      playerRef.current = null;
      client.close();
    };
  }, []);

  useEffect(() => {
    if (callState === "idle" || callState === "queued" || callState === "error") {
      stopMic();
      stopPlayback();
    }
  }, [callState]);

  useEffect(() => {
    fetchHealth()
      .then((h) => {
        setHealthLine(
          `${h.providers.stt} · ${h.providers.tts} · ${h.providers.llm} · voice ${h.budget.activeVoiceSessions}/${h.budget.maxVoiceSessions}`,
        );
      })
      .catch(() => setHealthLine("server offline"));
  }, [repoId, callState]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [transcript, partial]);

  const canCall = Boolean(repoId) && wsStatus === "open";
  const stateLabel = useMemo(() => callState.replaceAll("_", " "), [callState]);
  const liveActive =
    callState === "listening" ||
    callState === "speaking" ||
    callState === "thinking" ||
    callState === "tool_pending";

  async function onIndex() {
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
    } catch (e) {
      setRepoId(null);
      setError(e instanceof Error ? e.message : "Index failed");
    } finally {
      setBusy(false);
    }
  }

  async function startVoice() {
    if (!repoId) return;
    setError(null);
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
    } catch (e) {
      stopMic();
      setError(
        e instanceof Error
          ? e.message
          : "Microphone permission is required for voice",
      );
    }
  }

  function endCall() {
    stopMic();
    stopPlayback();
    sessionRef.current?.send({ type: "end_call" });
  }

  function bargeIn() {
    stopPlayback();
    sessionRef.current?.send({ type: "barge_in" });
  }

  function sendText() {
    const text = textInput.trim();
    if (!text) return;
    setTextInput("");
    sessionRef.current?.send({
      type: "text_message",
      text,
      ...(repoId ? { repoId } : {}),
    });
  }

  return (
    <div className="shell">
      <header className="hero">
        <div className="hero-visual" aria-hidden="true">
          <svg className="rings" viewBox="0 0 200 200">
            <circle className="ring" cx="100" cy="100" r="36" />
            <circle className="ring" cx="100" cy="100" r="58" />
            <circle className="ring" cx="100" cy="100" r="80" />
            <circle className="ring" cx="100" cy="100" r="96" />
          </svg>
        </div>

        <div className="hero-copy">
          <h1 className="brand">CodeCall</h1>
          <p className="lede">Talk to any public repo.</p>
          <p className="support">
            Index a GitHub URL, then ask by voice or text. Answers cite real
            files.
          </p>

          <div className="cta">
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void onIndex();
              }}
              placeholder="https://github.com/owner/repo"
              aria-label="GitHub repository URL"
            />
            <button
              className="go"
              type="button"
              disabled={busy}
              onClick={() => void onIndex()}
            >
              {busy ? "Indexing…" : "Load repo"}
            </button>
          </div>

          <div className="meta">
            {repoId ? (
              <span className="ok">
                {repoId}
                {repoStatus ? ` · ${repoStatus}` : ""}
              </span>
            ) : (
              <span>No repo loaded</span>
            )}
            <span className={wsStatus === "open" ? "ok" : "bad"}>
              session {wsStatus}
            </span>
            {healthLine ? <span>{healthLine}</span> : null}
          </div>

          {error ? <p className="banner error">{error}</p> : null}
        </div>
      </header>

      <main className="desk">
        <div className="desk-frame">
          <aside className="controls">
            <div>
              <p className="block-label">Call</p>
              <div className="state-row">
                <div
                  className="state-live"
                  data-active={liveActive ? "true" : "false"}
                >
                  <span className="pulse" aria-hidden="true" />
                  {stateLabel}
                </div>
              </div>
              <p className="quiet">
                mic {micLive ? "open" : "closed"}
              </p>
            </div>

            <div>
              <p className="block-label">Actions</p>
              <div className="actions">
                <button
                  type="button"
                  className="primary"
                  disabled={!canCall}
                  onClick={() => void startVoice()}
                >
                  Start voice
                </button>
                <button
                  type="button"
                  disabled={callState === "idle" && !micLive}
                  onClick={endCall}
                >
                  End
                </button>
                <button
                  type="button"
                  disabled={callState === "idle"}
                  onClick={bargeIn}
                >
                  Barge in
                </button>
              </div>
            </div>

            <div className="composer">
              <p className="block-label">Text</p>
              <div className="composer-row">
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") sendText();
                  }}
                  placeholder={
                    repoId ? "Ask about this repo" : "Load a repo, then ask"
                  }
                  aria-label="Text message"
                />
                <button
                  type="button"
                  disabled={wsStatus !== "open"}
                  onClick={sendText}
                >
                  Send
                </button>
              </div>
            </div>

            {!repoId ? (
              <p className="banner note">
                Load a public repo above before starting voice.
              </p>
            ) : null}
          </aside>

          <section className="log" aria-label="Transcript">
            <div className="log-head">
              <p className="block-label">Transcript</p>
            </div>
            <div className="transcript" aria-live="polite">
              {transcript.length === 0 && !partial ? (
                <p className="empty">
                  Turns show up here. Start voice or send a text question once
                  a repo is ready.
                </p>
              ) : null}
              {transcript.map((line) => (
                <article
                  key={line.id}
                  className="turn"
                  data-role={line.role}
                >
                  <div className="turn-meta">{roleLabel(line.role)}</div>
                  <p className="turn-body">{line.text}</p>
                </article>
              ))}
              {partial ? (
                <article className="turn partial" data-role="user">
                  <div className="turn-meta">You</div>
                  <p className="turn-body">{partial}</p>
                </article>
              ) : null}
              <div ref={logEndRef} />
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
