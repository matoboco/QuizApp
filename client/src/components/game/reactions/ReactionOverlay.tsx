import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Reaction } from '@shared/types/reactions';
import type { AppSocket } from '@/socket/socket';

/** More than this at once is noise; extra reactions are dropped */
const MAX_ON_SCREEN = 40;

interface FloatingReaction extends Reaction {
  id: number;
  /** Horizontal start position, % of the screen width */
  left: number;
  /** Sideways drift over the flight, px */
  drift: number;
  /** Seconds */
  duration: number;
}

/**
 * Emoji reactions from players floating up over the big screen (host and
 * remote displays). Purely decorative: it never takes clicks.
 */
export default function ReactionOverlay({ socket }: { socket: AppSocket | null }) {
  const [items, setItems] = useState<FloatingReaction[]>([]);
  const nextIdRef = useRef(0);

  useEffect(() => {
    if (!socket) return;
    const onReaction = (reaction: Reaction) => {
      setItems((prev) => {
        if (prev.length >= MAX_ON_SCREEN) return prev;
        return [
          ...prev,
          {
            ...reaction,
            id: nextIdRef.current++,
            left: 4 + Math.random() * 88,
            drift: Math.round((Math.random() - 0.5) * 160),
            duration: 2.6 + Math.random() * 1.2,
          },
        ];
      });
    };
    socket.on('game:reaction', onReaction);
    return () => {
      socket.off('game:reaction', onReaction);
    };
  }, [socket]);

  const remove = (id: number) => setItems((prev) => prev.filter((item) => item.id !== id));

  if (items.length === 0) return null;

  return (
    <div className="fixed inset-0 z-[60] overflow-hidden pointer-events-none" aria-hidden="true">
      {items.map((item) => (
        <div
          key={item.id}
          className="absolute bottom-6 flex flex-col items-center animate-reaction-float will-change-transform"
          style={{
            left: `${item.left}%`,
            animationDuration: `${item.duration}s`,
            '--reaction-drift': `${item.drift}px`,
          } as CSSProperties}
          onAnimationEnd={() => remove(item.id)}
        >
          <span className="text-5xl md:text-6xl leading-none drop-shadow-lg">{item.emoji}</span>
          <span className="mt-1 max-w-[10rem] truncate rounded-full bg-black/50 px-2 py-0.5 text-xs md:text-sm font-semibold text-white/90">
            {item.nickname}
          </span>
        </div>
      ))}
    </div>
  );
}
