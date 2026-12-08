import { useEffect } from 'react';
import type { Question } from '@shared/types/quiz';
import { ANSWER_COLORS, ANSWER_SHAPES } from '@/lib/constants';
import { cn, isLightColor, resolveImageUrl } from '@/lib/utils';
import AnswerImage from '@/components/game/common/AnswerImage';
import { answerTileStyle, useAnswerImageAspect } from '@/lib/answerImageLayout';
import QuestionImages, { preloadImages } from '@/components/game/common/QuestionImages';
import HintBanner from '@/components/game/common/HintBanner';
import CountdownTimer from './CountdownTimer';

interface QuestionPhaseProps {
  question: Question;
  questionIndex: number;
  totalQuestions: number;
  timeLimit: number;
  questionStartedAt: number;
  /** Whether the question's hint (text and extra images) is shown already */
  hintRevealed?: boolean;
}

const QUESTION_TYPE_LABELS: Record<string, string> = {
  'multiple-choice': 'Multiple Choice',
  'true-false': 'True / False',
  'multi-select': 'Multi Select',
  'ordering': 'Ordering',
  'number-guess': 'Number Guess',
};

function ShapeIcon({ shape, className }: { shape: string; className?: string }) {
  const cls = className || 'w-6 h-6';
  switch (shape) {
    case 'triangle':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2L2 22h20L12 2z" />
        </svg>
      );
    case 'diamond':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 1L1 12l11 11 11-11L12 1z" />
        </svg>
      );
    case 'circle':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="12" r="10" />
        </svg>
      );
    case 'square':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="currentColor">
          <rect x="2" y="2" width="20" height="20" rx="2" />
        </svg>
      );
    case 'hexagon':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="currentColor">
          <polygon points="12,1 22,6.5 22,17.5 12,23 2,17.5 2,6.5" />
        </svg>
      );
    case 'star':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="currentColor">
          <polygon points="12,1 15,9 23.5,9 17,14.5 19,23 12,18 5,23 7,14.5 0.5,9 9,9" />
        </svg>
      );
    case 'pentagon':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="currentColor">
          <polygon points="12,1 23,9 19,22 5,22 1,9" />
        </svg>
      );
    case 'heart':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12,21.6 C8.4,18 1.2,13.2 1.2,7.8 A5.4,5.4,0,0,1,12,6 A5.4,5.4,0,0,1,22.8,7.8 C22.8,13.2 15.6,18 12,21.6Z" />
        </svg>
      );
    default:
      return null;
  }
}

