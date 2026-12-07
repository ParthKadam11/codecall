import type {
  CallState,
  ProviderOption,
  TurnTiming,
} from "@codecall/shared";
import {
  ChevronDown,
  Coins,
  LoaderCircle,
  Pause,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Volume2,
  Wrench,
} from "lucide-react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ThinkingOrb } from "thinking-orbs";
import { ChatSidebar } from "../components/ChatSidebar";
import { ImpactFlash } from "../components/ImpactFlash";
import { ProviderPicker } from "../components/ProviderPicker";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { useImpactFlash } from "../hooks/useImpactFlash";
import { useTheme } from "../hooks/useTheme";
import { fetchHealth, indexRepo } from "../lib/api";
import {
  browserLiteSupported,
  speakBrowserLite,
  startBrowserListen,
  stopBrowserSpeak,
  type BrowserLiteHandle,
} from "../lib/browserLite";
import {
  createChat,
  deleteChat,
  getActiveChatId,
  getChat,
  listChats,
  setActiveChatId,
  titleFromTranscript,
  upsertChat,
  type StoredChat,
} from "../lib/chatStore";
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
import {
  getSessionToken,
  subscribeAuth,
} from "../lib/auth";
import {
  hasLlmCredentialsReady,
  subscribeSessionCredentials,
  toSetCredentialsEvent,
} from "../lib/sessionCredentials";
import { resetTabBrand, setTabBrand } from "../lib/tabBrand";

const PROVIDER_STORAGE_KEY = "codecall-providers";

type ProviderSel = {
  stt: string;
  tts: string;
  llm: string;
  path: string;
};

