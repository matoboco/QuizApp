import { TEAMS, type TeamStanding } from '@shared/types/teams';
import { cn } from '@/lib/utils';

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** The player's team and how it is doing. */
export default function TeamStandingCard({ standing, className }: { standing: TeamStanding; className?: string }) {
  const team = TEAMS[standing.team];
  if (!team) return null;
  return (
    <div
      className={cn('rounded-xl border-2 bg-black/25 px-6 py-3 text-center', className)}
      style={{ borderColor: team.color }}
      data-testid="team-standing"
    >
      <p className="flex items-center justify-center gap-2 font-display font-bold text-white text-lg">
        <span className="w-3.5 h-3.5 rounded-full ring-2 ring-white/70" style={{ backgroundColor: team.color }} />
        Team {team.name}
      </p>
      <p className="text-primary-200 text-sm mt-0.5">
        {ordinal(standing.rank)} place &middot; {standing.score.toLocaleString()} avg.
      </p>
    </div>
  );
}
