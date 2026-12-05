import type { TranscriptLine } from "./session";

export type StoredChat = {
  id: string;
  title: string;
  repoId?: string;
  repoUrl?: string;
  createdAt: number;
  updatedAt: number;
  transcript: TranscriptLine[];
};

const CHATS_KEY = "codecall-chats-v1";
const ACTIVE_KEY = "codecall-active-chat-v1";

function readAll(): StoredChat[] {
  try {
    const raw = localStorage.getItem(CHATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (c): c is StoredChat =>
        Boolean(c) &&
        typeof c === "object" &&
        typeof (c as StoredChat).id === "string",
    );
  } catch {
    return [];
  }
}

function writeAll(chats: StoredChat[]) {
  try {
    localStorage.setItem(CHATS_KEY, JSON.stringify(chats.slice(0, 40)));
  } catch {
    /* ignore quota */
  }
}

export function listChats(): StoredChat[] {
  return readAll().sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getActiveChatId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setActiveChatId(id: string) {
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    /* ignore */
  }
}

export function getChat(id: string): StoredChat | null {
  return readAll().find((c) => c.id === id) ?? null;
}

export function createChat(partial?: {
  repoId?: string;
  repoUrl?: string;
  title?: string;
}): StoredChat {
  const chat: StoredChat = {
    id: crypto.randomUUID(),
    title: partial?.title?.trim() || "New chat",
    repoId: partial?.repoId,
    repoUrl: partial?.repoUrl,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    transcript: [],
  };
  const next = [chat, ...readAll()];
  writeAll(next);
  setActiveChatId(chat.id);
  return chat;
}

export function upsertChat(chat: StoredChat): void {
  const all = readAll().filter((c) => c.id !== chat.id);
  writeAll([{ ...chat, updatedAt: Date.now() }, ...all]);
}

export function deleteChat(id: string): StoredChat | null {
  const remaining = readAll().filter((c) => c.id !== id);
  writeAll(remaining);
  const active = getActiveChatId();
  if (active === id) {
    const next = remaining[0] ?? null;
    if (next) setActiveChatId(next.id);
    else {
      try {
        localStorage.removeItem(ACTIVE_KEY);
      } catch {
        /* ignore */
      }
    }
    return next;
  }
  return getChat(active ?? "") ?? remaining[0] ?? null;
}

export function titleFromTranscript(
  lines: TranscriptLine[],
  fallback = "New chat",
): string {
  const firstUser = lines.find((l) => l.role === "user" && l.text.trim());
  if (!firstUser) return fallback;
  const t = firstUser.text.trim().replace(/\s+/g, " ");
  return t.length > 42 ? `${t.slice(0, 42)}…` : t;
}