function readStoredProviders(): { stt?: string; tts?: string; llm?: string } | null {
  try {
    const raw = localStorage.getItem(PROVIDER_STORAGE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { stt?: string; tts?: string; llm?: string };
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}

function storeProviders(sel: { stt: string; tts: string; llm: string }) {
  try {
    localStorage.setItem(PROVIDER_STORAGE_KEY, JSON.stringify(sel));
  } catch {
    /* ignore */
  }
}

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
  wsStatus: string,
  browserLite: boolean,
): string {
  if (wsStatus === "connecting") return "Connecting";
  if (wsStatus === "closed" || wsStatus === "error") return "Offline";
  if (voiceStarting) return "Starting";
  if (callState === "tool_pending") return "Looking up code";
  if (callState === "thinking") return "Thinking";
  if (callState === "speaking") {
    return browserLite ? "Lite speaking" : "Speaking";
  }
  if (callState === "listening") {
    return browserLite ? "Lite listening" : "Listening";
  }
  if (callState === "idle") return "Ready";
  return callState.replaceAll("_", " ");
}

function orbState(
  callState: CallState,
  voiceStarting: boolean,
  wsStatus: string,
): "breathing" | "listening" | "working" | "searching" | "composing" | "connecting" {
  if (wsStatus === "connecting" || voiceStarting) return "connecting";
  if (callState === "listening") return "listening";
  if (callState === "speaking") return "composing";
  if (callState === "tool_pending") return "searching";
  if (callState === "thinking") return "working";
  return "breathing";
}

function formatMs(ms?: number): string | null {
  if (ms == null || !Number.isFinite(ms)) return null;
  return `${Math.round(ms)}ms`;
}

function MetaPills({ meta }: { meta?: TurnMeta }) {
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
          className="inline-flex items-center gap-1 rounded-md bg-fill px-1.5 py-0.5 text-[10px] font-semibold text-mute"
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
  const [providerSel, setProviderSel] = useState<ProviderSel | null>(null);
  const [providerOpts, setProviderOpts] = useState<ProviderOption[]>([]);
  const [browserLite, setBrowserLite] = useState(false);
  const [keysReady, setKeysReady] = useState(hasLlmCredentialsReady);
  const [chats, setChats] = useState<StoredChat[]>([]);
  const [activeChatId, setActiveChatIdState] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 767px)").matches
      : false,
  );
  // Collapsed by default — Auto uses whatever keys are in Settings.
  const [providersOpen, setProvidersOpen] = useState(false);
  const providersAppliedRef = useRef(false);
  const credentialsPushedRef = useRef(false);
  const credentialsAckRef = useRef(false);
  const lastCredPayloadRef = useRef<string>("");
  const voiceReadyRef = useRef(false);
  const credWaitersRef = useRef<Array<(ok: boolean) => void>>([]);
  const providerOptsRef = useRef<ProviderOption[]>([]);
  const providerSelRef = useRef<ProviderSel | null>(null);
  const browserLiteRef = useRef(false);
  const chatHydratedRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const apply = () => {
      if (mq.matches) {
        setSidebarCollapsed(true);
        setProvidersOpen(false);
      }
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const sessionRef = useRef<SessionClient | null>(null);
  const micRef = useRef<MicHandle | null>(null);
  const liteListenRef = useRef<BrowserLiteHandle | null>(null);
  const playerRef = useRef<PcmPlayer | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const indexingRef = useRef(false);
  const pendingUserRef = useRef<string | null>(null);
  const sendCoyoteRef = useRef(0);
  const voiceCoyoteRef = useRef(0);
  const bargeCoyoteRef = useRef(0);
  const turnToolsRef = useRef<string[]>([]);
  const turnCitesRef = useRef<string[]>([]);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 1800);
  };

  const refreshChatList = () => setChats(listChats());

  const loadChatIntoUi = (chat: StoredChat) => {
    setActiveChatIdState(chat.id);
    setActiveChatId(chat.id);
    setTranscript(chat.transcript.map((l) => ({ ...l })));
    setPartial("");
    setTextInput("");
    if (chat.repoUrl) setUrl(chat.repoUrl);
    if (chat.repoId) {
      setRepo((prev) =>
        prev?.repoId === chat.repoId
          ? prev
          : {
              repoId: chat.repoId!,
              cacheHit: true,
              fileCount: null,
              shaShort: null,
            },
      );
    } else {
      setRepo(null);
    }
  };

  useEffect(() => {
    const existing = listChats();
    const activeId = getActiveChatId();
    const active = (activeId && getChat(activeId)) || existing[0];
    if (active) {
      chatHydratedRef.current = true;
      setChats(existing);
      loadChatIntoUi(active);
      return;
    }
    const created = createChat();
    chatHydratedRef.current = true;
    setChats([created]);
    setActiveChatIdState(created.id);
  }, []);

  useEffect(() => {
    if (!chatHydratedRef.current || !activeChatId) return;
    const existing = getChat(activeChatId);
    if (!existing) return;
    const durable = transcript
      .filter((l) => !l.pending)
      .map(({ pending: _p, ...rest }) => rest);
    const title = titleFromTranscript(
      durable,
      existing.repoId ? existing.repoId : "New chat",
    );
    upsertChat({
      ...existing,
      title,
      transcript: durable,
      repoId: repo?.repoId ?? existing.repoId,
      repoUrl: url.trim() || existing.repoUrl,
    });
    refreshChatList();
  }, [transcript, activeChatId, repo?.repoId, url]);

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
      if (browserLiteRef.current && line.text.trim()) {
        setCallState("speaking");
        speakBrowserLite(line.text);
        window.setTimeout(() => {
          if (browserLiteRef.current) setCallState("listening");
        }, Math.min(12_000, 800 + line.text.length * 45));
      }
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

  const stopLiteListen = () => {
    liteListenRef.current?.stop();
    liteListenRef.current = null;
    browserLiteRef.current = false;
    setBrowserLite(false);
    stopBrowserSpeak();
  };

  const stopPlayback = () => {
    playerRef.current?.stop();
    stopBrowserSpeak();
  };

  const forceClearLocal = () => {
    stopMic();
    stopLiteListen();
    stopPlayback();
    setVoiceStarting(false);
    indexingRef.current = false;
    setBusy(false);
    pendingUserRef.current = null;
  };

  const pushSessionCredentials = (
    client?: SessionClient | null,
    opts?: { force?: boolean },
  ) => {
    const target = client ?? sessionRef.current;
    if (!target) return;
    const payload = toSetCredentialsEvent();
    if (!payload.secrets && !payload.values && !payload.clear) return;
    const fp = JSON.stringify({
      secrets: payload.secrets ?? {},
      values: payload.values ?? {},
      clear: payload.clear ?? false,
    });
    // Skip duplicate pushes on the same open socket (connect + Start spam).
    if (
      !opts?.force &&
      credentialsPushedRef.current &&
      lastCredPayloadRef.current === fp
    ) {
      return;
    }
    try {
      target.send(payload);
      credentialsPushedRef.current = true;
      lastCredPayloadRef.current = fp;
    } catch {
      /* socket not open yet */
    }
  };

  const tryApplyStoredProviders = (
    client: SessionClient,
    available: ProviderOption[],
    current: { stt: string; tts: string; llm: string },
  ) => {
    // Wait until BYOK keys have been acknowledged so availability is accurate.
    if (providersAppliedRef.current || !credentialsAckRef.current) return;
    providersAppliedRef.current = true;
    const stored = readStoredProviders();
    // Prefer Auto unless the visitor explicitly pinned vendors.
    const wants = stored ?? { stt: "auto", tts: "auto", llm: "auto" };
    const canUse = (kind: "stt" | "tts" | "llm", id?: string) => {
      if (!id || id.startsWith("stub")) return false;
      return available.some(
        (o) =>
          o.kind === kind &&
          o.available &&
          o.id.toLowerCase().replace(/_/g, "-") ===
            id.toLowerCase().replace(/_/g, "-"),
      );
    };
    const patch = {
      ...(canUse("stt", wants.stt) && wants.stt !== current.stt
        ? { stt: wants.stt }
        : {}),
      ...(canUse("tts", wants.tts) && wants.tts !== current.tts
        ? { tts: wants.tts }
        : {}),
      ...(canUse("llm", wants.llm) && wants.llm !== current.llm
        ? { llm: wants.llm }
        : {}),
    };
    if (Object.keys(patch).length === 0) {
      // First visit: pin Auto so resolve uses vault keys, not env defaults.
      if (!stored) {
        try {
          client.send({
            type: "set_providers",
            stt: "auto",
            tts: "auto",
            llm: "auto",
          });
          storeProviders({ stt: "auto", tts: "auto", llm: "auto" });
        } catch {
          /* socket race */
        }
      }
      return;
    }
    try {
      client.send({ type: "set_providers", ...patch });
    } catch {
      /* socket race */
    }
  };

  const connectSession = () => {
    sessionRef.current?.close();
    credentialsPushedRef.current = false;
    credentialsAckRef.current = false;
    lastCredPayloadRef.current = "";
    providersAppliedRef.current = false;
    const player = playerRef.current ?? new PcmPlayer();
    playerRef.current = player;
    const client = new SessionClient({
      onStatus: (status) => {
        setWsStatus(status);
        if (status === "open") {
          const token = getSessionToken();
          if (token) {
            try {
              client.send({ type: "auth", token });
            } catch {
              /* race */
            }
          }
          // Push browser-local keys into the session vault before voice/providers.
          pushSessionCredentials(client);
          // Empty draft: nothing to push — still allow provider restore.
          if (!credentialsPushedRef.current) {
            credentialsAckRef.current = true;
          }
        }
      },
      onEvent: (event) => {
        if (event.type === "error") {
          const code = event.code;
          if (
            code === "stt_stub" ||
            code === "tts_stub" ||
            code === "stt_byok" ||
            code === "tts_byok" ||
            code === "stt_fallback" ||
            code === "tts_fallback" ||
            code === "voice_unavailable" ||
            code === "llm_budget" ||
            code === "llm_credentials" ||
            code === "rate_limited" ||
            code === "stt_connect_failed" ||
            code === "auth_failed"
          ) {
            setDegradeHint(event.message);
          }
          if (
            code === "voice_unavailable" ||
            code === "llm_budget" ||
            code === "stt_stub" ||
            code === "tts_stub" ||
            code === "stt_connect_failed" ||
            code === "browser_lite"
          ) {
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
          onCredentials(ev) {
            const ready = ev.ready.llm || hasLlmCredentialsReady();
            setKeysReady(ready);
            voiceReadyRef.current = Boolean(ev.ready.voice);
            // Don't ack the empty pre-BYOK snapshot — wait until the vault
            // reflects session keys or operator env already has providers.
            if (
              credentialsPushedRef.current &&
              (ev.sessionScoped || ev.ready.llm || ev.ready.voice)
            ) {
              credentialsAckRef.current = true;
            }
            if (ev.ready.voice || ev.sessionScoped) {
              const waiters = credWaitersRef.current.splice(0);
              for (const w of waiters) w(Boolean(ev.ready.voice));
            }
            if (ev.ready.voice) {
              setDegradeHint((h) =>
                h && /No (TTS|STT) configured|Unexpected server response|Deepgram HTTP/i.test(h)
                  ? null
                  : h,
              );
            }
            if (
              credentialsAckRef.current &&
              providerOptsRef.current.length &&
              providerSelRef.current
            ) {
              tryApplyStoredProviders(
                client,
                providerOptsRef.current,
                providerSelRef.current,
              );
            }
          },
          onProviders(ev) {
            const nextSel = {
              stt: ev.stt,
              tts: ev.tts,
              llm: ev.llm,
              path: ev.path,
            };
            setProviderOpts(ev.available);
            setProviderSel(nextSel);
            providerOptsRef.current = ev.available;
            providerSelRef.current = nextSel;
            tryApplyStoredProviders(client, ev.available, nextSel);
          },
        });
      },
    });
    sessionRef.current = client;
    client.connect();
  };

  function isBrowserLiteId(id?: string) {
    return (id ?? "").toLowerCase().replace(/_/g, "-") === "browser-lite";
  }

  function changeProviders(patch: { stt?: string; tts?: string; llm?: string }) {
    const next = {
      stt: patch.stt ?? providerSel?.stt ?? "",
      tts: patch.tts ?? providerSel?.tts ?? "",
      llm: patch.llm ?? providerSel?.llm ?? "",
    };
    storeProviders(next);
    try {
      sessionRef.current?.send({ type: "set_providers", ...patch });
      if (isBrowserLiteId(next.stt) || isBrowserLiteId(next.tts)) {
        showToast("Browser lite: Start uses Web Speech");
      } else {
        showToast("Providers updated");
      }
    } catch {
      setError("Could not update providers (reconnect).");
    }
  }

  useEffect(() => {
    const player = new PcmPlayer();
    playerRef.current = player;
    connectSession();
    return () => {
      forceClearLocal();
      resetTabBrand();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      player.close();
      playerRef.current = null;
      sessionRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return subscribeSessionCredentials(() => {
      setKeysReady(hasLlmCredentialsReady());
      setDegradeHint(null);
      // Allow provider restore again after Settings save refreshes availability.
      providersAppliedRef.current = false;
      credentialsAckRef.current = false;
      pushSessionCredentials(undefined, { force: true });
      if (credentialsPushedRef.current) {
        /* ack arrives via onCredentials */
      } else {
        credentialsAckRef.current = true;
      }
    });
  }, []);

  useEffect(() => {
    return subscribeAuth(() => {
      const token = getSessionToken();
      if (!token || !sessionRef.current) return;
      try {
        sessionRef.current.send({ type: "auth", token });
        providersAppliedRef.current = false;
        credentialsAckRef.current = false;
      } catch {
        /* socket closed */
      }
    });
  }, []);

  useEffect(() => {
    if (callState === "idle" || callState === "queued" || callState === "error") {
      stopMic();
      stopPlayback();
      setVoiceStarting(false);
    }
  }, [callState]);

  useEffect(() => {
    const live =
      voiceStarting ||
      callState === "listening" ||
      callState === "speaking" ||
      callState === "thinking" ||
      callState === "tool_pending";
    setTabBrand(live ? "live" : "idle");
  }, [voiceStarting, callState]);

  useEffect(() => {
    fetchHealth()
      .then((h) => {
        if (h.providers.available?.length) {
          setProviderOpts((prev) => (prev.length ? prev : h.providers.available!));
        }
        if (h.providers.selection) {
          setProviderSel((prev) =>
            prev ?? {
              stt: h.providers.selection!.stt,
              tts: h.providers.selection!.tts,
              llm: h.providers.selection!.llm,
              path: h.providers.selection!.path,
            },
          );
        }
        const missing: string[] = [];
        if (
          !h.providers.deepgramConfigured &&
          String(h.providers.stt).includes("stub")
        ) {
          missing.push("listening");
        }
        if (
          !h.providers.cartesiaConfigured &&
          String(h.providers.tts).includes("stub")
        ) {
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
    const el = chatScrollRef.current;
    el?.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [transcript, partial]);

  const status = statusLabel(callState, voiceStarting, wsStatus, browserLite);
  const canCall = Boolean(repo?.repoId) && wsStatus === "open";
  const liveActive =
    browserLite ||
    voiceStarting ||
    callState === "listening" ||
    callState === "speaking" ||
    callState === "thinking" ||
    callState === "tool_pending";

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
      if (activeChatId) {
        const existing = getChat(activeChatId);
        if (existing) {
          upsertChat({
            ...existing,
            repoId: res.repoId,
            repoUrl: url.trim(),
            title:
              existing.transcript.length > 0
                ? existing.title
                : res.repoId,
          });
          refreshChatList();
        }
      }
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

  function onUnlink() {
    forceClearLocal();
    setRepo(null);
    setError(null);
    setDegradeHint(null);
    setCallState("idle");
    if (activeChatId) {
      const existing = getChat(activeChatId);
      if (existing) {
        upsertChat({
          ...existing,
          repoId: undefined,
          repoUrl: url.trim() || undefined,
        });
        refreshChatList();
      }
    }
    showToast("Unlinked");
  }

  function onNewChat() {
    forceClearLocal();
    setCallState("idle");
    setPartial("");
    setTextInput("");
    setError(null);
    const created = createChat({
      repoId: repo?.repoId,
      repoUrl: url.trim() || undefined,
      title: repo?.repoId ? `Chat ${repo.repoId}` : "New chat",
    });
    setTranscript([]);
    setActiveChatIdState(created.id);
    refreshChatList();
    showToast("New chat");
  }

  function onSelectChat(id: string) {
    if (id === activeChatId) return;
    forceClearLocal();
    setCallState("idle");
    const chat = getChat(id);
    if (!chat) return;
    loadChatIntoUi(chat);
    refreshChatList();
  }

  function onDeleteChat(id: string) {
    forceClearLocal();
    setCallState("idle");
    const next = deleteChat(id);
    refreshChatList();
    if (next) {
      loadChatIntoUi(next);
    } else {
      const created = createChat({
        repoUrl: url.trim() || undefined,
      });
      setTranscript([]);
      setRepo(null);
      setActiveChatIdState(created.id);
      refreshChatList();
    }
  }

  async function startVoice() {
    if (!repo?.repoId) return;
    if (!canCall && !inCoyote(voiceCoyoteRef)) return;
    if (liveActive) return;
    if (
      isBrowserLiteId(providerSel?.stt) ||
      isBrowserLiteId(providerSel?.tts)
    ) {
      startBrowserLite();
      return;
    }
    if (
      providerSel?.stt?.startsWith("stub") ||
      providerSel?.tts?.startsWith("stub")
    ) {
      setError(
        "Voice providers are not ready. Sign in with Google and save keys in Settings, then try Start again.",
      );
      return;
    }
    setError(null);
    setDegradeHint(null);
    setVoiceStarting(true);
    setPartial("");
    try {
      stopMic();
      stopLiteListen();
      stopPlayback();
      const token = getSessionToken();
      if (token) {
        try {
          sessionRef.current?.send({ type: "auth", token });
        } catch {
          /* ignore */
        }
      }
      // Re-push browser keys so voice never starts against an empty vault.
      pushSessionCredentials(undefined, { force: true });

      // Wait until the server confirms voice keys are in the session vault.
      // Starting before that yields Deepgram "Unexpected server response: 401".
      if (!voiceReadyRef.current) {
        const ready = await new Promise<boolean>((resolve) => {
          let settled = false;
          const done = (ok: boolean) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            credWaitersRef.current = credWaitersRef.current.filter(
              (w) => w !== done,
            );
            resolve(ok);
          };
          const timer = window.setTimeout(() => {
            done(voiceReadyRef.current);
          }, 2500);
          credWaitersRef.current.push(done);
        });
        if (!ready) {
          throw new Error(
            "Voice keys are not loaded yet. Open Settings, save Deepgram + Cartesia keys to your wallet, then try Start again.",
          );
        }
      }

      await playerRef.current?.unlock();
      sessionRef.current?.send({
        type: "start_call",
        repoId: repo.repoId,
        mode: "voice",
      });
      const mic = await startMicPcm((pcm) => {
        sessionRef.current?.send({
          type: "audio",
          chunkBase64: pcm16ToBase64(pcm),
          mime: "audio/pcm",
        });
      });
      micRef.current = mic;
      setMicLive(true);
      setVoiceStarting(false);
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

  function startBrowserLite() {
    if (!repo?.repoId) return;
    if (!canCall && !inCoyote(voiceCoyoteRef)) return;
    if (liveActive) return;
    if (!browserLiteSupported()) {
      setError("Browser lite needs Chrome desktop Web Speech support.");
      return;
    }
    setError(null);
    setDegradeHint(
      "Browser lite demo uses Web Speech in the browser. Not held to the hosted voice SLA.",
    );
    stopMic();
    stopLiteListen();
    stopPlayback();
    setPartial("");
    setCallState("listening");
    browserLiteRef.current = true;
    setBrowserLite(true);
    const handle = startBrowserListen({
      onPartial: setPartial,
      onFinal(text) {
        setPartial("");
        setCallState("thinking");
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
            repoId: repo.repoId,
          });
        } catch {
          pendingUserRef.current = null;
          setError("Send failed.");
          setCallState("listening");
        }
      },
      onError(message) {
        setError(message);
      },
    });
    if (!handle) {
      browserLiteRef.current = false;
      setBrowserLite(false);
      setCallState("idle");
      return;
    }
    liteListenRef.current = handle;
    showToast("Lite mode");
    triggerImpact();
  }

  function pauseVoice() {
    if (browserLite) {
      stopBrowserSpeak();
      if (callState === "speaking") {
        setCallState("listening");
        return;
      }
      forceClearLocal();
      setCallState("idle");
      setPartial("");
      return;
    }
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
    setPartial("");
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

  const composer = (
    <div className="flex w-full max-w-xl min-w-0 items-center gap-2">
      <Input
        type="text"
        value={textInput}
        onChange={(e) => setTextInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") sendText();
        }}
        placeholder="Message the repo…"
        aria-label="Text message"
        autoComplete="off"
        spellCheck={false}
        className="h-10 min-h-0 min-w-0 flex-1 rounded-md px-3 text-[13px] sm:px-3.5"
      />
      <Button
        variant="solid"
        className="h-10 shrink-0 rounded-md px-3 text-[13px] sm:px-4"
        disabled={wsStatus !== "open" && !inCoyote(sendCoyoteRef)}
        onClick={sendText}
      >
        Send
      </Button>
    </div>
  );

  const empty = transcript.length === 0 && !partial;

  return (
    <main className="shell relative flex h-[calc(100dvh-3rem)] flex-col overflow-hidden py-3 sm:h-[calc(100dvh-3.5rem)] sm:py-5">
      <ImpactFlash active={flash} />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 overflow-hidden sm:gap-3">
        <motion.section
          initial={reduce ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={springSoft}
          className="flex shrink-0 flex-col gap-1.5 sm:gap-2"
          aria-labelledby="repo-section-title"
        >
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="repo-section-title"
                className="type-title text-[14px] text-ink sm:text-[15px]"
              >
                Repository
              </h2>
              <p className="mt-0.5 hidden text-[12px] font-medium text-mute sm:block">
                Public GitHub URL to index for this chat
              </p>
            </div>
            <span
              className={cn(
                "chip shrink-0",
                wsStatus === "open"
                  ? "bg-live/15 text-live"
                  : "text-mute",
              )}
            >
              {wsStatus === "open" ? "Online" : wsStatus}
            </span>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <Input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !repo) void onIndex();
              }}
              placeholder="https://github.com/owner/repo"
              aria-label="GitHub repository URL"
              autoComplete="off"
              spellCheck={false}
              disabled={Boolean(repo) || busy}
              className="h-9 min-h-0 min-w-0 flex-1 rounded-md px-3 text-[13px] disabled:opacity-70 sm:px-3.5"
            />
            {repo ? (
              <Button
                variant="quiet"
                className="h-9 shrink-0 rounded-md px-3 text-[13px] sm:px-4"
                disabled={busy || liveActive}
                onClick={onUnlink}
              >
                Unlink
              </Button>
            ) : (
              <Button
                variant="solid"
                className="h-9 shrink-0 rounded-md px-3 text-[13px] sm:px-4"
                disabled={busy || !url.trim()}
                onClick={() => void onIndex()}
              >
                {busy ? (
                  <LoaderCircle
                    className="size-3.5 animate-spin"
                    aria-hidden
                  />
                ) : (
                  "Link"
                )}
              </Button>
            )}
            {wsStatus !== "open" ? (
              <Button
                variant="ghost"
                className="h-9 shrink-0 px-2.5 text-[13px] sm:px-3"
                onClick={reconnect}
                aria-label="Reconnect"
              >
                <RefreshCw className="size-3.5" aria-hidden />
              </Button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {repo ? (
              <>
                <span className="chip max-w-[14rem] truncate text-ink">
                  {repo.repoId}
                </span>
                <span className="chip text-mute">
                  {repo.cacheHit ? "Cached" : "Fresh"}
                </span>
                {repo.fileCount != null ? (
                  <span className="chip tabular-nums text-mute">
                    {repo.fileCount} files
                  </span>
                ) : null}
              </>
            ) : (
              <span className="text-[12px] font-medium text-mute">
                Paste a public GitHub URL, then Link
              </span>
            )}
          </div>
          {error ? (
            <p role="alert" className="text-[12px] font-medium text-danger">
              {error}
            </p>
          ) : null}
          {degradeHint ? (
            <p className="text-[11px] font-medium text-mute">
              {degradeHint}{" "}
              <button
                type="button"
                className="cursor-pointer text-ink underline-offset-2 hover:underline"
                onClick={() => setDegradeHint(null)}
              >
                Dismiss
              </button>
            </p>
          ) : null}
        </motion.section>

        {providerSel && providerOpts.length ? (
          <motion.section
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...springSoft, delay: 0.02 }}
            className="flex shrink-0 flex-col gap-2"
            aria-labelledby="providers-section-title"
          >
            <button
              type="button"
              className="flex w-full cursor-pointer items-center gap-2 rounded-md py-1 text-left transition-colors hover:bg-fill/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
              aria-expanded={providersOpen}
              aria-controls="providers-section-body"
              onClick={() => setProvidersOpen((v) => !v)}
            >
              <div className="min-w-0 flex-1">
                <h2
                  id="providers-section-title"
                  className="type-title text-[15px] text-ink"
                >
                  Providers
                </h2>
                <p className="mt-0.5 hidden text-[12px] font-medium text-mute sm:block">
                  Auto uses your Settings keys. Expand only to pin a vendor.
                </p>
              </div>
              <ChevronDown
                className={cn(
                  "size-4 shrink-0 text-mute transition-transform duration-200",
                  providersOpen && "rotate-180",
                )}
                aria-hidden
              />
            </button>
            {providersOpen ? (
              <div id="providers-section-body" className="flex flex-col gap-2">
                {!keysReady ? (
                  <p className="rounded-lg bg-fill px-3 py-2 text-[12px] font-medium leading-snug text-mute">
                    Paste a Groq (or other LLM) key in Settings — Auto selects
                    it. CodeCall does not host model spend.
                  </p>
                ) : null}
                <ProviderPicker
                  available={providerOpts}
                  selection={providerSel}
                  disabled={wsStatus !== "open"}
                  sttLocked={liveActive}
                  onChange={changeProviders}
                />
              </div>
            ) : null}
          </motion.section>
        ) : null}

        <motion.section
          className="panel relative flex min-h-0 flex-1 flex-col overflow-hidden"
          aria-labelledby="conversation-section-title"
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...springSoft, delay: 0.04 }}
        >
          <div className="flex h-12 shrink-0 flex-nowrap items-center gap-2 border-b border-rule px-3 sm:h-[3.25rem] sm:gap-3 sm:px-4">
            <ThinkingOrb
              state={orbState(callState, voiceStarting, wsStatus)}
              size={32}
              theme={orbTheme}
              speed={liveActive || voiceStarting ? 1.1 : 0.95}
              aria-label={status}
              className="shrink-0"
            />
            <div className="min-w-0 flex-1">
              <h2
                id="conversation-section-title"
                className="type-title truncate text-[14px] text-ink sm:text-[15px]"
              >
                Conversation
              </h2>
              <p
                className={cn(
                  "truncate text-[11px] font-medium text-mute transition-opacity sm:text-[12px]",
                  toast ? "opacity-100" : "opacity-90",
                )}
                aria-live="polite"
              >
                {toast ?? status}
                {micLive ? ", mic" : ""}
                {browserLite ? ", browser speech" : ""}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {!liveActive ? (
                <button
                  type="button"
                  disabled={(!canCall && !inCoyote(voiceCoyoteRef)) || busy}
                  onClick={() => void startVoice()}
                  className={cn(
                    "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-accent px-2.5 text-[12px] font-semibold tracking-[-0.01em] text-fog sm:px-3",
                    "cursor-pointer outline-none transition-[transform,background-color] duration-150 ease-out active:scale-[0.98]",
                    "hover:bg-accent-hover",
                    "disabled:pointer-events-none disabled:opacity-40",
                    "focus-visible:ring-2 focus-visible:ring-ink/25",
                  )}
                  aria-label="Start voice"
                >
                  <Play className="size-3.5 shrink-0" aria-hidden />
                  Start
                </button>
              ) : (
                <button
                  type="button"
                  onClick={pauseVoice}
                  className={cn(
                    "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-fill px-2.5 text-[12px] font-semibold tracking-[-0.01em] text-ink sm:px-3",
                    "cursor-pointer outline-none transition-[transform,background-color] duration-150 ease-out active:scale-[0.98]",
                    "hover:bg-accent-soft",
                    "focus-visible:ring-2 focus-visible:ring-ink/25",
                  )}
                  aria-label="Pause voice"
                >
                  <Pause className="size-3.5 shrink-0" aria-hidden />
                  Pause
                </button>
              )}
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1 overflow-hidden">
            <ChatSidebar
              chats={chats}
              activeId={activeChatId}
              collapsed={sidebarCollapsed}
              onToggleCollapsed={() => setSidebarCollapsed((v) => !v)}
              onNew={onNewChat}
              onSelect={(id) => {
                onSelectChat(id);
                if (window.matchMedia("(max-width: 767px)").matches) {
                  setSidebarCollapsed(true);
                }
              }}
              onDelete={onDeleteChat}
            />

            <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
              {empty ? (
                <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-4 py-8 sm:gap-6 sm:px-5 sm:py-10">
                  <div className="max-w-sm text-center">
                    <p className="text-[15px] font-semibold tracking-[-0.02em] text-ink">
                      Ask the repo
                    </p>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-mute">
                      {keysReady
                        ? "Start voice or type a question. Answers stay short and cite real files."
                        : "Open Settings, paste your provider keys, then ask. Short answers with real file cites."}
                    </p>
                  </div>
                  <div className="w-full max-w-xl">{composer}</div>
                </div>
              ) : (
                <>
                  <div
                    ref={chatScrollRef}
                    className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-2.5 sm:px-4 sm:py-3"
                  >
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
                                "rounded-md px-3.5 py-2.5",
                                isUser
                                  ? "bg-accent text-fog"
                                  : "bg-fill text-ink",
                              )}
                            >
                              <div className="mb-1 flex min-w-0 items-center gap-2">
                                <p
                                  className={cn(
                                    "shrink-0 text-[11px] font-semibold tracking-[-0.01em]",
                                    isUser ? "text-fog/70" : "text-mute",
                                  )}
                                >
                                  {roleLabel(line.role)}
                                  {line.pending ? "…" : ""}
                                </p>
                                {!isUser ? (
                                  <MetaPills meta={line.meta} />
                                ) : null}
                              </div>
                              <p className="m-0 text-[14px] font-medium leading-relaxed tracking-[-0.011em] break-words">
                                {line.text}
                              </p>
                              {line.meta?.cites?.length ? (
                                <p
                                  className={cn(
                                    "mt-1.5 truncate text-[10px] font-medium",
                                    isUser ? "text-fog/60" : "text-mute",
                                  )}
                                >
                                  {line.meta.cites.slice(0, 2).join(", ")}
                                </p>
                              ) : null}
                            </div>
                          </motion.article>
                        );
                      })}
                    </AnimatePresence>
                    {partial ? (
                      <article className="mb-3 ml-auto max-w-[min(40rem,94%)] opacity-70">
                        <div className="rounded-md bg-accent/80 px-3.5 py-2.5 text-fog">
                          <p className="mb-1 text-[11px] font-semibold text-fog/70">
                            You
                          </p>
                          <p className="m-0 text-[14px] font-medium leading-relaxed break-words">
                            {partial}
                          </p>
                        </div>
                      </article>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 justify-center border-t border-rule px-3.5 py-3 sm:px-4">
                    {composer}
                  </div>
                </>
              )}
            </div>
          </div>
        </motion.section>
      </div>
    </main>
  );
}
