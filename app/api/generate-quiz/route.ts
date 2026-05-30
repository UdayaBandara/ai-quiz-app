import { NextResponse } from "next/server";

import {
  generateQuiz,
  QuizGenerationError,
} from "@/lib/anthropic";
import { generateQuizRequestSchema } from "@/lib/quiz-schema";

/**
 * POST /api/generate-quiz
 *
 * Body: { subject: string, count?: number, difficulty?: "easy"|"medium"|"hard" }
 * Returns: { quiz: Quiz }
 *
 * Runs server-side only so the Anthropic API key never reaches the browser.
 */

// The Anthropic SDK needs the Node.js runtime (not Edge).
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: "The quiz service is not configured. Missing API key." },
      { status: 500 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  const parsed = generateQuizRequestSchema.safeParse(body);
  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ?? "Invalid request parameters.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    const quiz = await generateQuiz(parsed.data);
    return NextResponse.json({ quiz });
  } catch (err) {
    if (err instanceof QuizGenerationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Unexpected error generating quiz:", err);
    return NextResponse.json(
      { error: "Could not generate a quiz. Please try again." },
      { status: 500 },
    );
  }
}
