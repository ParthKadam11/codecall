import type { CallState } from "@codecall/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { fetchHealth, indexRepo } from "./lib/api";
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

  const sessionRef = useRef<SessionClient | null>(null);

  const pushTranscript = (line: TranscriptLine) => {
    setTranscript((prev) => [...prev, line]);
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
    return () => client.close();
  }, []);

  useEffect(() => {
    fetchHealth()
      .then((h) => {
        setHealthLine(
          `llm=${h.providers.llm} · voice ${h.budget.activeVoiceSessions}/${h.budget.maxVoiceSessions} · voice$${h.budget.voiceUsdToday.toFixed(2)}/$${h.budget.voiceBudgetUsd}`,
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

  function startVoice() {
    if (!repoId) return;
    setError(null);
    sessionRef.current?.send({
      type: "start_call",
      repoId,
      mode: "voice",
    });
  }

  function endCall() {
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
          Paste a public GitHub repo. The server downloads a commit tarball, unpacks
          it safely, and indexes files for search — then talk or text with the agent.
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
          </div>
          <div className="row">
            <button type="button" className="primary" disabled={!canCall} onClick={startVoice}>
              Start voice
            </button>
            <button type="button" disabled={callState === "idle"} onClick={endCall}>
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
