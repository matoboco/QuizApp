import { useMemo, type CSSProperties } from 'react';

const FLAKE_COUNT = 36;

/** Decorative, non-interactive snowfall rendered above the page background. */
export default function Snowfall() {
  const flakes = useMemo(
    () =>
      Array.from({ length: FLAKE_COUNT }, (_, i) => {
        const size = 3 + Math.random() * 6;
        const duration = 9 + Math.random() * 12;
        return {
          id: i,
          style: {
            left: `${Math.random() * 100}%`,
            width: size,
            height: size,
            opacity: 0.35 + Math.random() * 0.45,
            animationDuration: `${duration}s`,
            animationDelay: `${-Math.random() * duration}s`,
            '--snow-drift': `${Math.round(Math.random() * 80 - 40)}px`,
          } as CSSProperties,
        };
      }),
    []
  );

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
      {flakes.map((flake) => (
        <span key={flake.id} className="snowflake animate-snowfall" style={flake.style} />
      ))}
    </div>
  );
}
