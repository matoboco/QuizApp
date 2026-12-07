import { cn } from '@/lib/utils';

/** The text part of a revealed hint. */
export default function HintBanner({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn('flex justify-center', className)}>
      <p className="inline-flex items-start gap-2 rounded-xl border border-primary-400/60 bg-primary-500/20 px-4 py-2 text-left font-semibold text-primary-200 animate-bounce-in">
        <span aria-hidden="true">💡</span>
        <span>
          <span className="sr-only">Hint: </span>
          {text}
        </span>
      </p>
    </div>
  );
}
