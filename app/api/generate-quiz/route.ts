import { NextResponse } from "next/server";

import { generateQuiz, QuizGenerationError } from "@/lib/anthropic";
import { generateQuizRequestSchema } from "@/lib/quiz-schema";
import { auth } from "@/auth";
import { connectToDatabase } from "@/lib/db";
import { Quiz } from "@/models/Quiz";

/**
 * POST /api/generate-quiz
 *
 * Body: { subject: string, count?: number, difficulty?: "easy"|"medium"|"hard" }
 * Returns: { quiz: Quiz, quizId?: string }
 *
 * Runs server-side only so the Anthropic API key never reaches the browser.
 * If the caller is signed in, the generated quiz is persisted and its database
 * id is returned so the client can later record an attempt against it.
 */

// The Anthropic SDK + Mongoose need the Node.js runtime (not Edge).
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

    // Persist for signed-in users. A storage failure must not block the quiz,
    // so we swallow it (the user still gets their quiz, just unsaved).
    let quizId: string | undefined;
    const session = await auth();
    if (session?.user?.id) {
      try {
        await connectToDatabase();
        const doc = await Quiz.create({
          ownerId: session.user.id,
          subject: quiz.subject,
          difficulty: quiz.difficulty,
          questions: quiz.questions.map(({ id: _id, ...q }) => q),
        });
        quizId = doc._id.toString();
      } catch (err) {
        console.error("[generate-quiz] failed to persist quiz:", err);
      }
    }

    return NextResponse.json({ quiz, quizId });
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
