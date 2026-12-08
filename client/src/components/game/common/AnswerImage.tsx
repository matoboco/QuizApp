import { cn, resolveImageUrl } from '@/lib/utils';

interface AnswerImageProps {
  url: string;
  /** Optional answer text, shown as a caption over the bottom edge */
  caption?: string;
  className?: string;
}

/**
 * The picture of an image answer. It fills its (relatively positioned) parent
 * inside a thin frame of the answer's colour and is cropped around its centre.
 */
export default function AnswerImage({ url, caption, className }: AnswerImageProps) {
  return (
    <>
      <img
        src={resolveImageUrl(url)}
        alt={caption || 'Answer image'}
        draggable={false}
        className={cn(
          'absolute inset-1.5 w-[calc(100%-0.75rem)] h-[calc(100%-0.75rem)] rounded-lg object-cover object-center bg-black/20',
          className
        )}
      />
      {caption && (
        <span className="absolute inset-x-1.5 bottom-1.5 rounded-b-lg bg-black/65 px-2 py-1 text-center text-sm font-semibold text-white truncate">
          {caption}
        </span>
      )}
    </>
  );
}
