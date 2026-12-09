import { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { usePlayerGame } from '@/hooks/usePlayerGame';
import { useSound } from '@/context/SoundContext';
import PlayerGameView from '@/components/game/player/PlayerGameView';
import SoundToggle from '@/components/ui/SoundToggle';

function ReconnectingOverlay() {
  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center">
      <div className="bg-game-surface rounded-xl p-8 text-center animate-fade-in">
        <svg
          className="animate-spin h-10 w-10 text-primary-400 mx-auto mb-4"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
        <p className="text-white font-display font-bold text-lg">Reconnecting...</p>
        <p className="text-primary-300 text-sm mt-1">Please wait</p>
      </div>
    </div>
  );
}

function KickedScreen({ onBack, cancelled }: { onBack: () => void; cancelled: boolean }) {
  return (
    <div className="min-h-screen bg-red-700 flex flex-col items-center justify-center px-6 text-center">
      <div className="w-20 h-20 rounded-full bg-red-500 flex items-center justify-center mb-6 animate-bounce-in">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-10 w-10 text-white"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={3}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      </div>
      <h1 className="text-3xl font-display font-bold text-white mb-2">
        {cancelled ? 'Game closed' : "You've been removed"}
      </h1>
      <p className="text-red-200 mb-8">
        {cancelled ? 'The host closed this game before it started.' : 'The host removed you from the game.'}
      </p>
      <button
        onClick={onBack}
        className="btn-primary text-lg px-8 py-3 rounded-xl"
      >
        Back to Join
      </button>
    </div>
  );
}

export default function PlayerGamePage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { play } = useSound();

  const {
    socket,
    isConnected,
    playerState,
    selectedAnswer,
    lastResult,
    countdown,
    isKicked,
    isCancelled,
    submitAnswer,
  } = usePlayerGame();

  // Kicked sound
  useEffect(() => {
    if (isKicked && !isCancelled) play('kicked');
  }, [isKicked, isCancelled, play]);

  // If kicked, show kicked screen
  if (isKicked) {
    return <KickedScreen onBack={() => navigate('/play')} cancelled={isCancelled} />;
  }

  // If not connected, show reconnecting overlay on top of current content
  const showReconnecting = !isConnected && playerState !== null;

  // If no player state yet (haven't joined / still loading), show loading
  if (!playerState) {
    return (
      <div className="min-h-screen bg-game-bg flex flex-col items-center justify-center px-6 text-center">
        {showReconnecting || !isConnected ? (
          <>
            <svg
              className="animate-spin h-12 w-12 text-primary-400 mb-4"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
            <p className="text-white font-display font-bold text-xl">
              Connecting to game...
            </p>
            <p className="text-primary-300 text-sm mt-2">
              Please wait while we connect you
            </p>
          </>
        ) : (
          <>
            <p className="text-white font-display font-bold text-xl mb-4">
              Loading game...
            </p>
            <button
              onClick={() => navigate('/play')}
              className="text-primary-300 hover:text-white text-sm underline transition-colors"
            >
              Back to join page
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      {showReconnecting && <ReconnectingOverlay />}
      <div className="absolute top-4 right-4 z-50">
        <SoundToggle />
      </div>
      <PlayerGameView
        playerState={playerState}
        countdown={countdown}
        lastResult={lastResult}
        selectedAnswer={selectedAnswer}
        submitAnswer={submitAnswer}
        onReact={(emoji) => socket?.emit('player:react', emoji)}
        onSetTeam={(team) => socket?.emit('player:set-team', team)}
      />
    </div>
  );
}
