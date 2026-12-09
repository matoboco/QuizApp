import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useHostGame } from '@/hooks/useHostGame';
import { useSound } from '@/context/SoundContext';
import LobbyScreen from '@/components/game/host/LobbyScreen';
import GamePresentation from '@/components/game/host/GamePresentation';
import GameControls from '@/components/game/host/GameControls';
import FinalResultsScreen from '@/components/game/host/FinalResultsScreen';
import SoundToggle from '@/components/ui/SoundToggle';
import ReactionOverlay from '@/components/game/reactions/ReactionOverlay';
import Modal from '@/components/common/Modal';
import Button from '@/components/common/Button';
import { useToast } from '@/hooks/useToast';
import LoadingSpinner from '@/components/common/LoadingSpinner';

export default function HostGamePage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { play } = useSound();
  const prevPhaseRef = useRef<string | null>(null);

  const {
    socket,
    gameState,
    isConnected,
    error,
    currentPhase,
    isLastQuestion,
    displayCount,
    startGame,
    nextQuestion,
    showAnswers,
    showResult,
    showLeaderboard,
    endGame,
    kickPlayer,
    setTeams,
    shuffleTeams,
    setTeamsLocked,
    renameTeam,
    movePlayer,
    cancelGame,
  } = useHostGame(sessionId!);

  useEffect(() => {
    if (!currentPhase || currentPhase === prevPhaseRef.current) return;
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = currentPhase;
    if (!prev) return;
    if (currentPhase === 'starting') play('gameStart');
    else if (currentPhase === 'question') play('reveal');
    else if (currentPhase === 'answers') play('timeUp');
    else if (currentPhase === 'finished') play('gameEnd');
  }, [currentPhase, play]);

  const handleBackToDashboard = () => {
    navigate('/dashboard');
  };

  const [confirmClose, setConfirmClose] = useState(false);
  const { addToast } = useToast();

  // Leaving the lobby closes the game: an open game would keep the quiz locked for editing
  const closeLobby = async () => {
    setConfirmClose(false);
    if (await cancelGame()) {
      navigate('/dashboard');
    } else {
      addToast('error', 'The game could not be closed. Try again.');
    }
  };

  const handleLobbyBack = () => {
    // Nobody to disappoint: close it without asking
    if (gameState && gameState.players.length > 0) setConfirmClose(true);
    else void closeLobby();
  };

  // Loading state
  if (!gameState) {
    return (
      <div className="game-bg flex flex-col items-center justify-center">
        <LoadingSpinner size="lg" className="text-white" />
        <p className="text-white/70 mt-4 font-semibold text-lg">
          {!isConnected ? 'Connecting to server...' : 'Loading game...'}
        </p>
        {error && (
          <div className="mt-4 bg-red-500/20 border border-red-500/40 rounded-xl px-6 py-3 max-w-md text-center">
            <p className="text-red-300 font-semibold">{error}</p>
          </div>
        )}
      </div>
    );
  }

  // Error display (with game state available)
  if (error) {
    return (
      <div className="game-bg flex flex-col items-center justify-center">
        <div className="bg-red-500/20 border border-red-500/40 rounded-xl px-8 py-6 max-w-md text-center">
          <svg xmlns="http://www.w3.org/2000/svg" className="w-12 h-12 text-red-400 mx-auto mb-3" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
          <h3 className="text-red-300 font-display font-bold text-xl mb-2">Connection Error</h3>
          <p className="text-red-200/80">{error}</p>
          <button
            onClick={handleBackToDashboard}
            className="mt-4 text-white/70 hover:text-white underline text-sm"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  // Lobby phase
  if (currentPhase === 'lobby') {
    return (
      <>
        <LobbyScreen
          pin={gameState.session.pin}
          players={gameState.players}
          onStart={startGame}
          onKickPlayer={kickPlayer}
          displayCount={displayCount}
          teamCount={gameState.session.teamCount ?? 0}
          onSetTeams={setTeams}
          onShuffleTeams={shuffleTeams}
          teamNames={gameState.session.teamNames}
          onRenameTeam={renameTeam}
          onMovePlayer={movePlayer}
          teamsLocked={gameState.session.teamsLocked}
          onSetTeamsLocked={setTeamsLocked}
          onBack={handleLobbyBack}
        />
        <Modal
          isOpen={confirmClose}
          onClose={() => setConfirmClose(false)}
          title="Close this game?"
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirmClose(false)}>
                Keep it open
              </Button>
              <Button variant="danger" onClick={closeLobby}>
                Close game
              </Button>
            </>
          }
        >
          <p className="text-gray-300">
            {gameState.players.length} player{gameState.players.length !== 1 ? 's have' : ' has'} already joined.
            Closing the game sends them away and the PIN stops working.
          </p>
        </Modal>
        <ReactionOverlay socket={socket} />
      </>
    );
  }

  // Finished phase
  if (currentPhase === 'finished') {
    return (
      <>
        <FinalResultsScreen
          leaderboard={gameState.leaderboard}
          teams={gameState.teams}
          sessionId={sessionId!}
          onBackToDashboard={handleBackToDashboard}
          shareToken={gameState.session.shareToken}
        />
        <ReactionOverlay socket={socket} />
      </>
    );
  }

  // Active game phases (starting, question, answers, result, leaderboard)
  return (
    <div className="game-bg relative">
      <div className="absolute top-4 right-4 z-50">
        <SoundToggle />
      </div>
      <GamePresentation
        gameState={gameState}
        handlers={{
          onShowAnswers: showAnswers,
          onShowResult: showResult,
          onShowLeaderboard: showLeaderboard,
          onNextQuestion: nextQuestion,
          onEndGame: endGame,
        }}
      />
      <GameControls
        status={gameState.session.status}
        onShowAnswers={showAnswers}
        onShowResult={showResult}
        onShowLeaderboard={showLeaderboard}
        onNextQuestion={nextQuestion}
        onEndGame={endGame}
        isLastQuestion={isLastQuestion}
      />
      <ReactionOverlay socket={socket} />
    </div>
  );
}
