import { cn } from '@/lib/utils';
import { TEAMS, teamLabel } from '@shared/types/teams';

interface WaitingScreenProps {
  nickname: string;
  playerCount?: number;
  /** The player's team, in team mode */
  team?: number;
  teamCount?: number;
  teamNames?: string[];
  /** Lets the player move to another team (lobby only) */
  onSetTeam?: (team: number) => void;
}

const ENCOURAGING_MESSAGES = [
  'Get ready to show what you know!',
  'Time to put your thinking cap on!',
  'May the best player win!',
  'Sharpen those reflexes!',
  'This is going to be fun!',
];

export default function WaitingScreen({
  nickname,
  playerCount,
  team,
  teamCount = 0,
  teamNames,
  onSetTeam,
}: WaitingScreenProps) {
  // Use a stable message based on the nickname
  const messageIndex =
    nickname.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) %
    ENCOURAGING_MESSAGES.length;
  const encouragingMessage = ENCOURAGING_MESSAGES[messageIndex];

  return (
    <div className="min-h-screen bg-game-bg flex flex-col items-center justify-center px-6 text-center">
      {/* Checkmark / joined indicator */}
      <div className="w-20 h-20 rounded-full bg-neon-green flex items-center justify-center mb-6 animate-bounce-in shadow-neon-green">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-10 w-10 text-gray-900"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={3}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M5 13l4 4L19 7"
          />
        </svg>
      </div>

      <h1 className="text-3xl md:text-4xl font-display font-bold text-white mb-2 text-shadow">
        You're in!
      </h1>

      <div className="bg-white/10 backdrop-blur-sm rounded-xl px-8 py-4 mt-4 mb-6">
        <p className="text-primary-300 text-sm uppercase tracking-wider mb-1">
          Playing as
        </p>
        <p className="text-2xl md:text-3xl font-display font-bold text-white">
          {nickname}
        </p>
      </div>

      {team !== undefined && TEAMS[team] && (
        <div className="w-full max-w-xs mb-6" data-testid="team-picker">
          <div
            className="rounded-xl border-2 bg-black/25 px-6 py-3"
            style={{ borderColor: TEAMS[team].color }}
          >
            <p className="text-primary-300 text-sm uppercase tracking-wider mb-1">Your team</p>
            <p className="flex items-center justify-center gap-2 text-2xl font-display font-bold text-white">
              <span className="flex-shrink-0 w-4 h-4 rounded-full ring-2 ring-white/70" style={{ backgroundColor: TEAMS[team].color }} />
              <span className="min-w-0 break-words">{teamLabel(team, teamNames)}</span>
            </p>
          </div>

          {onSetTeam && teamCount > 1 && (
            <div className="mt-3">
              <p className="text-primary-300 text-xs mb-2">Tap to switch team</p>
              <div className="flex flex-wrap justify-center gap-2">
                {TEAMS.slice(0, teamCount).map((t, index) => (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => onSetTeam(index)}
                    aria-pressed={index === team}
                    className={cn(
                      'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-white transition-colors touch-manipulation',
                      index === team ? 'bg-white/25 ring-2 ring-white' : 'bg-white/10 active:bg-white/20'
                    )}
                  >
                    <span className="w-3 h-3 rounded-full ring-1 ring-white/70" style={{ backgroundColor: t.color }} />
                    {teamNames?.[index] || t.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pulsing dots waiting indicator */}
      <div className="flex items-center space-x-2 mb-6">
        <p className="text-lg text-primary-300">
          Waiting for the host to start
        </p>
        <span className="flex space-x-1">
          <span
            className={cn(
              'inline-block w-2 h-2 bg-primary-400 rounded-full',
              'animate-bounce'
            )}
            style={{ animationDelay: '0ms' }}
          />
          <span
            className={cn(
              'inline-block w-2 h-2 bg-primary-400 rounded-full',
              'animate-bounce'
            )}
            style={{ animationDelay: '150ms' }}
          />
          <span
            className={cn(
              'inline-block w-2 h-2 bg-primary-400 rounded-full',
              'animate-bounce'
            )}
            style={{ animationDelay: '300ms' }}
          />
        </span>
      </div>

      <p className="text-primary-300 text-sm italic">{encouragingMessage}</p>

      {playerCount !== undefined && playerCount > 0 && (
        <div className="mt-8 bg-white/5 rounded-lg px-6 py-3">
          <p className="text-primary-300 text-sm">
            <span className="font-bold text-white text-lg">{playerCount}</span>{' '}
            {playerCount === 1 ? 'player' : 'players'} in the lobby
          </p>
        </div>
      )}
    </div>
  );
}
