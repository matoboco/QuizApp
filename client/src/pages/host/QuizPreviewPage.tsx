import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Quiz } from '@shared/types/quiz';
import { getPublicQuizApi, getQuizApi } from '@/api/quiz.api';
import { useQuizPreview } from '@/hooks/useQuizPreview';
import { isPreviewMessage, sortedQuestions, type PreviewMessage, type PreviewRole } from '@/lib/previewSim';
import { cn } from '@/lib/utils';
import { MIN_TEAMS, MAX_TEAMS } from '@shared/types/teams';
import LoadingSpinner from '@/components/common/LoadingSpinner';

type View = 'both' | 'host' | 'player';

const FRAME_BASE = `${import.meta.env.BASE_URL.replace(/\/+$/, '')}/preview-frame`;

const PHASE_LABELS: Record<string, string> = {
  starting: 'Get ready',
  question: 'Question',
  answers: 'Answers collected',
  result: 'Results',
  leaderboard: 'Leaderboard',
  finished: 'Final results',
};

function Preview({ quiz, onExit }: { quiz: Quiz; onExit: () => void }) {
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [view, setView] = useState<View>(() => (window.innerWidth >= 1024 ? 'both' : 'player'));
  const [teamCount, setTeamCount] = useState(0);
  const { sim, total, hostPayload, playerPayload, control, answer, restart, jumpTo } = useQuizPreview(quiz, autoAdvance, teamCount);
  const questions = sortedQuestions(quiz);

  const hostFrame = useRef<HTMLIFrameElement>(null);
  const playerFrame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState<Record<PreviewRole, boolean>>({ host: false, player: false });

  // Latest handlers for the message listener, which is registered once
  const handlers = useRef({ control, answer, onExit });
  handlers.current = { control, answer, onExit };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!isPreviewMessage(event)) return;
      const fromHost = event.source === hostFrame.current?.contentWindow;
      const fromPlayer = event.source === playerFrame.current?.contentWindow;
      if (!fromHost && !fromPlayer) return;

      const message = event.data;
      if (message.type === 'ready') {
        setReady((r) => ({ ...r, [fromHost ? 'host' : 'player']: true }));
      } else if (message.type === 'control' && fromHost) {
        if (message.action === 'exit') handlers.current.onExit();
        else handlers.current.control(message.action);
      } else if (message.type === 'answer' && fromPlayer) {
        handlers.current.answer(message.run, message.answerId);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Push every new state to the screens
  useEffect(() => {
    if (!ready.host) return;
    const message: PreviewMessage = { source: 'quiz-preview', type: 'state', role: 'host', payload: hostPayload };
    hostFrame.current?.contentWindow?.postMessage(message, window.location.origin);
  }, [ready.host, hostPayload]);

  useEffect(() => {
    if (!ready.player) return;
    const message: PreviewMessage = { source: 'quiz-preview', type: 'state', role: 'player', payload: playerPayload };
    playerFrame.current?.contentWindow?.postMessage(message, window.location.origin);
  }, [ready.player, playerPayload]);

  const showHost = view !== 'player';
  const showPlayer = view !== 'host';

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-gray-950">
      {/* Toolbar */}
      <div className="flex-shrink-0 flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 bg-black/60 border-b border-white/10 text-sm text-white">
        <button onClick={onExit} className="rounded-lg px-2 py-1 font-semibold hover:bg-white/10" title="Close preview">
          ← Back
        </button>
        <div className="min-w-0 flex-1 truncate">
          <span className="mr-2 rounded bg-primary-500 px-1.5 py-0.5 text-xs font-bold uppercase text-gray-900">Preview</span>
          <span className="hidden font-semibold md:inline">{quiz.title}</span>
          <span className="ml-2 text-white/60">
            {PHASE_LABELS[sim.status]}
            {sim.index >= 0 && sim.status !== 'finished' ? ` · ${sim.index + 1}/${total}` : ''}
          </span>
        </div>

        <label className="flex items-center gap-1.5">
          <span className="hidden text-white/60 sm:inline">Go to</span>
          <select
            value={sim.status === 'finished' || sim.index < 0 ? '' : sim.index}
            onChange={(e) => e.target.value !== '' && jumpTo(Number(e.target.value))}
            className="max-w-[14rem] rounded-lg border border-white/20 bg-gray-900 px-2 py-1 text-white"
          >
            <option value="" disabled>
              question…
            </option>
            {questions.map((q, i) => (
              <option key={q.id} value={i}>
                {i + 1}. {q.text.length > 40 ? `${q.text.slice(0, 40)}…` : q.text}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-1.5 cursor-pointer" title="Move on after each question automatically, as a real game does">
          <input type="checkbox" checked={autoAdvance} onChange={(e) => setAutoAdvance(e.target.checked)} />
          Auto-advance
        </label>

        <label className="flex items-center gap-1.5" title="Show the game as played in teams">
          <span className="text-white/60">Teams</span>
          <select
            value={teamCount}
            onChange={(e) => setTeamCount(Number(e.target.value))}
            aria-label="Number of teams"
            className="rounded-lg border border-white/20 bg-gray-900 px-2 py-1 text-white"
          >
            <option value={0}>Off</option>
            {Array.from({ length: MAX_TEAMS - MIN_TEAMS + 1 }, (_, i) => MIN_TEAMS + i).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>

        <button onClick={restart} className="rounded-lg border border-white/20 px-2 py-1 font-semibold hover:bg-white/10">
          Restart
        </button>

        <div className="inline-flex overflow-hidden rounded-lg border border-white/20">
          {([
            ['both', 'Both'],
            ['host', 'Big screen'],
            ['player', 'Phone'],
          ] as [View, string][]).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setView(value)}
              className={cn(
                'px-2 py-1 font-semibold',
                value === 'both' && 'hidden lg:block',
                view === value ? 'bg-white text-gray-900' : 'hover:bg-white/10',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* The two screens. Both stay mounted so switching the view does not restart them. */}
      <div className="flex-1 min-h-0 flex">
        <div className={cn('min-w-0 flex-1', !showHost && 'hidden')}>
          <iframe ref={hostFrame} src={`${FRAME_BASE}/host`} title="Host screen preview" className="h-full w-full border-0" />
        </div>
        <div
          className={cn(
            'flex items-center justify-center p-3',
            showHost ? 'flex-shrink-0 border-l border-white/10 bg-black/40' : 'flex-1',
            !showPlayer && 'hidden',
          )}
        >
          <div className="h-full max-h-[780px] w-[375px] max-w-full overflow-hidden rounded-[2rem] border-[6px] border-gray-800 bg-black shadow-2xl">
            <iframe ref={playerFrame} src={`${FRAME_BASE}/player`} title="Player phone preview" className="h-full w-full border-0" />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * A realistic dry run of a quiz without starting a game: the big screen and a
 * player's phone side by side, driven by a simulated game with made-up
 * players. Nothing is saved and nobody can join.
 */
export default function QuizPreviewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Own quiz first; a published quiz of somebody else can be previewed too
    getQuizApi(id!)
      .catch(() => getPublicQuizApi(id!))
      .then((data) => !cancelled && setQuiz(data))
      .catch((err) => !cancelled && setError(err.response?.data?.error || err.message || 'Failed to load quiz'));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const exit = () => (window.history.length > 1 ? navigate(-1) : navigate('/dashboard'));

  if (error || (quiz && quiz.questions.length === 0)) {
    return (
      <div className="game-bg flex flex-col items-center justify-center px-6 text-center">
        <p className="text-white font-display font-bold text-xl">{error ?? 'This quiz has no questions to preview yet.'}</p>
        <button onClick={exit} className="mt-4 text-white/80 underline hover:text-white">
          Back
        </button>
      </div>
    );
  }

  if (!quiz) {
    return (
      <div className="game-bg flex items-center justify-center">
        <LoadingSpinner size="lg" className="text-white" />
      </div>
    );
  }

  return <Preview quiz={quiz} onExit={exit} />;
}
