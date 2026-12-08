import { z } from 'zod';
import {
  MIN_TIME_LIMIT,
  MAX_TIME_LIMIT,
  MIN_ANSWERS,
  MAX_ANSWERS,
  QUESTION_TYPES,
  MAX_QUESTION_IMAGES,
  supportsAnswerImages,
} from '@shared/types';
import type { QuestionType } from '@shared/types';

// Each image is either an external URL or the path of an image uploaded via /api/uploads
const imageUrlSchema = z
  .string()
  .url('Invalid image URL')
  .or(z.string().regex(/^\/api\/uploads\/[0-9a-f]{32}$/, 'Invalid image URL'));

export const answerInputSchema = z
  .object({
    id: z.string().optional(),
    // The text may be empty when the answer is a picture (it is then the picture's caption)
    text: z.string().max(500, 'Answer text must be at most 500 characters'),
    imageUrl: imageUrlSchema.optional(),
    isCorrect: z.boolean(),
    orderIndex: z.number().int().min(0),
  })
  .refine((a) => a.text.trim().length > 0 || !!a.imageUrl, { message: 'Answer text or image is required' });

const imageUrlsSchema = z
  .array(imageUrlSchema)
  .max(MAX_QUESTION_IMAGES, `A question can have at most ${MAX_QUESTION_IMAGES} images`)
  .optional();

export const questionInputSchema = z.object({
  id: z.string().optional(),
  text: z
    .string()
    .min(1, 'Question text is required'),
  description: z
    .string()
    .max(500, 'Description must be at most 500 characters')
    .optional()
    .or(z.literal('')),
  imageUrls: imageUrlsSchema,
  // Optional hint revealed `hintDelay` seconds into the question (default: half the time limit)
  hintText: z.string().max(300, 'Hint must be at most 300 characters').optional().or(z.literal('')),
  hintImageUrls: imageUrlsSchema,
  hintDelay: z.number().int().min(1, 'Hint delay must be at least 1 second').optional(),
  questionType: z.enum(QUESTION_TYPES as [QuestionType, ...QuestionType[]]).default('multiple-choice'),
  requireAll: z.boolean().default(false),
  timeLimit: z
    .number()
    .int()
    .min(MIN_TIME_LIMIT, `Time limit must be at least ${MIN_TIME_LIMIT} seconds`)
    .max(MAX_TIME_LIMIT, `Time limit must be at most ${MAX_TIME_LIMIT} seconds`),
  points: z
    .number()
    .int()
    .min(100, 'Points must be at least 100')
    .max(2000, 'Points must be at most 2000'),
  orderIndex: z.number().int().min(0),
  answers: z
    .array(answerInputSchema)
    .max(MAX_ANSWERS, `At most ${MAX_ANSWERS} answers are allowed`),
  correctNumber: z.number().optional(),
  tolerance: z.number().positive('Tolerance must be positive').optional(),
}).superRefine((data, ctx) => {
  const { questionType, answers } = data;

  if ((data.imageUrls?.length ?? 0) + (data.hintImageUrls?.length ?? 0) > MAX_QUESTION_IMAGES) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `A question can have at most ${MAX_QUESTION_IMAGES} images including hint images`,
    });
  }
  if (data.hintDelay !== undefined && data.hintDelay >= data.timeLimit) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Hint delay must be shorter than the time limit' });
  }

  if (questionType === 'number-guess') {
    if (data.correctNumber === undefined || data.correctNumber === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Number guess questions require a correct number' });
    }
    if (data.tolerance === undefined || data.tolerance === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Number guess questions require a tolerance' });
    }
    // answers can be empty for number-guess
    return;
  }

  const imageAnswers = answers.filter((a) => a.imageUrl).length;
  if (imageAnswers > 0 && !supportsAnswerImages(questionType)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'This question type does not support image answers' });
  }
  // Image answers are all-or-nothing: a mix of picture and text answers is not allowed
  if (imageAnswers > 0 && imageAnswers < answers.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Either all answers of a question have an image, or none' });
  }

  if (answers.length < MIN_ANSWERS) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `At least ${MIN_ANSWERS} answers are required` });
  }

  switch (questionType) {
    case 'true-false':
      if (answers.length !== 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'True/False questions must have exactly 2 answers' });
      }
      if (answers.filter((a) => a.isCorrect).length !== 1) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'True/False questions must have exactly 1 correct answer' });
      }
      break;

    case 'multiple-choice':
      if (answers.length < 2 || answers.length > 4) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Multiple choice questions must have 2-4 answers' });
      }
      if (answers.filter((a) => a.isCorrect).length !== 1) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Multiple choice questions must have exactly 1 correct answer' });
      }
      break;

    case 'multi-select':
      if (answers.filter((a) => a.isCorrect).length < 1) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Multi-select questions must have at least 1 correct answer' });
      }
      break;

    case 'ordering':
      // For ordering, all answers define the correct order via orderIndex
      // No isCorrect validation needed
      break;
  }
});

export const createQuizSchema = z.object({
  title: z
    .string()
    .min(1, 'Title is required')
    .max(200, 'Title must be at most 200 characters'),
  description: z
    .string()
    .max(1000, 'Description must be at most 1000 characters')
    .optional(),
});

export const updateQuizSchema = z.object({
  title: z
    .string()
    .min(1, 'Title must not be empty')
    .max(200, 'Title must be at most 200 characters')
    .optional(),
  description: z
    .string()
    .max(1000, 'Description must be at most 1000 characters')
    .optional(),
  isPublished: z.boolean().optional(),
  questions: z.array(questionInputSchema).optional(),
});

export type CreateQuizInput = z.infer<typeof createQuizSchema>;
export type UpdateQuizInput = z.infer<typeof updateQuizSchema>;
export type QuestionInput = z.infer<typeof questionInputSchema>;
export type AnswerInput = z.infer<typeof answerInputSchema>;
