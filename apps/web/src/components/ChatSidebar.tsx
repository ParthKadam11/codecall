import {
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Trash2,
} from "lucide-react";
import type { StoredChat } from "../lib/chatStore";
import { cn } from "../lib/cn";

type Props = {
  chats: StoredChat[];
  activeId: string | null;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onNew: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
};

function formatWhen(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

const iconBtn =
  "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-mute transition-colors hover:bg-fill hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25";

/** Chat list nested inside the conversation window. */
export function ChatSidebar({
  chats,
  activeId,
  collapsed,
  onToggleCollapsed,
  onNew,
  onSelect,
  onDelete,
}: Props) {
  if (collapsed) {
    return (
      <aside className="flex w-12 shrink-0 flex-col items-center gap-2 border-r border-rule/40 bg-fog/40 py-3">
        <button
          type="button"
          onClick={onToggleCollapsed}
          className={iconBtn}
          aria-label="Expand chats"
          title="Show chats"
        >
          <PanelLeftOpen className="size-3.5 shrink-0" aria-hidden />
        </button>
        <button
          type="button"
          onClick={onNew}
          className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-accent text-fog transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
          aria-label="New chat"
          title="New chat"
        >
          <MessageSquarePlus className="size-3.5 shrink-0" aria-hidden />
        </button>
      </aside>
    );
  }

  return (
    <aside className="flex w-[15rem] shrink-0 flex-col border-r border-rule/40 bg-fog/35">
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-rule/40 px-2">
        <p className="min-w-0 flex-1 truncate px-1.5 text-[12px] font-semibold tracking-[-0.01em] text-ink">
          Chats
        </p>
        <button
          type="button"
          onClick={onNew}
          className={iconBtn}
          aria-label="New chat"
          title="New chat"
        >
          <MessageSquarePlus className="size-3.5 shrink-0" aria-hidden />
        </button>
        <button
          type="button"
          onClick={onToggleCollapsed}
          className={iconBtn}
          aria-label="Collapse chats"
          title="Hide chats"
        >
          <PanelLeftClose className="size-3.5 shrink-0" aria-hidden />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
        {chats.length === 0 ? (
          <p className="px-2.5 py-4 text-[12px] font-medium leading-relaxed text-mute">
            No chats yet. Link a repo and ask.
          </p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {chats.map((chat) => {
              const active = chat.id === activeId;
              return (
                <li key={chat.id} className="group/chat relative">
                  <button
                    type="button"
                    onClick={() => onSelect(chat.id)}
                    className={cn(
                      "flex w-full min-w-0 flex-col gap-0.5 rounded-xl px-2.5 py-2 pr-9 text-left transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25",
                      active
                        ? "bg-fill text-ink"
                        : "text-ink hover:bg-fill/70",
                    )}
                  >
                    <span className="block w-full truncate text-[12px] font-semibold tracking-[-0.01em]">
                      {chat.title}
                    </span>
                    <span className="block w-full truncate text-[10px] font-medium text-mute">
                      {chat.repoId ? chat.repoId : "No repo"}
                      <span className="text-mute/70"> · </span>
                      {formatWhen(chat.updatedAt)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(chat.id);
                    }}
                    className={cn(
                      "absolute top-1/2 right-1.5 inline-flex size-7 -translate-y-1/2 shrink-0 cursor-pointer items-center justify-center rounded-full text-mute",
                      "opacity-0 transition-opacity group-hover/chat:opacity-100 hover:bg-danger-soft hover:text-danger",
                      "focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25",
                      active && "opacity-100",
                    )}
                    aria-label={`Delete ${chat.title}`}
                  >
                    <Trash2 className="size-3 shrink-0" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
