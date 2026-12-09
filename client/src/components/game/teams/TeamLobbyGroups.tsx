import type { Player } from '@shared/types/game';
import { TEAMS } from '@shared/types/teams';
import { cn } from '@/lib/utils';

interface TeamLobbyGroupsProps {
  players: Player[];
  teamCount: number;
  /** Shows a remove button on each player (host only) */
  onKick?: (playerId: string) => void;
}

/** The lobby's player list in team mode: one column per team. */
export default function TeamLobbyGroups({ players, teamCount, onKick }: TeamLobbyGroupsProps) {
  const columns = teamCount <= 3 ? teamCount : teamCount === 4 ? 2 : 3;

  return (
    <div
      className="grid gap-4"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {TEAMS.slice(0, teamCount).map((team, index) => {
        const members = players.filter((p) => p.team === index);
        return (
          <div
            key={team.name}
            data-team={index}
            className="rounded-xl bg-black/20 border border-white/10 overflow-hidden"
          >
            <div className="h-1.5" style={{ backgroundColor: team.color }} />
            <div className="px-4 py-3">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display font-bold text-white text-lg">Team {team.name}</h3>
                <span className="bg-white/15 text-white font-bold px-2.5 py-0.5 rounded-full text-sm">
                  {members.length}
                </span>
              </div>

              {members.length === 0 ? (
                <p className="text-white/40 text-sm py-1">No players yet</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {members.map((player) => (
                    <div
                      key={player.id}
                      className={cn(
                        'flex items-center gap-2 bg-white/10 rounded-lg pl-3 py-1.5 border border-white/10',
                        onKick ? 'pr-1.5' : 'pr-3',
                        !player.isConnected && 'opacity-50'
                      )}
                    >
                      <span
                        className={cn(
                          'flex-shrink-0 w-2 h-2 rounded-full',
                          player.isConnected ? 'bg-neon-green' : 'bg-gray-500'
                        )}
                      />
                      <span className="text-white font-semibold text-sm truncate max-w-[9rem]">
                        {player.nickname}
                      </span>
                      {onKick && (
                        <button
                          onClick={() => onKick(player.id)}
                          className="flex-shrink-0 p-1 rounded-full hover:bg-red-500/30 text-white/40 hover:text-red-400 transition-colors"
                          title={`Kick ${player.nickname}`}
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
                            <path
                              fillRule="evenodd"
                              d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                              clipRule="evenodd"
                            />
                          </svg>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
