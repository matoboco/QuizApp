import { useEffect, useRef, useState } from 'react';
import type { Player } from '@shared/types/game';
import { TEAMS, MAX_TEAM_NAME_LENGTH, teamLabel } from '@shared/types/teams';
import { cn } from '@/lib/utils';

interface TeamLobbyGroupsProps {
  players: Player[];
  teamCount: number;
  /** Shows a remove button on each player (host only) */
  onKick?: (playerId: string) => void;
  /** The host's names for the teams, by team index */
  teamNames?: string[];
  /** Makes the team names editable (host only); an empty name restores the default */
  onRename?: (team: number, name: string) => void;
  /** Lets the host move a player to another team: by dragging, or by clicking the player's name */
  onMove?: (playerId: string, team: number) => void;
}

/** A team's name as a text field that saves when the host leaves it or presses Enter. */
function TeamNameInput({ label, custom, onRename }: { label: string; custom: string; onRename: (name: string) => void }) {
  const [value, setValue] = useState(custom);

  // Follow changes made elsewhere (another host tab, a reset to the default)
  useEffect(() => setValue(custom), [custom]);

  // Set by Escape so that the blur it causes does not save the abandoned text
  const cancelledRef = useRef(false);

  const commit = () => {
    if (cancelledRef.current) {
      cancelledRef.current = false;
      setValue(custom);
      return;
    }
    const name = value.replace(/\s+/g, ' ').trim();
    setValue(name);
    if (name !== custom) onRename(name);
  };

  return (
    <label className="group flex-1 min-w-0 flex items-center gap-1.5 cursor-text">
    <input
      type="text"
      value={value}
      maxLength={MAX_TEAM_NAME_LENGTH}
      placeholder={label}
      aria-label={`Name of ${label}`}
      title="Click to rename the team"
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          cancelledRef.current = true;
          e.currentTarget.blur();
        }
      }}
      className="flex-1 min-w-0 bg-transparent font-display font-bold text-white text-lg placeholder:text-white rounded-md px-1.5 -ml-1.5 py-0.5 border border-transparent hover:border-white/30 focus:border-white/60 focus:bg-black/30 focus:placeholder:text-white/40 focus:outline-none"
    />
    {/* Hints that the name can be edited */}
    <svg xmlns="http://www.w3.org/2000/svg" className="flex-shrink-0 w-4 h-4 text-white/40 group-hover:text-white/80 group-focus-within:hidden" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
    </svg>
    </label>
  );
}

/** The lobby's player list in team mode: one column per team. */
const DRAG_TYPE = 'application/x-quiz-player';

export default function TeamLobbyGroups({ players, teamCount, onKick, teamNames, onRename, onMove }: TeamLobbyGroupsProps) {
  // Player whose "move to" buttons are open, and the team a dragged player is over
  const [movingId, setMovingId] = useState<string | null>(null);
  const [dropTeam, setDropTeam] = useState<number | null>(null);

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
            className={cn(
              'rounded-xl bg-black/20 border overflow-hidden transition-colors',
              dropTeam === index ? 'border-white bg-white/10' : 'border-white/10'
            )}
            onDragOver={onMove ? (e) => {
              if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (dropTeam !== index) setDropTeam(index);
            } : undefined}
            onDragLeave={onMove ? (e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropTeam(null);
            } : undefined}
            onDrop={onMove ? (e) => {
              const playerId = e.dataTransfer.getData(DRAG_TYPE);
              setDropTeam(null);
              if (!playerId) return;
              e.preventDefault();
              if (players.find((p) => p.id === playerId)?.team !== index) onMove(playerId, index);
            } : undefined}
          >
            <div className="h-1.5" style={{ backgroundColor: team.color }} />
            <div className="px-4 py-3">
              <div className="flex items-center justify-between gap-3 mb-3">
                {onRename ? (
                  <TeamNameInput
                    label={`Team ${team.name}`}
                    custom={teamNames?.[index] ?? ''}
                    onRename={(name) => onRename(index, name)}
                  />
                ) : (
                  <h3 className="font-display font-bold text-white text-lg truncate">{teamLabel(index, teamNames)}</h3>
                )}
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
                      data-player={player.nickname}
                      draggable={!!onMove}
                      onDragStart={onMove ? (e) => {
                        e.dataTransfer.setData(DRAG_TYPE, player.id);
                        e.dataTransfer.effectAllowed = 'move';
                        setMovingId(null);
                      } : undefined}
                      onDragEnd={onMove ? () => setDropTeam(null) : undefined}
                      className={cn(
                        'flex items-center gap-2 bg-white/10 rounded-lg pl-3 py-1.5 border',
                        movingId === player.id ? 'border-white/70' : 'border-white/10',
                        onKick ? 'pr-1.5' : 'pr-3',
                        onMove && 'cursor-grab active:cursor-grabbing',
                        !player.isConnected && 'opacity-50'
                      )}
                    >
                      <span
                        className={cn(
                          'flex-shrink-0 w-2 h-2 rounded-full',
                          player.isConnected ? 'bg-neon-green' : 'bg-gray-500'
                        )}
                      />
                      {onMove ? (
                        <button
                          type="button"
                          onClick={() => setMovingId(movingId === player.id ? null : player.id)}
                          aria-expanded={movingId === player.id}
                          title={`Move ${player.nickname} to another team`}
                          className="text-white font-semibold text-sm truncate max-w-[9rem] hover:underline"
                        >
                          {player.nickname}
                        </button>
                      ) : (
                        <span className="text-white font-semibold text-sm truncate max-w-[9rem]">
                          {player.nickname}
                        </span>
                      )}
                      {onMove && movingId === player.id && (
                        <span className="flex items-center gap-1.5 pl-1" role="group" aria-label={`Move ${player.nickname} to`}>
                          {TEAMS.slice(0, teamCount).map((target, targetIndex) =>
                            targetIndex === index ? null : (
                              <button
                                key={target.name}
                                type="button"
                                onClick={() => {
                                  setMovingId(null);
                                  onMove(player.id, targetIndex);
                                }}
                                title={`Move to ${teamLabel(targetIndex, teamNames)}`}
                                aria-label={`Move to ${teamLabel(targetIndex, teamNames)}`}
                                className="w-5 h-5 rounded-full ring-2 ring-white/70 hover:ring-white hover:scale-110 transition-transform"
                                style={{ backgroundColor: target.color }}
                              />
                            )
                          )}
                        </span>
                      )}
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
