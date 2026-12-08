import { useRef, useState } from 'react';
import axios from 'axios';
import { MAX_QUESTION_IMAGES } from '@shared/types/quiz';
import { uploadImageApi } from '@/api/quiz.api';
import { looksLikeHeic, optimizeImage } from '@/lib/imageOptimize';
import { resolveImageUrl } from '@/lib/utils';
import QuestionImages from '@/components/game/common/QuestionImages';

// Limit for the original file; photos are shrunk before upload (the server accepts up to 5 MB).
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
// HEIC/HEIF photos are converted in the browser; listed by extension too because their MIME type is often empty.
const FILE_INPUT_ACCEPT = [...ACCEPTED_TYPES, 'image/heic', 'image/heif', '.heic', '.heif'].join(',');

interface QuestionImageFieldProps {
  label: string;
  imageUrls: string[];
  /** How many images this field may hold (the question's limit minus images used elsewhere). */
  maxImages: number;
  onChange: (imageUrls: string[]) => void;
  /** Images to show in the layout preview (defaults to this field's images). */
  previewUrls?: string[];
  previewLabel?: string;
}

/** A list of question images: upload files from the device or add external URLs. */
export default function QuestionImageField({
  label,
  imageUrls,
  maxImages,
  onChange,
  previewUrls = imageUrls,
  previewLabel = 'Preview of the in-game layout',
}: QuestionImageFieldProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [urlInput, setUrlInput] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Uploads finish later, so they must append to the list as it is by then.
  const latestUrls = useRef(imageUrls);
  latestUrls.current = imageUrls;

  const freeSlots = maxImages - imageUrls.length;

  const handleFiles = async (selected: File[]) => {
    if (selected.length === 0) return;
    setError(null);

    const files = selected.slice(0, freeSlots);
    const problems: string[] = [];
    if (selected.length > files.length) {
      problems.push(`Only ${MAX_QUESTION_IMAGES} images per question are allowed (including hint images); the extra files were skipped.`);
    }

    setIsUploading(true);
    const uploaded: string[] = [];
    for (const file of files) {
      if (!ACCEPTED_TYPES.includes(file.type) && !looksLikeHeic(file)) {
        problems.push(`${file.name}: unsupported format (use PNG, JPEG, GIF, WebP or HEIC).`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        problems.push(`${file.name}: too large (max 25 MB).`);
        continue;
      }
      try {
        uploaded.push(await uploadImageApi(await optimizeImage(file)));
      } catch (err) {
        const message = axios.isAxiosError(err) ? err.response?.data?.error : (err as Error)?.message;
        problems.push(`${file.name}: ${message || 'upload failed'}`);
      }
    }
    setIsUploading(false);

    if (uploaded.length > 0) {
      onChange([...latestUrls.current, ...uploaded].slice(0, maxImages));
    }
    if (problems.length > 0) {
      setError(problems.join(' '));
    }
  };

  const handleAddUrl = () => {
    const url = urlInput.trim();
    if (!url) return;
    if (!/^https?:\/\/\S+$/i.test(url)) {
      setError('Enter a valid image URL starting with http:// or https://');
      return;
    }
    setError(null);
    setUrlInput('');
    onChange([...imageUrls, url]);
  };

  const move = (index: number, delta: number) => {
    const next = [...imageUrls];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    onChange(next);
  };

  return (
    <div>
      <label className="block text-sm font-medium text-gray-300 mb-1">
        {label}
      </label>

      {imageUrls.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {imageUrls.map((url, i) => (
            <li
              key={`${url}-${i}`}
              className="flex items-center gap-1 rounded-lg bg-cyber-surface p-1 pr-2 border border-primary-500/20"
            >
              <span className="w-5 text-center text-xs font-bold text-gray-300">{i + 1}</span>
              <img src={resolveImageUrl(url)} alt="" className="h-12 w-12 rounded object-cover object-center bg-black/20" />
              <button
                type="button"
                onClick={() => move(i, -1)}
                disabled={i === 0}
                title="Move earlier"
                className="px-1 text-gray-300 hover:text-white disabled:opacity-30"
              >
                ←
              </button>
              <button
                type="button"
                onClick={() => move(i, 1)}
                disabled={i === imageUrls.length - 1}
                title="Move later"
                className="px-1 text-gray-300 hover:text-white disabled:opacity-30"
              >
                →
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  onChange(imageUrls.filter((_, index) => index !== i));
                }}
                title="Remove image"
                className="px-1 text-gray-300 hover:text-red-400"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      {freeSlots > 0 && (
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={FILE_INPUT_ACCEPT}
            className="hidden"
            onChange={(e) => {
              void handleFiles(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="btn-secondary whitespace-nowrap"
          >
            {isUploading ? 'Uploading…' : 'Upload images'}
          </button>
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddUrl();
              }
            }}
            placeholder="or paste https://example.com/image.jpg"
            className="input flex-1"
          />
          <button
            type="button"
            onClick={handleAddUrl}
            disabled={!urlInput.trim()}
            className="btn-secondary whitespace-nowrap"
          >
            Add URL
          </button>
        </div>
      )}
      <p className="mt-1 text-xs text-gray-400">
        {freeSlots > 0
          ? 'PNG, JPEG, GIF, WebP or HEIC. Large photos are shrunk before upload; images are cropped around their centre to fit the layout.'
          : `The question already has ${MAX_QUESTION_IMAGES} images (question and hint together).`}
      </p>
      {error && <p className="mt-1 text-sm text-red-400">{error}</p>}

      {imageUrls.length > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-xs text-gray-400">{previewLabel}</p>
          <QuestionImages urls={previewUrls} maxHeight="14rem" />
        </div>
      )}
    </div>
  );
}