export default function QuestionPhase({
  question,
  questionIndex,
  totalQuestions,
  timeLimit,
  questionStartedAt,
  hintRevealed = false,
}: QuestionPhaseProps) {
  const imageUrls = [...(question.imageUrls ?? []), ...(hintRevealed ? question.hintImageUrls ?? [] : [])];

  // The host screen knows the hint from the start, so fetch its images before they are revealed
  useEffect(() => {
    preloadImages(question.hintImageUrls ?? []);
  }, [question.hintImageUrls]);
  const sortedAnswers = [...question.answers].sort((a, b) => a.orderIndex - b.orderIndex);
  const questionType = question.questionType || 'multiple-choice';
  const isOrdering = questionType === 'ordering';

  // Dynamic grid: 2x2 for 4 answers, 2x1 for 2, flexible for more
  const gridCols = sortedAnswers.length <= 2 ? 'grid-cols-1' : 'grid-cols-2';
  const gridRows = sortedAnswers.length <= 2 ? 'grid-rows-2' : sortedAnswers.length <= 4 ? 'grid-rows-2' : '';

  // Picture answers: tiles shaped like the pictures (shown whole), up to four per row.
  // They are shorter when the question's own images or a second row share the screen.
  const withImages = sortedAnswers.some((a) => a.imageUrl);
  const answerAspect = useAnswerImageAspect(sortedAnswers.map((a) => a.imageUrl));
  // Four wide pictures with the screen to themselves are larger as 2x2 than as one thin row
  const twoByTwo = sortedAnswers.length === 4 && imageUrls.length === 0 && answerAspect >= 1.2;
  const tilesPerRow = twoByTwo ? 2 : Math.min(sortedAnswers.length, 4);
  const tileMaxHeight = imageUrls.length > 0 ? '24vh' : twoByTwo || sortedAnswers.length > 4 ? '27vh' : '46vh';
  const tileStyle = answerTileStyle(answerAspect, tilesPerRow, tileMaxHeight);

  return (
    <div className="flex flex-col h-full">
      {/* Top bar: question number + type badge + timer */}
      <div className="flex-shrink-0 flex items-center justify-between px-6 pt-4 pb-2">
        <div className="flex items-center gap-3">
          <div className="text-white/70 font-display font-semibold text-lg">
            Question {questionIndex + 1} of {totalQuestions}
          </div>
          <span className="px-2 py-0.5 rounded-full bg-white/15 text-white/80 text-xs font-semibold">
            {QUESTION_TYPE_LABELS[questionType] || questionType}
          </span>
        </div>
        <CountdownTimer
          timeLimit={timeLimit}
          startedAt={questionStartedAt}
        />
      </div>

      {/* Question text */}
      <div className="flex-shrink-0 px-6 py-6">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-white font-display font-bold text-3xl md:text-4xl lg:text-5xl text-center text-shadow-lg leading-tight">
            {question.text}
          </h2>
          {question.description && (
            <p className="mt-3 text-white/80 text-lg md:text-xl text-center font-medium">
              {question.description}
            </p>
          )}
          {hintRevealed && question.hintText && (
            <HintBanner text={question.hintText} className="mt-3 text-lg md:text-xl" />
          )}
          {imageUrls.length > 0 && (
            <QuestionImages urls={imageUrls} maxHeight="clamp(12rem, 36vh, 30rem)" className="mt-4" />
          )}
        </div>
      </div>

      {/* Answer options */}
      <div className="flex-1 px-4 pb-4">
        {isOrdering ? (
          /* Ordering: vertical list with numbered positions */
          <div className="max-w-3xl mx-auto flex flex-col gap-3">
            {sortedAnswers.map((answer, idx) => {
              const color = ANSWER_COLORS[idx % ANSWER_COLORS.length];
              const light = isLightColor(color);
              return (
                <div
                  key={answer.id}
                  className="rounded-xl flex items-center gap-4 px-6 py-4 shadow-lg animate-slide-up"
                  style={{
                    backgroundColor: color,
                    animationDelay: `${idx * 0.1}s`,
                    animationFillMode: 'both',
                  }}
                >
                  <div className={cn('w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg flex-shrink-0', light ? 'bg-gray-900/15 text-gray-900' : 'bg-white/20 text-white')}>
                    {idx + 1}
                  </div>
                  {answer.imageUrl && (
                    <img
                      src={resolveImageUrl(answer.imageUrl)}
                      alt={answer.text || 'Answer image'}
                      className="h-24 flex-shrink-0 rounded-lg object-contain object-center bg-black/40"
                      style={{ aspectRatio: answerAspect.toFixed(4) }}
                    />
                  )}
                  <span className={cn('font-bold text-lg md:text-xl lg:text-2xl leading-snug', light ? 'text-gray-900' : 'text-white')}>
                    {answer.text}
                  </span>
                </div>
              );
            })}
          </div>
        ) : withImages ? (
          /* Picture answers: framed tiles in the answer's colour */
          <div className="max-w-6xl mx-auto flex flex-wrap justify-center content-start gap-3 pb-20">
            {sortedAnswers.map((answer, idx) => {
              const color = ANSWER_COLORS[idx % ANSWER_COLORS.length];
              const shape = ANSWER_SHAPES[idx % ANSWER_SHAPES.length];
              const light = isLightColor(color);

              return (
                <div
                  key={answer.id}
                  className="relative overflow-hidden rounded-xl shadow-lg animate-slide-up"
                  style={{
                    ...tileStyle,
                    backgroundColor: color,
                    animationDelay: `${idx * 0.1}s`,
                    animationFillMode: 'both',
                  }}
                >
                  {answer.imageUrl && <AnswerImage url={answer.imageUrl} caption={answer.text} />}
                  <span className="absolute top-0 left-0 rounded-br-xl p-2" style={{ backgroundColor: color }}>
                    <ShapeIcon shape={shape} className={cn('w-7 h-7', light ? 'text-gray-900/70' : 'text-white/90')} />
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          /* Standard grid for MC, T/F, Multi-select */
          <div className={`max-w-5xl mx-auto h-full grid ${gridCols} ${gridRows} gap-3`}>
            {sortedAnswers.map((answer, idx) => {
              const color = ANSWER_COLORS[idx % ANSWER_COLORS.length];
              const shape = ANSWER_SHAPES[idx % ANSWER_SHAPES.length];
              const light = isLightColor(color);

              return (
                <div
                  key={answer.id}
                  className="rounded-xl flex items-center gap-4 px-6 py-4 shadow-lg animate-slide-up"
                  style={{
                    backgroundColor: color,
                    animationDelay: `${idx * 0.1}s`,
                    animationFillMode: 'both',
                  }}
                >
                  <ShapeIcon shape={shape} className={cn('w-8 h-8 flex-shrink-0', light ? 'text-gray-900/70' : 'text-white/80')} />
                  <span className={cn('font-bold text-lg md:text-xl lg:text-2xl leading-snug', light ? 'text-gray-900' : 'text-white')}>
                    {answer.text}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
