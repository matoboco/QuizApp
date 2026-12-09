import { MIN_TEAMS, MAX_TEAMS } from '@shared/types/teams';
import { cn } from '@/lib/utils';

interface TeamSetupControlProps {
  teamCount: number;
  onSetTeams: (teamCount: number) => void;
  onShuffle: () => void;
}

const OPTIONS = [0, ...Array.from({ length: MAX_TEAMS - MIN_TEAMS + 1 }, (_, i) => MIN_TEAMS + i)];

/** Host's lobby control: play in teams or not, how many, and a reshuffle. */
export default function TeamSetupControl({ teamCount, onSetTeams, onShuffle }: TeamSetupControlProps) {
  return (
    <div className="flex items-center gap-2">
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
    </div>
  );
}
