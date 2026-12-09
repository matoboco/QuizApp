import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Quiz } from '@shared/types/quiz';
import { effectiveHintDelay, hasHint } from '@shared/types/quiz';
import {
  PHASE_MS,
  PREVIEW_PLAYER_ID,
  beginQuestion,
  botAnswer,
  botAnswerTimes,
  createSim,
  endGame,
  hostStateOf,
  nextQuestion,
  playerStateOf,
  recordAnswer,
  showAnswers,
  showLeaderboard,
  showResult,
  sortedQuestions,
  type PreviewControl,
  type PreviewHostPayload,
  type PreviewPlayerPayload,
  type SimState,
} from '@/lib/previewSim';

/**
 * Runs a simulated game of `quiz` in the browser. `autoAdvance` moves through
 * the phases after a question by itself, as a real game does; without it
 * they wait for the host controls. `teamCount` shows the game as played in
 * that many teams (0 = no teams).
 */
export function useQuizPreview(quiz: Quiz, autoAdvance: boolean, teamCount = 0) {
  const questions = useMemo(() => sortedQuestions(quiz), [quiz]);
  const total = questions.length;
  const [sim, setSim] = useState<SimState>(() => createSim());
  const [countdown, setCountdown] = useState<number | null>(null);

  const simRef = useRef(sim);
  simRef.current = sim;

  // Timers of the current phase
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const after = (ms: number, step: (s: SimState) => SimState) => {
      const { run, status } = sim;
      // Ignore a timer whose phase has been left by hand in the meantime
      timers.push(setTimeout(() => setSim((s) => (s.run === run && s.status === status ? step(s) : s)), ms));
    };

    switch (sim.status) {
      case 'starting':
        after(PHASE_MS.starting, (s) => nextQuestion(s, total));
        break;

      case 'question': {
        const question = questions[sim.index];
        const startedAt = sim.startedAt ?? Date.now();
        if (!question) break;

        after(question.timeLimit * 1000, showAnswers);
        if (hasHint(question)) {
          after(effectiveHintDelay(question) * 1000, (s) => ({ ...s, hintRevealed: true }));
        }
        for (const { bot, delay } of botAnswerTimes(sim, question)) {
          const answer = botAnswer(question, bot.skill);
          after(delay, (s) => recordAnswer(s, question, bot.id, answer, delay));
        }

        const tick = () => setCountdown(Math.max(0, Math.ceil(question.timeLimit - (Date.now() - startedAt) / 1000)));
        tick();
        const interval = setInterval(tick, 250);
        return () => {
          clearInterval(interval);
          timers.forEach(clearTimeout);
        };
      }

      case 'answers':
        if (autoAdvance) after(PHASE_MS.answers, showResult);
        break;
      case 'result':
        if (autoAdvance) after(PHASE_MS.result, showLeaderboard);
        break;
      case 'leaderboard':
        if (autoAdvance) after(PHASE_MS.leaderboard, (s) => nextQuestion(s, total));
        break;
    }
    return () => timers.forEach(clearTimeout);
    // Only a new phase or question (re)starts the timers; answers arriving must not
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim.status, sim.index, sim.run, autoAdvance, questions, total]);

  const restart = useCallback(() => setSim((s) => createSim(s.run + 1)), []);

  const jumpTo = useCallback(
    (index: number) => setSim((s) => (index >= 0 && index < total ? beginQuestion(s.status === 'finished' ? createSim(s.run) : s, index) : s)),
    [total],
  );

  const control = useCallback(
    (action: PreviewControl) => {
      switch (action) {
        case 'show-answers': return setSim(showAnswers);
        case 'show-result': return setSim(showResult);
        case 'show-leaderboard': return setSim(showLeaderboard);
        case 'next-question': return setSim((s) => nextQuestion(s, total));
        case 'end-game': return setSim(endGame);
        case 'restart': return restart();
      }
    },
    [restart, total],
  );

  /** The previewing person's own answer; `run` guards against an answer to a question that was left. */
  const answer = useCallback(
    (run: number, answerId: string | string[]) => {
      const current = simRef.current;
      const question = questions[current.index];
      if (!question || current.run !== run) return;
      const timeTaken = Date.now() - (current.startedAt ?? Date.now());
      setSim((s) => (s.run === run ? recordAnswer(s, question, PREVIEW_PLAYER_ID, answerId, timeTaken) : s));
    },
    [questions],
  );

  const hostPayload: PreviewHostPayload = useMemo(
    () => ({ gameState: hostStateOf(sim, quiz, questions, teamCount), isLastQuestion: sim.index >= total - 1 }),
    [sim, quiz, questions, total, teamCount],
  );
  const playerPayload: PreviewPlayerPayload = useMemo(
    () => ({ playerState: playerStateOf(sim, questions, teamCount), countdown: sim.status === 'question' ? countdown : null, run: sim.run }),
    [sim, questions, countdown, teamCount],
  );

  return { sim, total, hostPayload, playerPayload, control, answer, restart, jumpTo };
}
