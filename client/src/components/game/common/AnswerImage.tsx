import { cn, resolveImageUrl } from '@/lib/utils';

interface AnswerImageProps {
  url: string;
  /** Optional answer text, shown as a caption over the bottom edge */
  caption?: string;
  className?: string;
}

/**
 * The picture of an image answer, inside a thin frame of the answer's colour.
 * It is always shown whole (never cropped) within its relatively positioned
 * parent; the tiles are shaped to fit the pictures (see answerImageLayout.ts).
 */
export default function AnswerImage({ url, caption, className }: AnswerImageProps) {
  return (
    <>
      <img
        src={resolveImageUrl(url)}
        alt={caption || 'Answer image'}
        draggable={false}
        className={cn(
          'absolute left-1.5 top-1.5 w-[calc(100%-0.75rem)] object-contain object-center bg-black/40',
          // The caption sits below the picture, not over it, so nothing of the picture is hidden
          caption ? 'h-[calc(100%-2.5rem)] rounded-t-lg' : 'h-[calc(100%-0.75rem)] rounded-lg',
          className
        )}
      />
      {caption && (
        <span className="absolute inset-x-1.5 bottom-1.5 h-7 rounded-b-lg bg-black/70 px-2 text-center text-sm font-semibold leading-7 text-white truncate">
          {caption}
        </span>
      )}
    </>
  );
}
