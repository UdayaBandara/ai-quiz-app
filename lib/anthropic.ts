import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { randomUUID } from "node:crypto";

import {
  quizContentSchema,
  type Difficulty,
  type Quiz,
} from "./quiz-schema";

/**
 * Phase 1: talk to the Claude API and turn a subject into a structured quiz.
 *
 * The Anthropic API key is read from the ANTHROPIC_API_KEY environment variable
 * by the SDK. This module is server-only — it must never be imported into a
 * client component, or the key would be bundled for the browser.
 */

// claude-sonnet-4-6: strong quiz quality at a good cost point, and it supports
// structured outputs (output_config.format), which we rely on below.
const MODEL = "claude-sonnet-4-6";

const client = new Anthropic();

// Frozen system prompt — kept byte-stable so prompt caching can kick in. The
// volatile parts (subject, count, difficulty) go in the user turn, after the
// cached prefix. See shared/prompt-caching.md.
const SYSTEM_PROMPT = `You are an expert quiz author. You write accurate, unambiguous multiple-choice questions for learners.

Rules for every question you produce:
- Provide exactly four answer options.
- Exactly one option must be correct. "correctIndex" is the zero-based index (0-3) of that option.
- Make the three incorrect options plausible but clearly wrong to someone who knows the topic. Do not use "All of the above" or "None of the above".
- Keep each option concise and mutually exclusive.
- "explanation" should briefly say why the correct option is right (one or two sentences). Do not reference option letters or numbers, since options may be reordered.
- Write plain text only — no Markdown, no LaTeX, no numbering inside the prompt or options.
- Calibrate difficulty: "easy" tests recall of core facts, "medium" tests understanding and application, "hard" tests deeper reasoning or edge cases.
- Ensure factual accuracy. If the subject is too vague or not a real topic, still produce the best reasonable quiz you can.`;

export type GenerateQuizArgs = {
  subject: string;
  count: number;
  difficulty: Difficulty;
};

export class QuizGenerationError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "QuizGenerationError";
  }
}

/**
 * Generate a quiz for the given subject. Validates the model's output against
 * the Zod schema and retries once if the first attempt doesn't parse cleanly.
 */
export async function generateQuiz({
  subject,
  count,
  difficulty,
}: GenerateQuizArgs): Promise<Quiz> {
  const userPrompt = `Create a quiz with exactly ${count} ${difficulty} multiple-choice questions on the subject: "${subject}".`;

  let lastError: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await client.messages.parse({
        model: MODEL,
        max_tokens: 8000,
        system: [
          {
            type: "text",
            text: SYSTEM_PROMPT,
            cache_control: { type: "ephemeral" },
          },
        ],
        messages: [{ role: "user", content: userPrompt }],
        output_config: { format: zodOutputFormat(quizContentSchema) },
      });

      const parsed = response.parsed_output;
      if (!parsed) {
        lastError = new Error("Model returned no parseable quiz output.");
        continue;
      }

      return {
        id: randomUUID(),
        subject,
        difficulty,
        createdAt: new Date().toISOString(),
        questions: parsed.questions.map((q) => ({
          ...q,
          id: randomUUID(),
        })),
      };
    } catch (err) {
      lastError = err;

      // Don't retry on errors that won't get better on a second attempt.
      if (
        err instanceof Anthropic.AuthenticationError ||
        err instanceof Anthropic.PermissionDeniedError ||
        err instanceof Anthropic.BadRequestError
      ) {
        break;
      }
    }
  }

  throw toQuizGenerationError(lastError);
}

function toQuizGenerationError(err: unknown): QuizGenerationError {
  // Surface the real cause in server logs — the messages below are deliberately
  // vague for end users, so without this a 400/402 (e.g. "credit balance too
  // low") would be invisible to whoever is running the app.
  if (err instanceof Anthropic.APIError) {
    console.error(
      `[generateQuiz] Anthropic API error ${err.status}: ${err.message}`,
    );
  } else {
    console.error("[generateQuiz] Unexpected error:", err);
  }

  if (err instanceof Anthropic.AuthenticationError) {
    return new QuizGenerationError(
      "The quiz service is misconfigured (invalid API key).",
      500,
    );
  }
  if (err instanceof Anthropic.RateLimitError) {
    return new QuizGenerationError(
      "The quiz service is busy right now. Please try again in a moment.",
      429,
    );
  }
  if (
    err instanceof Anthropic.InternalServerError ||
    err instanceof Anthropic.APIError
  ) {
    return new QuizGenerationError(
      "The quiz service had a problem generating your quiz. Please try again.",
      502,
    );
  }
  return new QuizGenerationError(
    "Could not generate a quiz. Please try again.",
    500,
  );
}
