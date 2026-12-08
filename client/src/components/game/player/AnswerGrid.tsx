import type { QuestionType } from '@shared/types/quiz';
import AnswerButton from './AnswerButton';
import TrueFalseGrid from './TrueFalseGrid';
import MultiSelectGrid from './MultiSelectGrid';
import OrderingGrid from './OrderingGrid';
import NumberGuessInput from './NumberGuessInput';
import { ANSWER_COLORS, ANSWER_SHAPES } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { answerTileStyle, useAnswerImageAspect } from '@/lib/answerImageLayout';

interface AnswerOption {
  id: string;
  text: string;
  imageUrl?: string;
  orderIndex: number;
}

interface AnswerGridProps {
  answers: AnswerOption[];
  questionType?: QuestionType;
  requireAll?: boolean;
  onSelect: (answerId: string | string[]) => void;
  selectedId?: string | string[];
  disabled: boolean;
}

export default function AnswerGrid({
  answers,
  questionType = 'multiple-choice',
  requireAll = false,
  onSelect,
  selectedId,
  disabled,
}: AnswerGridProps) {
  // Picture answers: tiles take the shape of the pictures, two per row
  const withImages = answers.some((a) => a.imageUrl);
  const aspect = useAnswerImageAspect(answers.map((a) => a.imageUrl));
  const tileStyle = answerTileStyle(aspect, 2, answers.length <= 2 ? '44vh' : '26vh');
  switch (questionType) {
    case 'true-false':
      return (
        <TrueFalseGrid
          answers={answers}
          onSelect={(id) => onSelect(id)}
          selectedId={typeof selectedId === 'string' ? selectedId : undefined}
          disabled={disabled}
        />
      );

    case 'multi-select':
      return (
        <MultiSelectGrid
          answers={answers}
          requireAll={requireAll}
          onSubmit={(ids) => onSelect(ids)}
          submitted={selectedId !== undefined && selectedId !== null}
          disabled={disabled}
        />
      );

    case 'ordering':
      return (
        <OrderingGrid
          answers={answers}
          onSubmit={(ids) => onSelect(ids)}
          submitted={selectedId !== undefined && selectedId !== null}
          disabled={disabled}
        />
      );

    case 'number-guess':
      return (
        <NumberGuessInput
          onSubmit={(value) => onSelect(value)}
          submitted={selectedId !== undefined && selectedId !== null}
          disabled={disabled}
        />
      );

    case 'multiple-choice':
    default: {
      // Sort answers by orderIndex to ensure consistent order
      const sorted = [...answers].sort((a, b) => a.orderIndex - b.orderIndex);
      const singleSelectedId = typeof selectedId === 'string' ? selectedId : undefined;

      return (
        <div
          className={cn(
            'w-full p-3 md:p-4',
            // Picture answers always sit side by side, so they stay comparable on a phone
            withImages ? 'flex flex-wrap justify-center content-start gap-3' : 'grid gap-3 md:gap-4 h-full grid-cols-1 sm:grid-cols-2'
          )}
        >
          {sorted.map((answer, index) => (
            <AnswerButton
              key={answer.id}
              text={answer.text}
              imageUrl={answer.imageUrl}
              tileStyle={tileStyle}
              color={ANSWER_COLORS[index % ANSWER_COLORS.length]}
              shape={ANSWER_SHAPES[index % ANSWER_SHAPES.length]}
              isSelected={singleSelectedId === answer.id}
              isDisabled={disabled || singleSelectedId !== undefined}
              onClick={() => onSelect(answer.id)}
              index={index}
            />
          ))}
        </div>
      );
    }
  }
}
