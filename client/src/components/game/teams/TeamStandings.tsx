import type { TeamStanding } from '@shared/types/teams';
import { TEAMS } from '@shared/types/teams';
import { cn, formatScore } from '@/lib/utils';

function memberLabel(count: number): string {
  return `${count} player${count !== 1 ? 's' : ''}`;
}

/** Team standings as rows, for the leaderboard between questions. */
export function TeamStandingsList({ teams }: { teams: TeamStanding[] }) {
  return (
    <div className="space-y-3">
      {teams.map((standing, i) => {
        const team = TEAMS[standing.team];
        const leading = standing.rank === 1;
        return (
          <div
            key={standing.team}
            data-team-standing={standing.team}
            className={cn(
              'flex items-center gap-4 rounded-xl px-5 py-4 animate-slide-in border-2',
              leading ? 'bg-white/20' : 'bg-white/10'
            )}
            style={{ borderColor: team.color, animationDelay: `${0.3 + i * 0.15}s`, animationFillMode: 'both' }}
          >
            <span className="flex-shrink-0 w-8 text-center font-display font-black text-xl text-white/80">
              {leading ? <span className="text-2xl">&#127942;</span> : `#${standing.rank}`}
            </span>
            <span
              className="flex-shrink-0 w-10 h-10 rounded-full ring-2 ring-white/70"
              style={{ backgroundColor: team.color }}
            />
            <div className="flex-1 min-w-0">
              <p className={cn('font-display font-bold text-white truncate', leading ? 'text-2xl md:text-3xl' : 'text-xl')}>
                {team.name}
              </p>
              <p className="text-white/50 text-xs font-semibold">{memberLabel(standing.memberCount)}</p>
            </div>
            <div className="flex-shrink-0 text-right">
              <span className={cn('font-display font-black text-white', leading ? 'text-2xl md:text-3xl' : 'text-xl')}>
                {formatScore(standing.score)}
              </span>
              <p className="text-white/50 text-xs font-semibold">avg. per player</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Team standings in one compact row, for the final results screens. */
export function TeamStandingsStrip({ teams }: { teams: TeamStanding[] }) {
  if (teams.length === 0) return null;
  const winners = teams.filter((t) => t.rank === 1);
  const headline = winners.length === 1
    ? `Team ${TEAMS[winners[0].team].name} wins!`
    : `${winners.map((t) => TEAMS[t.team].name).join(' & ')} tie for the win!`;

  return (
    <div className="max-w-3xl mx-auto text-center animate-fade-in" data-team-strip>
      <p className="font-display font-black text-2xl md:text-3xl text-white text-shadow mb-3">
        <span className="mr-2">&#127942;</span>
        {headline}
      </p>
      <div className="flex flex-wrap items-stretch justify-center gap-3">
        {teams.map((standing) => {
          const team = TEAMS[standing.team];
          return (
            <div
              key={standing.team}
              className={cn(
                'flex items-center gap-3 rounded-xl border-2 px-4 py-2',
                standing.rank === 1 ? 'bg-white/20' : 'bg-white/10'
              )}
              style={{ borderColor: team.color }}
            >
              <span className="font-display font-black text-white/70">#{standing.rank}</span>
              <span className="w-5 h-5 rounded-full ring-2 ring-white/70" style={{ backgroundColor: team.color }} />
              <div className="text-left leading-tight">
                <p className="font-display font-bold text-white">{team.name}</p>
                <p className="text-white/50 text-xs">{memberLabel(standing.memberCount)}</p>
              </div>
              <span className="font-display font-black text-white text-lg ml-1">{formatScore(standing.score)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
