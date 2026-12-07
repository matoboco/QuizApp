import { useRef, useState } from 'react';
import axios from 'axios';
import { uploadImageApi } from '@/api/quiz.api';
import { resolveImageUrl } from '@/lib/utils';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

interface QuestionImageFieldProps {
  imageUrl?: string;
  onChange: (imageUrl: string | undefined) => void;
}

/** Question image: upload a file from the device or paste an external URL. */
export default function QuestionImageField({ imageUrl, onChange }: QuestionImageFieldProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isUploaded = !!imageUrl && imageUrl.startsWith('/api/uploads/');

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Unsupported format. Use PNG, JPEG, GIF or WebP.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('Image is too large (max 5 MB).');
      return;
    }

    setIsUploading(true);
    try {
      onChange(await uploadImageApi(file));
    } catch (err) {
      const message = axios.isAxiosError(err) ? err.response?.data?.error : undefined;
      setError(message || 'Upload failed. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div>
      <label className="block text-sm font-medium text-gray-300 mb-1">
        Image (optional)
      </label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="url"
          value={isUploaded ? '' : imageUrl || ''}
          onChange={(e) => onChange(e.target.value || undefined)}
          placeholder={isUploaded ? 'Uploaded image' : 'https://example.com/image.jpg'}
          disabled={isUploaded}
          className="input flex-1 disabled:opacity-60"
        />
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_TYPES.join(',')}
          className="hidden"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="btn-secondary whitespace-nowrap"
        >
          {isUploading ? 'Uploading…' : imageUrl ? 'Replace image' : 'Upload image'}
        </button>
        {imageUrl && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              onChange(undefined);
            }}
            className="btn-secondary whitespace-nowrap"
          >
            Remove
          </button>
        )}
      </div>
      <p className="mt-1 text-xs text-gray-400">
        Upload a PNG, JPEG, GIF or WebP up to 5 MB, or paste an image URL
      </p>
      {error && <p className="mt-1 text-sm text-red-400">{error}</p>}
      {imageUrl && (
        <div className="mt-2 relative rounded-lg overflow-hidden bg-cyber-surface max-h-48 flex items-center justify-center">
          <img
            key={imageUrl}
            src={resolveImageUrl(imageUrl)}
            alt="Question image"
            className="max-h-48 object-contain"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
            }}
          />
        </div>
      )}
    </div>
  );
}
