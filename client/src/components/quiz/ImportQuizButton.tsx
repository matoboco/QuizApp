import React, { useRef, useState } from 'react';
import Button from '@/components/common/Button';
import Modal from '@/components/common/Modal';
import type { ParsedQuiz, ParseError } from '@/lib/quizTxt';
import { importQuizFile, discardUploadedImages, type ImportProgress } from '@/lib/quizArchive';

interface ImportQuizButtonProps {
  /** Saves the parsed quiz; resolves to false if saving failed. */
  onImport: (data: ParsedQuiz) => Promise<boolean>;
}

export default function ImportQuizButton({ onImport }: ImportQuizButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<ParseError[]>([]);
  const [showErrors, setShowErrors] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);

  const handleClick = () => {
    inputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input so the same file can be selected again
    e.target.value = '';

    setIsImporting(true);
    setProgress(null);
    try {
      const result = await importQuizFile(file, setProgress);
      if (!result.ok) {
        setErrors(result.errors);
        setShowErrors(true);
        return;
      }

      const saved = await onImport(result.data);
      if (!saved) {
        // The quiz was not created, so its uploaded images are of no use.
        await discardUploadedImages(result.uploadedImages);
      }
    } catch (err: any) {
      setErrors([{ line: 0, message: err?.message || 'Failed to read the file' }]);
      setShowErrors(true);
    } finally {
      setIsImporting(false);
      setProgress(null);
    }
  };

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={handleClick}
        isLoading={isImporting}
        className="flex items-center gap-1.5"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-4 w-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
          />
        </svg>
        {progress && progress.total > 0
          ? `Uploading images ${progress.uploaded}/${progress.total}`
          : 'Import'}
      </Button>

      <input
        ref={inputRef}
        type="file"
        accept=".quiz.txt,.txt,.zip"
        className="hidden"
        onChange={handleFileChange}
      />

      <Modal
        isOpen={showErrors}
        onClose={() => setShowErrors(false)}
        title="Import errors"
        footer={
          <Button variant="secondary" size="sm" onClick={() => setShowErrors(false)}>
            Close
          </Button>
        }
      >
        <p className="mb-3 text-sm text-gray-400">
          The file could not be imported due to the following errors:
        </p>
        <ul className="max-h-60 overflow-y-auto space-y-1">
          {errors.map((err, i) => (
            <li key={i} className="text-sm">
              {err.line > 0 && (
                <>
                  <span className="font-mono text-red-400">Line {err.line}:</span>{' '}
                </>
              )}
              <span className="text-gray-300">{err.message}</span>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
