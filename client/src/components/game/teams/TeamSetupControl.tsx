import { MIN_TEAMS, MAX_TEAMS } from '@shared/types/teams';
import { cn } from '@/lib/utils';

interface TeamSetupControlProps {
  teamCount: number;
  onSetTeams: (teamCount: number) => void;
  onShuffle: () => void;
  /** True when players may not switch team themselves */
  locked: boolean;
  onSetLocked: (locked: boolean) => void;
}

const OPTIONS = [0, ...Array.from({ length: MAX_TEAMS - MIN_TEAMS + 1 }, (_, i) => MIN_TEAMS + i)];

/** Host's lobby control: play in teams or not, how many, and a reshuffle. */
export default function TeamSetupControl({ teamCount, onSetTeams, onShuffle, locked, onSetLocked }: TeamSetupControlProps) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <span className="text-white/70 text-sm font-semibold">Teams</span>
      <div className="flex rounded-lg bg-black/30 p-0.5" role="group" aria-label="Number of teams">
        {OPTIONS.map((count) => (
          <button
            key={count}
            type="button"
            onClick={() => onSetTeams(count)}
            aria-pressed={teamCount === count}
            className={cn(
              'min-w-[2.25rem] px-2.5 py-1 rounded-md text-sm font-bold transition-colors',
              teamCount === count ? 'bg-white text-gray-900' : 'text-white/70 hover:text-white hover:bg-white/10'
            )}
          >
            {count === 0 ? 'Off' : count}
          </button>
        ))}
      </div>
      {teamCount > 0 && (
        <button
          type="button"
          onClick={onShuffle}
          className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-semibold transition-colors"
          title="Deal the players into the teams again at random"
        >
          Shuffle
        </button>
      )}
      {teamCount > 0 && (
        <button
          type="button"
          onClick={() => onSetLocked(!locked)}
          aria-pressed={locked}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors',
            locked ? 'bg-white text-gray-900' : 'bg-white/10 hover:bg-white/20 text-white'
          )}
          title={locked ? 'Players cannot switch team. Click to let them.' : 'Players can switch team on their phone. Click to stop that.'}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
            {locked ? (
              <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
            ) : (
              <path d="M10 2a5 5 0 00-5 5v2a2 2 0 00-2 2v5a2 2 0 002 2h10a2 2 0 002-2v-5a2 2 0 00-2-2H7V7a3 3 0 015.905-.75 1 1 0 001.937-.5A5.002 5.002 0 0010 2z" />
            )}
          </svg>
          {locked ? 'Teams locked' : 'Lock teams'}
        </button>
      )}
    </div>
  );
}
