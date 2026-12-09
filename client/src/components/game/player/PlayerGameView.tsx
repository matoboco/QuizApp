import { useEffect, useRef } from 'react';
import type { PlayerGameState } from '@shared/types/game';
import type { ScoreBreakdown } from '@shared/types/scoring';
import { useSound } from '@/context/SoundContext';
import WaitingScreen from '@/components/game/player/WaitingScreen';
import AnswerGrid from '@/components/game/player/AnswerGrid';
import PlayerResultScreen from '@/components/game/player/PlayerResultScreen';
import PlayerFinalScreen from '@/components/game/player/PlayerFinalScreen';
import StreakIndicator from '@/components/game/player/StreakIndicator';
import { cn } from '@/lib/utils';
import QuestionImages from '@/components/game/common/QuestionImages';
import HintBanner from '@/components/game/common/HintBanner';
import type { TeamStanding } from '@shared/types/teams';
import TeamStandingCard from '@/components/game/teams/TeamStandingCard';
import ReactionBar from '@/components/game/reactions/ReactionBar';
import { reactionsAllowed, type ReactionEmoji } from '@shared/types/reactions';

function CountdownDisplay({ seconds }: { seconds: number }) {
  const isUrgent = seconds <= 5;

  return (
    <div
      className={cn(
        'flex items-center justify-center',
        'w-16 h-16 rounded-full font-display font-bold text-2xl',
        isUrgent
          ? 'bg-red-500 text-white animate-pulse'
          : 'bg-white/20 text-white'
      )}
    >
      {seconds}
    </div>
  );
}

function WaitingForResultsScreen({ selectedId }: { selectedId?: string | string[] | null }) {
  // Find the color of the selected answer for visual feedback
  // We don't know the orderIndex here, so just show a generic screen
  return (
    <div className="min-h-screen bg-game-bg flex flex-col items-center justify-center px-6 text-center">
      {selectedId ? (
        <>
          <div className="w-20 h-20 rounded-full bg-primary-500 flex items-center justify-center mb-6 animate-pulse-slow">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-10 w-10 text-white"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M5 13l4 4L19 7"
              />
            </svg>
          </div>
          <h2 className="text-2xl font-display font-bold text-white mb-2">
            Answer submitted!
          </h2>
          <p className="text-primary-300">
            Waiting for all players to answer...
          </p>
        </>
      ) : (
        <>
          <div className="w-20 h-20 rounded-full bg-gray-500 flex items-center justify-center mb-6">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-10 w-10 text-white"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <h2 className="text-2xl font-display font-bold text-white mb-2">
            Time's up!
          </h2>
          <p className="text-primary-300">
            Waiting for results...
          </p>
        </>
      )}

      {/* Pulsing dots */}
      <div className="flex space-x-1 mt-6">
        <span
          className="inline-block w-2 h-2 bg-primary-400 rounded-full animate-bounce"
          style={{ animationDelay: '0ms' }}
        />
        <span
          className="inline-block w-2 h-2 bg-primary-400 rounded-full animate-bounce"
          style={{ animationDelay: '150ms' }}
        />
        <span
          className="inline-block w-2 h-2 bg-primary-400 rounded-full animate-bounce"
          style={{ animationDelay: '300ms' }}
        />
      </div>
    </div>
  );
}

function LeaderboardWaitScreen({ rank, score, streak, teamStanding }: { rank?: number; score: number; streak: number; teamStanding?: TeamStanding }) {
  return (
    <div className="min-h-screen bg-game-bg flex flex-col items-center justify-center px-6 text-center">
      {rank !== undefined && (
        <div className="mb-4 animate-bounce-in">
          <p className="text-primary-300 text-sm uppercase tracking-wider">Your rank</p>
          <p className="text-6xl font-display font-bold text-white text-shadow">
            #{rank}
          </p>
        </div>
      )}

      <div className="bg-white/10 backdrop-blur-sm rounded-xl px-8 py-4 mb-6">
        <p className="text-primary-300 text-xs uppercase tracking-wider mb-1">Score</p>
        <p className="text-3xl font-display font-bold text-white">
          {score.toLocaleString()}
        </p>
      </div>

      {teamStanding && <TeamStandingCard standing={teamStanding} className="mb-6" />}

      {streak > 0 && (
        <div className="mb-6">
          <StreakIndicator streak={streak} />
        </div>
      )}

      <p className="text-primary-200 text-lg flex items-center gap-2">
        Next question coming
        <span className="flex space-x-1">
          <span
            className="inline-block w-2 h-2 bg-primary-300 rounded-full animate-bounce"
            style={{ animationDelay: '0ms' }}
          />
          <span
            className="inline-block w-2 h-2 bg-primary-300 rounded-full animate-bounce"
            style={{ animationDelay: '150ms' }}
          />
          <span
            className="inline-block w-2 h-2 bg-primary-300 rounded-full animate-bounce"
            style={{ animationDelay: '300ms' }}
          />
        </span>
      </p>
    </div>
  );
}

