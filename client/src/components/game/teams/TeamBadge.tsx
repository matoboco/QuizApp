import { TEAMS } from '@shared/types/teams';
import { cn } from '@/lib/utils';

/** Small circle in the team's colour. */
export function TeamDot({ team, className }: { team: number; className?: string }) {
  const info = TEAMS[team];
  if (!info) return null;
  return (
    <span
      className={cn('inline-block flex-shrink-0 w-3 h-3 rounded-full ring-2 ring-white/70', className)}
      style={{ backgroundColor: info.color }}
      title={`Team ${info.name}`}
    />
  );
}
