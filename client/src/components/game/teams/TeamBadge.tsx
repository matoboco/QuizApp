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

/** The team's colour and name in a pill. */
export function TeamBadge({ team, className }: { team: number; className?: string }) {
  const info = TEAMS[team];
  if (!info) return null;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full bg-black/30 px-3 py-1 font-display font-bold text-white',
        className
      )}
    >
      <TeamDot team={team} />
      Team {info.name}
    </span>
  );
}

export function teamName(team: number): string {
  return TEAMS[team]?.name ?? '';
}
