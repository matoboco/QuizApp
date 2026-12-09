import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { SilentSoundProvider, useSound } from '@/context/SoundContext';
import GamePresentation from '@/components/game/host/GamePresentation';
import GameControls from '@/components/game/host/GameControls';
import FinalResultsScreen from '@/components/game/host/FinalResultsScreen';
import PlayerGameView from '@/components/game/player/PlayerGameView';
import SoundToggle from '@/components/ui/SoundToggle';
import {
  isPreviewMessage,
  type PreviewControl,
  type PreviewHostPayload,
  type PreviewMessage,
  type PreviewPlayerPayload,
} from '@/lib/previewSim';

function send(message: PreviewMessage) {
  window.parent.postMessage(message, window.location.origin);
}

/** The host / projector screen, exactly as HostGamePage shows it during a game. */
function HostFrame({ gameState, isLastQuestion }: PreviewHostPayload) {
  const { play } = useSound();
  const status = gameState.session.status;
  const prevStatus = useRef<string | null>(null);

  useEffect(() => {
    const prev = prevStatus.current;
    prevStatus.current = status;
    if (!prev || prev === status) return;
    if (status === 'starting') play('gameStart');
    else if (status === 'question') play('reveal');
    else if (status === 'answers') play('timeUp');
    else if (status === 'finished') play('gameEnd');
  }, [status, play]);

  const control = (action: PreviewControl) => () => send({ source: 'quiz-preview', type: 'control', action });

  if (status === 'finished') {
    return <FinalResultsScreen leaderboard={gameState.leaderboard} teams={gameState.teams} sessionId="" onBackToDashboard={control('exit')} preview />;
  }

  return (
    <div className="game-bg relative">
      <div className="absolute top-4 right-4 z-50">
        <SoundToggle />
      </div>
      <GamePresentation
        gameState={gameState}
        handlers={{
          onShowAnswers: control('show-answers'),
          onShowResult: control('show-result'),
          onShowLeaderboard: control('show-leaderboard'),
          onNextQuestion: control('next-question'),
          onEndGame: control('end-game'),
        }}
      />
      <GameControls
        status={status}
        onShowAnswers={control('show-answers')}
        onShowResult={control('show-result')}
        onShowLeaderboard={control('show-leaderboard')}
        onNextQuestion={control('next-question')}
        onEndGame={control('end-game')}
        isLastQuestion={isLastQuestion}
      />
    </div>
  );
}

/** A player's phone, exactly as PlayerGamePage shows it during a game. */
function PlayerFrame({ playerState, countdown, run }: PreviewPlayerPayload) {
  const [selected, setSelected] = useState<{ run: number; answerId: string | string[] } | null>(null);
  const selectedAnswer = selected?.run === run ? selected.answerId : null;

  const submitAnswer = useCallback(
    (answerId: string | string[]) => {
      setSelected({ run, answerId });
      send({ source: 'quiz-preview', type: 'answer', run, answerId });
    },
    [run],
  );

  return (
    // Only the big screen makes sound; two screens side by side would play everything twice
    <SilentSoundProvider>
      {/* A new key per question run resets the answer widgets when a question is restarted */}
      <PlayerGameView
        key={playerState.status === 'question' ? run : 'between-questions'}
        playerState={playerState}
        countdown={countdown}
        lastResult={playerState.lastResult ?? null}
        selectedAnswer={selectedAnswer}
        submitAnswer={submitAnswer}
        preview
      />
    </SilentSoundProvider>
  );
}

/**
 * One of the two screens embedded in the quiz preview (QuizPreviewPage).
 * Running in an iframe gives each screen its own viewport, so responsive
 * layouts behave as on a real projector / phone. The frame holds no game
 * logic: it renders the state it is sent and reports clicks back.
 */
export default function PreviewFramePage() {
  const { role } = useParams<{ role: string }>();
  const [host, setHost] = useState<PreviewHostPayload | null>(null);
  const [player, setPlayer] = useState<PreviewPlayerPayload | null>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!isPreviewMessage(event) || event.source !== window.parent) return;
      const message = event.data;
      if (message.type !== 'state') return;
      if (message.role === 'host') setHost(message.payload);
      else setPlayer(message.payload);
    };
    window.addEventListener('message', onMessage);
    if (role === 'host' || role === 'player') {
      send({ source: 'quiz-preview', type: 'ready', role });
    }
    return () => window.removeEventListener('message', onMessage);
  }, [role]);

  if (role === 'host' && host) return <HostFrame {...host} />;
  if (role === 'player' && player) return <PlayerFrame {...player} />;
  return <div className="game-bg" />;
}
