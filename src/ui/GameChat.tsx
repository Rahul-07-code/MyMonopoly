/**
 * GameChat – multiplayer-synced in-game chat (with solo offline fallback).
 * Renders below Leaderboard on desktop and inside a non-blocking mobile drawer.
 */
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, MessageCircle, Send, X } from 'lucide-react';
import type { ChatMessagePayload } from '../network/types';
import { useGameStore } from '../store/gameStore';
import { useRoomStore } from '../store/roomStore';
import { useUiStore } from '../store/uiStore';

const QUICK_REACTIONS = ['🎉', '🔥', '😂', '😱', '💸', '🏆'] as const;
let _localSeq = 0;

interface GameChatProps {
  defaultOpen?: boolean;
  alwaysOpen?: boolean;
  onCloseExternal?: () => void;
}

export function GameChat({
  defaultOpen = false,
  alwaysOpen = false,
  onCloseExternal,
}: GameChatProps) {
  const gameState = useGameStore((s) => s.gameState);
  const reducedMotion = useUiStore((s) => s.settings.reducedMotion);
  const room = useRoomStore((s) => s.room);
  const slotId = useRoomStore((s) => s.slotId);
  const remoteMessages = useRoomStore((s) => s.chatMessages);
  const chatNotice = useRoomStore((s) => s.chatNotice);
  const typingPlayers = useRoomStore((s) => s.typingPlayers);
  const sendChatMessage = useRoomStore((s) => s.sendChatMessage);
  const sendChatTyping = useRoomStore((s) => s.sendChatTyping);
  const sendReaction = useRoomStore((s) => s.sendReaction);

  const [open, setOpen] = useState(defaultOpen || alwaysOpen);
  const isChatOpen = alwaysOpen || open;
  const [localMessages, setLocalMessages] = useState<ChatMessagePayload[]>([]);
  const [draft, setDraft] = useState('');
  const [unread, setUnread] = useState(0);
  const [showNewPill, setShowNewPill] = useState(false);

  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isAtBottomRef = useRef(true);
  const prevCountRef = useRef(0);
  const typingTimerRef = useRef<number | null>(null);

  const isOnline = Boolean(room);
  const messages = isOnline ? remoteMessages : localMessages;

  const scrollToBottom = () => {
    if (!listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
    isAtBottomRef.current = true;
    setShowNewPill(false);
  };

  useEffect(() => {
    const count = messages.length;
    if (count > prevCountRef.current) {
      if (!isChatOpen) {
        setUnread((u) => u + (count - prevCountRef.current));
      } else if (isAtBottomRef.current) {
        window.requestAnimationFrame(scrollToBottom);
      } else {
        setShowNewPill(true);
      }
    }
    prevCountRef.current = count;
  }, [messages.length, isChatOpen]);

  useEffect(() => {
    if (isChatOpen) {
      setUnread(0);
      setShowNewPill(false);
      window.requestAnimationFrame(scrollToBottom);
    }
  }, [isChatOpen]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

  if (!gameState) return null;

  const me =
    (isOnline && slotId ? gameState.players.find((p) => p.id === slotId) : undefined) ??
    gameState.players[0];
  const mySlotId = slotId ?? me?.id ?? 'p1';
  const myMember = isOnline ? room?.members.find((m) => m.slotId === mySlotId) : undefined;
  const myName = myMember?.name ?? me?.name ?? 'You';
  const myColor = myMember?.color ?? me?.color ?? '#6B7280';

  const handleListScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 28;
    isAtBottomRef.current = nearBottom;
    if (nearBottom) setShowNewPill(false);
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (!isOnline) return;
    sendChatTyping(val.trim().length > 0);
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      typingTimerRef.current = null;
      sendChatTyping(false);
    }, 1800);
  };

  const send = () => {
    // eslint-disable-next-line no-control-regex
    const text = draft.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 200);
    if (!text) return;
    if (isOnline) {
      sendChatMessage(text);
      sendChatTyping(false);
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
    } else {
      const msg: ChatMessagePayload = {
        id: `local_${++_localSeq}`,
        playerId: mySlotId,
        name: myName,
        color: myColor,
        text,
        ts: Date.now(),
        kind: 'user',
      };
      setLocalMessages((prev) => [...prev.slice(-99), msg]);
    }
    setDraft('');
    isAtBottomRef.current = true;
    window.requestAnimationFrame(scrollToBottom);
  };

  const handleKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    } else if (e.key === 'Escape') {
      if (onCloseExternal) onCloseExternal();
      else setOpen(false);
    }
  };

  const fmt = (ts: number) => {
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const typingNames = Object.values(typingPlayers);

  return (
    <div
      className={alwaysOpen ? 'flex min-h-0 flex-1 flex-col' : 'mt-2'}
      data-testid="game-chat"
    >
      {!isChatOpen && (
        <button
          type="button"
          data-testid="chat-toggle-btn"
          aria-label="Open chat"
          onClick={() => {
            setOpen(true);
            setUnread(0);
          }}
          className="flex w-full items-center justify-between gap-2 rounded-2xl border border-stone-200/90 bg-white px-4 py-2.5 text-xs font-semibold text-stone-700 shadow-xs hover:bg-stone-50 transition-colors"
        >
          <span className="flex items-center gap-1.5">
            <MessageCircle className="h-3.5 w-3.5 text-stone-500" />
            <span>Chat</span>
          </span>
          {unread > 0 && (
            <span
              data-testid="chat-unread-badge"
              className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-black text-white"
            >
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </button>
      )}

      {isChatOpen && (
        <div
          className={`hud-panel relative flex flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs ${
            alwaysOpen ? 'min-h-0 flex-1' : ''
          }`}
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-stone-100 px-3.5 py-2.5">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-700">
              <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
              <span>Table Chat</span>
            </span>
            {!alwaysOpen && (
              <button
                type="button"
                onClick={() => {
                  if (onCloseExternal) onCloseExternal();
                  else setOpen(false);
                }}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                aria-label="Close chat"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Message List */}
          <div
            ref={listRef}
            onScroll={handleListScroll}
            aria-live="polite"
            data-testid="chat-message-list"
            className={`relative flex flex-col gap-1.5 overflow-y-auto p-3 kmit-scroll ${
              alwaysOpen ? 'min-h-0 flex-1' : 'max-h-48 min-h-[112px]'
            }`}
          >
            {messages.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-stone-400">
                No messages yet. Say hello to the table!
              </p>
            ) : (
              messages.map((msg) => {
                if (msg.kind === 'system') {
                  return (
                    <div
                      key={msg.id}
                      title={new Date(msg.ts).toLocaleTimeString()}
                      className="py-0.5 text-center text-[10px] italic text-stone-500"
                    >
                      {msg.text}
                    </div>
                  );
                }
                const isMine = msg.playerId === mySlotId;
                const pColor =
                  msg.color ??
                  gameState.players.find((p) => p.id === msg.playerId)?.color ??
                  '#334155';
                return (
                  <div
                    key={msg.id}
                    data-testid="chat-msg-item"
                    title={new Date(msg.ts).toLocaleTimeString()}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-xl px-2.5 py-1.5 ${
                        isMine ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-900'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className="text-[10px] font-extrabold"
                          style={{ color: isMine ? '#A7F3D0' : pColor }}
                        >
                          {msg.name}
                        </span>
                        <span
                          className={`text-[9px] tabular-nums ${
                            isMine ? 'text-stone-400' : 'text-stone-500'
                          }`}
                        >
                          {fmt(msg.ts)}
                        </span>
                      </div>
                      <p className="mt-0.5 break-words text-[11px] leading-snug">{msg.text}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {showNewPill && (
            <button
              type="button"
              onClick={scrollToBottom}
              className="mx-auto mb-1.5 inline-flex items-center gap-1 rounded-full bg-stone-900 px-2.5 py-1 text-[10px] font-bold text-white shadow-sm hover:bg-stone-800"
            >
              <ArrowDown className="h-2.5 w-2.5" />
              <span>New messages</span>
            </button>
          )}

          {typingNames.length > 0 && (
            <div className="px-3 pb-1 text-[10px] italic text-stone-500">
              {typingNames.slice(0, 2).join(', ')} {typingNames.length > 1 ? 'are' : 'is'} typing…
            </div>
          )}

          {chatNotice && (
            <div
              data-testid="chat-rate-notice"
              className="mx-3 mb-1 rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800 border border-amber-200"
            >
              {chatNotice}
            </div>
          )}

          {/* Optional Quick-Reaction Emoji Bar (Section 5) */}
          {isOnline && !reducedMotion && (
            <div className="flex items-center justify-between border-t border-stone-100 px-2.5 py-1">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => sendReaction(emoji)}
                  aria-label={`Send ${emoji} reaction`}
                  className="rounded-md px-1.5 py-0.5 text-xs hover:bg-stone-100 transition-transform active:scale-125"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {/* Input Row */}
          <div className="flex items-center gap-1.5 border-t border-stone-100 px-3 py-2">
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              onKeyDown={handleKey}
              maxLength={200}
              aria-label="Chat message input"
              data-testid="chat-input"
              placeholder="Message table… (max 200)"
              className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs text-stone-900 outline-none focus:border-stone-400 placeholder:text-stone-400"
            />
            <button
              type="button"
              onClick={send}
              disabled={!draft.trim()}
              data-testid="chat-send-btn"
              aria-label="Send chat message"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-stone-900 text-white hover:bg-stone-700 disabled:opacity-30 transition-opacity"
            >
              <Send className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