interface PlayerGameViewProps {
  playerState: PlayerGameState;
  /** Seconds left for the current question */
  countdown: number | null;
  lastResult: ScoreBreakdown | null;
  selectedAnswer: string | string[] | null;
  submitAnswer: (answerId: string | string[]) => void;
  /** Quiz preview: hide actions that leave the game */
  preview?: boolean;
  /** Sends an emoji reaction to the big screen; without it the reaction bar is hidden */
  onReact?: (emoji: ReactionEmoji) => void;
  /** Moves the player to another team while the game is in the lobby */
  onSetTeam?: (team: number) => void;
}

/**
 * What a player sees during a game, for every phase. Used by the real player
 * page and by the quiz preview, so the preview cannot drift from the game.
 */
export default function PlayerGameView({
  playerState,
  countdown,
  lastResult,
  selectedAnswer,
  submitAnswer,
  preview = false,
  onReact,
  onSetTeam,
}: PlayerGameViewProps) {
  const { play } = useSound();
  const prevStatusRef = useRef<string | null>(null);

  // Phase transition sounds
  useEffect(() => {
    if (!playerState) return;
    const { status } = playerState;
    if (status === prevStatusRef.current) return;
    const prev = prevStatusRef.current;
    prevStatusRef.current = status;
    if (!prev) return;
    if (status === 'starting') play('gameStart');
    else if (status === 'question') play('reveal');
    else if (status === 'answers') play('timeUp');
    else if (status === 'finished') play('gameEnd');
  }, [playerState?.status, play]);

  const { status, player, currentQuestion, hasAnswered, finalRank, rank: currentRank } = playerState;

  // Hint images arrive later and are appended to the question's own images
  const questionImageUrls = [...(currentQuestion?.imageUrls ?? []), ...(currentQuestion?.hintImageUrls ?? [])];

  // Render based on game status
  const renderContent = () => {
    switch (status) {
      case 'lobby':
      case 'starting':
        return (
          <WaitingScreen
            nickname={player.nickname}
            team={player.team}
            teamCount={playerState.teamCount ?? 0}
            teamNames={playerState.teamNames}
            onSetTeam={status === 'lobby' && !playerState.teamsLocked ? onSetTeam : undefined}
          />
        );

      case 'question':
        return (
          <div className="min-h-screen bg-game-surface flex flex-col">
            {/* Top bar with question info and countdown */}
            <div className="flex items-center justify-between px-4 py-3 bg-game-bg">
              <div className="text-white text-sm font-display">
                <span className="font-bold">
                  Q{playerState.currentQuestionIndex + 1}
                </span>
                <span className="text-primary-300">
                  /{playerState.totalQuestions}
                </span>
              </div>

              {countdown !== null && (
                <CountdownDisplay seconds={countdown} />
              )}

              {player.streak > 0 && (
                <StreakIndicator streak={player.streak} />
              )}
            </div>

            {/* Question text */}
            {currentQuestion && (
              <div className="px-4 py-3 bg-game-bg border-b border-white/10">
                <h2 className="text-white font-display font-bold text-lg md:text-xl text-center leading-snug">
                  {currentQuestion.text}
                </h2>
                {currentQuestion.description && (
                  <p className="mt-1 text-white/70 text-sm md:text-base text-center">
                    {currentQuestion.description}
                  </p>
                )}
                {currentQuestion.hintText && (
                  <HintBanner text={currentQuestion.hintText} className="mt-2 text-sm md:text-base" />
                )}
                {questionImageUrls.length > 0 && (
                  <QuestionImages urls={questionImageUrls} maxHeight="clamp(9rem, 28vh, 18rem)" className="mt-3" />
                )}
              </div>
            )}

            {/* Answer grid */}
            <div className="flex-1 flex items-stretch">
              {currentQuestion && (
                <AnswerGrid
                  answers={currentQuestion.answers}
                  questionType={currentQuestion.questionType}
                  requireAll={currentQuestion.requireAll}
                  onSelect={submitAnswer}
                  selectedId={selectedAnswer ?? undefined}
                  disabled={hasAnswered}
                />
              )}
            </div>
          </div>
        );

      case 'answers':
        return <WaitingForResultsScreen selectedId={selectedAnswer} />;

      case 'result':
        if (lastResult) {
          return (
            <PlayerResultScreen
              result={lastResult}
              totalScore={player.score}
              rank={currentRank}
              correctNumber={currentQuestion?.correctNumber}
              tolerance={currentQuestion?.tolerance}
            />
          );
        }
        // Fallback if no result yet
        return <WaitingForResultsScreen selectedId={selectedAnswer} />;

      case 'leaderboard':
        return (
          <LeaderboardWaitScreen
            rank={currentRank}
            score={player.score}
            streak={player.streak}
            teamStanding={playerState.teamStanding}
          />
        );

      case 'finished':
        return (
          <PlayerFinalScreen
            rank={finalRank ?? currentRank ?? 0}
            totalScore={player.score}
            nickname={player.nickname}
            teamStanding={playerState.teamStanding}
            preview={preview}
          />
        );

      default:
        return (
          <div className="min-h-screen bg-game-bg flex items-center justify-center">
            <p className="text-white font-display">Loading...</p>
          </div>
        );
    }
  };

  return (
    <>
      {renderContent()}
      {onReact && reactionsAllowed(status) && <ReactionBar onReact={onReact} />}
    </>
  );
}
