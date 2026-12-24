import { useEffect, useRef, useState } from 'react';
import { Flag, Send, Snowflake, Volume2, VolumeX } from 'lucide-react';
import type { ChatMessageDTO } from '@rookzen/shared';
import { usePrefsStore } from '../../stores/usePrefsStore';
import { WinterCanvas } from './WinterCanvas';

interface GameChatProps {
  messages: ChatMessageDTO[];
  myUserId: string | null;
  opponentHandle?: string | null;
  opponentDisabled?: boolean;
  onSend: (text: string) => void;
  onReport: (msg: ChatMessageDTO) => void;
}

export function GameChat({
  messages,
  myUserId,
  opponentHandle,
  opponentDisabled = false,
  onSend,
  onReport,
}: GameChatProps) {
  const { winterMode, toggleWinterMode, theme, mutedHandles, toggleMuteHandle } = usePrefsStore();
  const [draft, setDraft] = useState('');
  const [composerHeight, setComposerHeight] = useState(52);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLFormElement | null>(null);

  const isOpponentMuted = opponentHandle
    ? mutedHandles.includes(opponentHandle.toLowerCase())
    : false;

  const visibleMessages = messages.filter(
    (m) => m.senderId === myUserId || !mutedHandles.includes(m.senderHandle.toLowerCase()),
  );

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [visibleMessages.length]);

  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setComposerHeight(el.getBoundingClientRect().height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft('');
  };

  return (
    <div className="relative flex flex-col h-full min-h-[220px] overflow-hidden">
      {/* Chat header */}
      <div className="relative z-20 flex items-center justify-between border-b border-line px-3 py-2 bg-card/90 backdrop-blur-[2px]">
        <span className="text-xs font-medium text-ink-2">Chat</span>
        <div className="flex items-center gap-1">
          {opponentHandle && !opponentDisabled && (
            <button
              type="button"
              onClick={() => toggleMuteHandle(opponentHandle)}
              title={isOpponentMuted ? 'Unmute opponent' : 'Mute opponent'}
              aria-label={isOpponentMuted ? 'Unmute opponent chat' : 'Mute opponent chat'}
              aria-pressed={isOpponentMuted}
              className={[
                'inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[11px] transition-colors',
                isOpponentMuted
                  ? 'bg-danger-soft text-danger'
                  : 'text-ink-3 hover:bg-raised hover:text-ink',
              ].join(' ')}
            >
              {isOpponentMuted ? (
                <VolumeX className="w-3.5 h-3.5" strokeWidth={1.5} />
              ) : (
                <Volume2 className="w-3.5 h-3.5" strokeWidth={1.5} />
              )}
              {isOpponentMuted ? 'Muted' : 'Mute'}
            </button>
          )}
          <button
            type="button"
            onClick={toggleWinterMode}
            title={winterMode ? 'Turn off Winter Mode' : 'Turn on Winter Mode'}
            aria-label={winterMode ? 'Disable Winter Mode snowfall' : 'Enable Winter Mode snowfall'}
            aria-pressed={winterMode}
            className={[
              'inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[11px] transition-colors border',
              winterMode
                ? 'bg-accent-soft border-accent/40 text-ink font-medium'
                : 'border-transparent text-ink-3 hover:bg-raised hover:text-ink',
            ].join(' ')}
          >
            <Snowflake className="w-3.5 h-3.5" strokeWidth={1.5} />
            Winter
          </button>
        </div>
      </div>

      {/* Winter Mode canvases sit cleanly behind messages and above composer */}
      {winterMode && <WinterCanvas composerOffsetPx={composerHeight} theme={theme} />}

      {/* Messages area */}
      <div
        ref={scrollRef}
        className={`relative z-10 flex-1 overflow-y-auto px-3 py-2.5 space-y-2 rz-scroll pointer-events-auto ${
          winterMode ? 'pb-14' : ''
        }`}
        role="log"
        aria-live="polite"
        aria-label="Game chat messages"
      >
        {visibleMessages.length === 0 ? (
          <p className="py-6 text-center text-xs text-ink-3">
            {isOpponentMuted
              ? 'Opponent messages are muted.'
              : winterMode
                ? 'Roll the snowball or brush the snow bank below.'
                : 'Say hello or good game.'}
          </p>
        ) : (
          visibleMessages.map((m) => {
            const mine = m.senderId === myUserId;
            return (
              <div
                key={m.id}
                className="group flex items-start justify-between gap-2 text-xs leading-relaxed"
              >
                <p className="min-w-0 break-words text-ink-2">
                  <span className={`font-medium mr-1.5 ${mine ? 'text-accent' : 'text-ink'}`}>
                    {m.senderHandle}
                  </span>
                  <span>{m.text}</span>
                </p>
                {!mine && (
                  <button
                    type="button"
                    onClick={() => onReport(m)}
                    title="Report message"
                    aria-label={`Report message from ${m.senderHandle}`}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 shrink-0 rounded-[4px] p-0.5 text-ink-3 hover:text-danger transition-opacity"
                  >
                    <Flag className="w-3 h-3" strokeWidth={1.5} />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Composer — always on top (z-20) so Winter Mode never blocks typing or Send */}
      <form
        ref={composerRef}
        onSubmit={handleSubmit}
        className="relative z-20 flex items-center gap-1.5 border-t border-line bg-card px-2.5 py-2"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={300}
          disabled={opponentDisabled}
          placeholder={opponentDisabled ? 'Chat disabled vs bot' : 'Message'}
          aria-label="Send a chat message"
          className="min-w-0 flex-1 rounded-[8px] border border-line bg-deep px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-3 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={opponentDisabled || !draft.trim()}
          aria-label="Send message"
          className="rz-btn-primary flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px]"
        >
          <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      </form>
    </div>
  );
}
