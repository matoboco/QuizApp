import { TEAMS, type TeamStanding } from '@shared/types/teams';

/** Final team standings of a game played in team mode. */
export default function TeamResults({ teams }: { teams: TeamStanding[] }) {
  if (teams.length === 0) return null;
  return (
    <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="team-results">
      {teams.map((standing) => {
        const team = TEAMS[standing.team];
        return (
          <div
            key={standing.team}
            className="flex items-center gap-3 bg-cyber-card border border-primary-500/15 rounded-lg shadow px-4 py-3 border-l-4"
            style={{ borderLeftColor: team.color }}
          >
            <span className="w-8 text-center font-bold text-gray-400">#{standing.rank}</span>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-gray-100 truncate">{standing.name}</p>
              <p className="text-xs text-gray-500">
                {standing.memberCount} player{standing.memberCount !== 1 ? 's' : ''}
              </p>
            </div>
            <div className="text-right">
              <p className="font-bold text-gray-100">{standing.score.toLocaleString()}</p>
              <p className="text-xs text-gray-500">avg. per player</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
