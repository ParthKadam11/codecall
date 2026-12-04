import type { CallState } from "@codecall/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { fetchHealth, indexRepo } from "./lib/api";
import { pcm16ToBase64, startMicPcm, type MicHandle } from "./lib/mic";
import {
  SessionClient,
  applyServerEvent,
  type TranscriptLine,
} from "./lib/session";

export function App() {
  const [url, setUrl] = useState("https://github.com/sindresorhus/is");
  const [repoId, setRepoId] = useState<string | null>(null);
  const [repoStatus, setRepoStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [callState, setCallState] = useState<CallState>("idle");
  const [wsStatus, setWsStatus] = useState<"connecting" | "open" | "closed" | "error">(
    "closed",
  );
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [partial, setPartial] = useState("");
  const [textInput, setTextInput] = useState("");
  const [healthLine, setHealthLine] = useState<string>("");
  const [micLive, setMicLive] = useState(false);

  const sessionRef = useRef<SessionClient | null>(null);
  const micRef = useRef<MicHandle | null>(null);

  const pushTranscript = (line: TranscriptLine) => {
    setTranscript((prev) => [...prev, line]);
  };

  const stopMic = () => {
    micRef.current?.stop();
    micRef.current = null;
    setMicLive(false);
  };

  useEffect(() => {
    const client = new SessionClient({
      onStatus: setWsStatus,
      onEvent: (event) =>
        applyServerEvent(event, {
          setState: setCallState,
          pushTranscript,
          setError,
          setPartial,
        }),
    });
    sessionRef.current = client;
    client.connect();
    return () => {
      stopMic();
      client.close();
    };
  }, []);

  useEffect(() => {
    if (callState === "idle" || callState === "queued" || callState === "error") {
      stopMic();
    }
  }, [callState]);

  useEffect(() => {
    fetchHealth()
      .then((h) => {
        setHealthLine(
          `stt=${h.providers.stt} llm=${h.providers.llm} · voice ${h.budget.activeVoiceSessions}/${h.budget.maxVoiceSessions}`,
        );
      })
      .catch(() => setHealthLine("server offline"));
  }, [repoId, callState]);

  const canCall = Boolean(repoId) && wsStatus === "open";
  const stateLabel = useMemo(() => callState.replaceAll("_", " "), [callState]);

  async function onIndex() {
    setBusy(true);
    setError(null);
    setRepoStatus(null);
    try {
      const res = await indexRepo(url);
      setRepoId(res.repoId);
      const files =
        typeof res.fileCount === "number" ? ` · ${res.fileCount} files` : "";
      setRepoStatus(`${res.message ?? res.status}${files}`);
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
    sessionRef.current?.send({ type: "end_call" });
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
    <div className="app">
      <header className="brand">
        <h1>CodeCall</h1>
        <p>
          Paste a public GitHub repo, then talk (Deepgram live STT) or text with an
          agent that can search and cite real files.
        </p>
      </header>

      <section className="panel">
        <h2>Repository</h2>
        <div className="row">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://github.com/owner/repo"
            aria-label="GitHub repository URL"
          />
          <button className="primary" type="button" disabled={busy} onClick={onIndex}>
            {busy ? "Checking…" : "Load repo"}
          </button>
        </div>
        {repoId ? (
          <p className="status">
            Ready id <code>{repoId}</code>
            {repoStatus ? ` — ${repoStatus}` : null}
          </p>
        ) : null}
        {error ? <p className="status error">{error}</p> : null}
        {healthLine ? <p className="status">{healthLine}</p> : null}
      </section>

      <div className="grid-2">
        <section className="panel">
          <h2>Session</h2>
          <div className="row">
            <span className="state-chip" data-state={callState}>
              <span className="dot" aria-hidden="true" />
              {stateLabel}
            </span>
            <span className="status">ws: {wsStatus}</span>
            <span className="status">mic: {micLive ? "on" : "off"}</span>
          </div>
          <div className="row">
            <button type="button" className="primary" disabled={!canCall} onClick={() => void startVoice()}>
              Start voice
            </button>
            <button type="button" disabled={callState === "idle" && !micLive} onClick={endCall}>
              End
            </button>
            <button
              type="button"
              disabled={callState === "idle"}
              onClick={() => sessionRef.current?.send({ type: "barge_in" })}
            >
              Barge-in
            </button>
          </div>
          <div className="row">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") sendText();
              }}
              placeholder="Text chat (always available)"
              aria-label="Text message"
            />
            <button type="button" disabled={wsStatus !== "open"} onClick={sendText}>
              Send
            </button>
          </div>
        </section>

        <section className="panel">
          <h2>Transcript</h2>
          <div className="transcript" aria-live="polite">
            {transcript.length === 0 && !partial ? (
              <p className="status">No turns yet.</p>
            ) : null}
            {transcript.map((line) => (
              <div key={line.id} className="bubble" data-role={line.role}>
                <div className="who">{line.role}</div>
                <div>{line.text}</div>
              </div>
            ))}
            {partial ? (
              <div className="bubble" data-role="user">
                <div className="who">user (partial)</div>
                <div>{partial}</div>
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
