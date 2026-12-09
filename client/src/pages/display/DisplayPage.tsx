import { useEffect, useRef, useState } from 'react';
import { useDisplaySocket } from '@/socket/useDisplaySocket';
import { useSound } from '@/context/SoundContext';
import DisplayAttachForm from '@/components/display/DisplayAttachForm';
import DisplayLobbyScreen from '@/components/display/DisplayLobbyScreen';
import FinalResultsDisplay from '@/components/display/FinalResultsDisplay';
import GamePresentation from '@/components/game/host/GamePresentation';
import SoundToggle from '@/components/ui/SoundToggle';
import ReactionOverlay from '@/components/game/reactions/ReactionOverlay';
import LoadingSpinner from '@/components/common/LoadingSpinner';

export default function DisplayPage() {
  const { play } = useSound();
  const prevStatusRef = useRef<string | null>(null);

  const {
    socket,
    isConnected,
    gameState,
    error,
    isAttached,
    attachDisplay,
  } = useDisplaySocket();

  const [attachError, setAttachError] = useState<string | undefined>();
  const [isAttaching, setIsAttaching] = useState(false);

  const status = gameState?.session.status ?? null;

  // Phase transition sounds. Must stay above the early returns below: hooks
  // have to run in the same order on every render.
  useEffect(() => {
    if (!status || status === prevStatusRef.current) return;
    const prev = prevStatusRef.current;
    prevStatusRef.current = status;
    if (!prev) return;
    if (status === 'starting') play('gameStart');
    else if (status === 'question') play('reveal');
    else if (status === 'answers') play('timeUp');
    else if (status === 'finished') play('gameEnd');
  }, [status, play]);

  const handleAttach = (pin: string) => {
    if (!/^\d{6}$/.test(pin)) {
      setAttachError('PIN must be 6 digits');
      return;
    }

    setAttachError(undefined);
    setIsAttaching(true);

    attachDisplay(pin, (response) => {
      setIsAttaching(false);
      if (!response.success) {
        setAttachError(response.error ?? 'Failed to connect');
      }
    });
  };

  // Not attached yet — show PIN input form
  if (!isAttached) {
    return (
      <DisplayAttachForm
        onAttach={handleAttach}
        error={attachError ?? (error ?? undefined)}
        isLoading={isAttaching || !isConnected}
      />
    );
  }

  // Attached but waiting for game state
  if (!gameState) {
    return (
      <div className="game-bg flex flex-col items-center justify-center">
        <LoadingSpinner size="lg" className="text-white" />
        <p className="text-white/70 mt-4 font-semibold text-lg">
          Loading game...
        </p>
      </div>
    );
  }

  // Lobby phase
  if (status === 'lobby') {
    return (
      <>
        <DisplayLobbyScreen
          pin={gameState.session.pin}
          players={gameState.players}
          teamCount={gameState.session.teamCount ?? 0}
          teamNames={gameState.session.teamNames}
        />
        <ReactionOverlay socket={socket} />
      </>
    );
  }

  // Finished phase
  if (status === 'finished') {
    return (
      <>
        <FinalResultsDisplay
          leaderboard={gameState.leaderboard}
          teams={gameState.teams}
          shareToken={gameState.session.shareToken}
        />
        <ReactionOverlay socket={socket} />
      </>
    );
  }

  // Active game phases (starting, question, answers, result, leaderboard)
  // Reuse GamePresentation without GameControls
  const noopHandlers = {
    onShowAnswers: () => {},
    onShowResult: () => {},
    onShowLeaderboard: () => {},
    onNextQuestion: () => {},
    onEndGame: () => {},
  };

  return (
    <div className="game-bg relative">
      <div className="absolute top-4 right-4 z-50">
        <SoundToggle />
      </div>
      <GamePresentation
        gameState={gameState}
        handlers={noopHandlers}
      />
      <ReactionOverlay socket={socket} />
    </div>
  );
}
