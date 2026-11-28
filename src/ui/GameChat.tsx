/**
 * GameChat – minimal local-only in-game chat.
 * Messages live in component state (browser-session only); no server needed.
 * Renders as a compact collapsible panel below the Leaderboard.
 */
import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { useRoomStore } from '../store/roomStore';

interface ChatMessage {
  id: number;
  author: string;
  color: string;
  text: string;
  ts: number;
}

let _msgSeq = 0;

export function GameChat() {
  const gameState = useGameStore((s) => s.gameState);
  const slotId = useRoomStore((s) => s.slotId);

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [unread, setUnread] = useState(0);

  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Scroll to bottom whenever messages grow and panel is open
  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open]);

  // Focus input when panel opens
  useEffect(() => {
    if (open) {
      setUnread(0);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  if (!gameState) return null;

  // Resolve the local player's name + color
  const me = gameState.players.find((p) => p.id === slotId) ?? gameState.players[0];
  const myName = me?.name ?? 'You';
  const myColor = me?.color ?? '#6B7280';

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    const msg: ChatMessage = {
      id: ++_msgSeq,
      author: myName,
      color: myColor,
      text,
      ts: Date.now(),
    };
    setMessages((prev) => [...prev, msg]);
    setDraft('');
    if (!open) setUnread((u) => u + 1);
  };

  const handleKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') send();
    if (e.key === 'Escape') setOpen(false);
  };

  const fmt = (ts: number) => {
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  return (
    <div className="mt-2">
      {/* Toggle Button */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full items-center justify-between gap-2 rounded-2xl border border-stone-200/90 bg-white px-4 py-2.5 text-xs font-semibold text-stone-700 shadow-xs hover:bg-stone-50 transition-colors"
          title="Open chat"
        >
          <span className="flex items-center gap-1.5">
            <MessageCircle className="h-3.5 w-3.5 text-stone-400" />
            <span>Chat</span>
          </span>
          {unread > 0 && (
            <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-black text-white">
              {unread}
            </span>
          )}
        </button>
      )}

      {/* Open Panel */}
      {open && (
        <div className="flex flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-2.5">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-600">
              <MessageCircle className="h-3.5 w-3.5 text-stone-400" />
              Chat
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-0.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              title="Close chat"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Message List */}
          <div
            ref={listRef}
            className="flex max-h-40 flex-col gap-1.5 overflow-y-auto p-3 kmit-scroll"
          >
            {messages.length === 0 ? (
              <p className="text-center text-[11px] text-stone-400 py-3">No messages yet. Say hi! 👋</p>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} className="flex gap-1.5">
                  {/* Color dot */}
                  <span
                    className="mt-0.5 h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: msg.color }}
                  />
                  <div className="min-w-0">
                    <span className="text-[11px] font-bold" style={{ color: msg.color }}>
                      {msg.author}
                    </span>
                    <span className="ml-1 text-[10px] text-stone-400 tabular-nums">{fmt(msg.ts)}</span>
                    <p className="break-words text-[11px] text-stone-800 leading-snug mt-0.5">
                      {msg.text}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Input Row */}
          <div className="flex items-center gap-1.5 border-t border-stone-100 px-3 py-2">
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKey}
              maxLength={120}
              placeholder="Message…"
              className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-[11px] text-stone-900 outline-none focus:border-stone-400 placeholder:text-stone-400"
            />
            <button
              type="button"
              onClick={send}
              disabled={!draft.trim()}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-stone-900 text-white hover:bg-stone-700 disabled:opacity-30 transition-opacity"
              title="Send"
            >
              <Send className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
