import { z } from "zod";

/**
 * Shared quiz types + validation schema.
 *
 * This file is intentionally free of any server-only imports (no Anthropic SDK,
 * no node:crypto) so it can be imported from both the API route and client
 * components.
 *
 * The data model is deliberately format-agnostic via the `type` discriminator on
 * a question, so later phases can add new question kinds (true/false, short
 * answer) without breaking storage.
 */

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const MIN_QUESTIONS = 3;
export const MAX_QUESTIONS = 20;

/** A single multiple-choice question as produced by the model. */
export const questionSchema = z.object({
  type: z.literal("mcq"),
  prompt: z.string().describe("The question text."),
  options: z
    .array(z.string())
    .length(4)
    .describe("Exactly four answer options."),
  correctIndex: z
    .number()
    .int()
    .min(0)
    .max(3)
    .describe("Zero-based index (0-3) of the correct option."),
  explanation: z
    .string()
    .describe("A short explanation of why the correct option is right."),
});

/** The raw shape we ask the model to return. */
export const quizContentSchema = z.object({
  questions: z.array(questionSchema).min(MIN_QUESTIONS).max(MAX_QUESTIONS),
});

export type GeneratedQuestion = z.infer<typeof questionSchema>;

/** A question after we attach a stable client-side id. */
export type Question = GeneratedQuestion & { id: string };

/** A fully-formed quiz returned by the API. */
export type Quiz = {
  id: string;
  subject: string;
  difficulty: Difficulty;
  createdAt: string;
  questions: Question[];
};

/** Request body accepted by POST /api/generate-quiz. */
export const generateQuizRequestSchema = z.object({
  subject: z.string().trim().min(1).max(200),
  count: z.coerce
    .number()
    .int()
    .min(MIN_QUESTIONS)
    .max(MAX_QUESTIONS)
    .default(5),
  difficulty: z.enum(DIFFICULTIES).default("medium"),
});

export type GenerateQuizRequest = z.infer<typeof generateQuizRequestSchema>;
