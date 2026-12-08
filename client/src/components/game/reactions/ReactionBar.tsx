import { useRef, useState } from 'react';
import { REACTION_EMOJIS, REACTION_COOLDOWN_MS, type ReactionEmoji } from '@shared/types/reactions';
import { cn } from '@/lib/utils';

interface ReactionBarProps {
  onReact: (emoji: ReactionEmoji) => void;
}

/** Row of emoji a player taps to send a reaction to the big screen. */
export default function ReactionBar({ onReact }: ReactionBarProps) {
  const lastSentRef = useRef(0);
  // Emoji last tapped and a counter, so tapping the same one again restarts its animation
  const [tapped, setTapped] = useState<{ emoji: ReactionEmoji; n: number } | null>(null);

  const handleTap = (emoji: ReactionEmoji) => {
    const now = Date.now();
    if (now - lastSentRef.current < REACTION_COOLDOWN_MS) return;
    lastSentRef.current = now;
    setTapped((prev) => ({ emoji, n: (prev?.n ?? 0) + 1 }));
    onReact(emoji);
  };

  return (
    <div
      className="fixed bottom-0 inset-x-0 z-40 flex justify-center px-3 pointer-events-none"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <div
        className="pointer-events-auto flex items-center gap-1 rounded-full bg-black/40 backdrop-blur-sm border border-white/10 px-2 py-1"
        role="group"
        aria-label="Send a reaction"
      >
        {REACTION_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => handleTap(emoji)}
            aria-label={`React with ${emoji}`}
            className="w-11 h-11 flex items-center justify-center rounded-full text-2xl leading-none select-none touch-manipulation active:bg-white/10"
          >
            <span
              key={tapped?.emoji === emoji ? tapped.n : 0}
              className={cn('inline-block', tapped?.emoji === emoji && 'animate-reaction-tap')}
            >
              {emoji}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
