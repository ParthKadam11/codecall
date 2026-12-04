import {
  ServerEventSchema,
  type CallState,
  type ClientEvent,
  type ServerEvent,
} from "@codecall/shared";

export type TranscriptLine = {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
};

function wsUrl(): string {
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${window.location.host}/ws/session`;
}

export class SessionClient {
  private socket: WebSocket | null = null;
  private onEvent: (event: ServerEvent) => void;
  private onStatus: (status: "connecting" | "open" | "closed" | "error") => void;

  constructor(handlers: {
    onEvent: (event: ServerEvent) => void;
    onStatus: (status: "connecting" | "open" | "closed" | "error") => void;
  }) {
    this.onEvent = handlers.onEvent;
    this.onStatus = handlers.onStatus;
  }

  connect(): void {
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) return;
    this.onStatus("connecting");
    const socket = new WebSocket(wsUrl());
    this.socket = socket;

    socket.addEventListener("open", () => this.onStatus("open"));
    socket.addEventListener("close", () => this.onStatus("closed"));
    socket.addEventListener("error", () => this.onStatus("error"));
    socket.addEventListener("message", (msg) => {
      try {
        const parsed = ServerEventSchema.safeParse(JSON.parse(String(msg.data)));
        if (parsed.success) this.onEvent(parsed.data);
      } catch {
        /* ignore malformed */
      }
    });
  }

  send(event: ClientEvent): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      throw new Error("Session socket is not open");
    }
    this.socket.send(JSON.stringify(event));
  }

  close(): void {
    this.socket?.close();
    this.socket = null;
  }
}

export function applyServerEvent(
  event: ServerEvent,
  ctx: {
    setState: (s: CallState, detail?: string) => void;
    pushTranscript: (line: TranscriptLine) => void;
    setError: (message: string | null) => void;
    setPartial: (text: string) => void;
    onAudio?: (chunkBase64: string, mime: string) => void;
    onBargeLocal?: () => void;
  },
): void {
  switch (event.type) {
    case "state":
      ctx.setState(event.state, event.detail);
      if (
        event.state === "listening" &&
        event.detail === "barge_in"
      ) {
        ctx.onBargeLocal?.();
      }
      break;
    case "transcript":
      ctx.pushTranscript({
        id: crypto.randomUUID(),
        role: event.role,
        text: event.text,
      });
      if (event.role === "user") {
        ctx.setPartial("");
        // New user turn: stop leftover TTS locally
        ctx.onBargeLocal?.();
      }
      break;
    case "partial_transcript":
      ctx.setPartial(event.text);
      break;
    case "error":
      ctx.setError(event.message);
      break;
    case "speak":
      // Text already arrives via transcript; speak is a voice cue only
      break;
    case "audio":
      ctx.onAudio?.(event.chunkBase64, event.mime);
      break;
    case "timing":
      ctx.pushTranscript({
        id: crypto.randomUUID(),
        role: "system",
        text: `timing turn=${event.timing.turnId.slice(0, 8)} llm_first=${event.timing.tLlmFirstMs ?? "–"}ms tts_first=${event.timing.tTtsFirstMs ?? "–"}ms tools=${event.timing.tToolMs ?? "–"}ms cost~$${event.timing.estimatedCostUsd ?? 0}`,
      });
      break;
    case "tool_start":
      ctx.pushTranscript({
        id: crypto.randomUUID(),
        role: "system",
        text: `tool ▸ ${event.name}`,
      });
      break;
    case "tool_end":
      ctx.pushTranscript({
        id: crypto.randomUUID(),
        role: "system",
        text: `tool ▸ ${event.name} ${event.ok ? "ok" : "fail"}${event.summary ? ` · ${event.summary}` : ""}`,
      });
      break;
    case "cite":
      ctx.pushTranscript({
        id: crypto.randomUUID(),
        role: "system",
        text: `cite ${event.cite.path}:${event.cite.startLine}-${event.cite.endLine}`,
      });
      break;
    default:
      break;
  }
}
