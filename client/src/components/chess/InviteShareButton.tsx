import { useEffect, useId, useRef, useState } from 'react';
import { Check, Copy, Mail, MessageCircle, Send, Share2 } from 'lucide-react';

interface InviteShareButtonProps {
  inviteUrl: string;
  timeControlLabel: string;
  copied?: boolean;
  onCopy: () => Promise<void> | void;
  onErrorChange?: (message: string | null) => void;
}

export function InviteShareButton({
  inviteUrl,
  timeControlLabel,
  copied = false,
  onCopy,
  onErrorChange,
}: InviteShareButtonProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  const canUseWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const shareText = `Play ${timeControlLabel} chess with me on RookZen`;

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const raf = window.requestAnimationFrame(() => {
      const firstItem = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
      firstItem?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [menuOpen]);

  const handleShareClick = async () => {
    onErrorChange?.(null);

    if (canUseWebShare) {
      try {
        await navigator.share({
          title: 'RookZen',
          text: shareText,
          url: inviteUrl,
        });
      } catch (err) {
        const errName =
          err instanceof DOMException
            ? err.name
            : typeof err === 'object' && err !== null && 'name' in err
              ? String((err as { name: unknown }).name)
              : '';
        if (errName === 'AbortError') {
          return;
        }
        onErrorChange?.('Unable to open the share sheet. Please use Copy link instead.');
      }
      return;
    }

    setMenuOpen((prev) => !prev);
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) return;

    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(currentIndex + 1) % items.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const encodedText = encodeURIComponent(shareText);
  const encodedUrl = encodeURIComponent(inviteUrl);
  const encodedCombined = encodeURIComponent(`${shareText} ${inviteUrl}`);
  const encodedSubject = encodeURIComponent('Play chess with me on RookZen');
  const encodedEmailBody = encodeURIComponent(`${shareText}\n\n${inviteUrl}`);

  const shareLinks = [
    {
      label: 'WhatsApp',
      href: `https://wa.me/?text=${encodedCombined}`,
      icon: <MessageCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />,
      external: true,
    },
    {
      label: 'Telegram',
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
      icon: <Send className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />,
      external: true,
    },
    {
      label: 'X',
      href: `https://x.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
      icon: (
        <svg
          className="w-3.5 h-3.5 shrink-0"
          viewBox="0 0 16 16"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12.6 1.5h2.2l-4.8 5.5 5.6 7.5h-4.4L7.8 10l-3.9 4.5H1.7l5.1-5.9L1.4 1.5H5.9l3.1 4.1 3.6-4.1Zm-.8 11.7h1.2L5.3 2.7H4L11.8 13.2Z" />
        </svg>
      ),
      external: true,
    },
    {
      label: 'Email',
      href: `mailto:?subject=${encodedSubject}&body=${encodedEmailBody}`,
      icon: <Mail className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />,
      external: false,
    },
  ];

  return (
    <div ref={containerRef} className="relative flex-1 sm:flex-initial">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => void handleShareClick()}
        aria-label="Share invite link"
        aria-haspopup={canUseWebShare ? undefined : 'menu'}
        aria-expanded={canUseWebShare ? undefined : menuOpen}
        aria-controls={!canUseWebShare && menuOpen ? menuId : undefined}
        className="rz-btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-[8px] px-3.5 py-2 text-xs font-medium shrink-0"
      >
        <Share2 className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
        Share
      </button>

      {!canUseWebShare && menuOpen && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="Share invite options"
          onKeyDown={handleMenuKeyDown}
          className="absolute right-0 bottom-full mb-2 z-30 w-48 rounded-[10px] border border-line-strong bg-card p-1.5 shadow-[0_14px_36px_-10px_rgba(0,0,0,0.65)] space-y-0.5"
        >
          {shareLinks.map((item) => (
            <a
              key={item.label}
              role="menuitem"
              href={item.href}
              target={item.external ? '_blank' : undefined}
              rel={item.external ? 'noopener noreferrer' : undefined}
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-xs font-medium text-ink-2 hover:bg-raised hover:text-ink focus:bg-raised focus:text-ink focus:outline-none transition-colors"
            >
              {item.icon}
              <span>{item.label}</span>
            </a>
          ))}

          <div className="my-1 border-t border-line" role="separator" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onErrorChange?.(null);
              void onCopy();
              setMenuOpen(false);
              buttonRef.current?.focus();
            }}
            className="w-full flex items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-xs font-medium text-ink-2 hover:bg-raised hover:text-ink focus:bg-raised focus:text-ink focus:outline-none transition-colors text-left"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 shrink-0 text-accent" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            )}
            <span>{copied ? 'Copied' : 'Copy link'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
