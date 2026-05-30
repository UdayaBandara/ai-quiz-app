import { NextResponse } from "next/server";

import { generateQuiz, QuizGenerationError } from "@/lib/anthropic";
import { generateQuizRequestSchema } from "@/lib/quiz-schema";
import { auth } from "@/auth";
import { connectToDatabase } from "@/lib/db";
import { Quiz } from "@/models/Quiz";
import { User } from "@/models/User";
import { evaluateAccess, FREE_QUIZ_LIMIT } from "@/lib/access";

/**
 * POST /api/generate-quiz
 *
 * Body: { subject: string, count?: number, difficulty?: "easy"|"medium"|"hard" }
 * Returns: { quiz: Quiz, quizId?: string, access: AccessState }
 *
 * Runs server-side only so the Anthropic API key never reaches the browser.
 *
 * Phase 4 gating: sign-in is required, and access is limited to the free trial
 * (FREE_QUIZ_LIMIT generations) unless the user holds an active subscription.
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

  // Phase 4: must be signed in to generate.
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Please sign in to generate quizzes." },
      { status: 401 },
    );
  }

  // Load the user and check trial / subscription access before spending an
  // Anthropic call.
  let user;
  try {
    await connectToDatabase();
    user = await User.findById(session.user.id);
  } catch (err) {
    console.error("[generate-quiz] could not load user:", err);
    return NextResponse.json(
      { error: "Could not verify your account. Please try again." },
      { status: 500 },
    );
  }
  if (!user) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  const access = evaluateAccess(user);
  if (!access.canGenerate) {
    return NextResponse.json(
      {
        error: `You've used all ${FREE_QUIZ_LIMIT} free quizzes. Subscribe to keep generating.`,
        access,
      },
      { status: 402 },
    );
  }

  try {
    const quiz = await generateQuiz(parsed.data);

    // Count a free-trial generation (subscribers are unlimited). Save the
    // counter on its own so a later quiz-storage failure can't un-count it.
    if (!access.subscribed) {
      user.freeQuizzesUsed = (user.freeQuizzesUsed ?? 0) + 1;
      if (user.subscriptionStatus === "none") {
        user.subscriptionStatus = "trialing";
      }
      if (user.freeQuizzesUsed >= FREE_QUIZ_LIMIT) {
        user.trialUsed = true;
      }
      try {
        await user.save();
      } catch (err) {
        console.error("[generate-quiz] failed to save trial counter:", err);
      }
    }

    // Persist the quiz. A storage failure must not block the quiz, so we
    // attempt it but still return the quiz on error.
    let quizId: string | undefined;
    try {
      const doc = await Quiz.create({
        ownerId: user._id,
        subject: quiz.subject,
        difficulty: quiz.difficulty,
        questions: quiz.questions.map(({ id: _id, ...q }) => q),
      });
      quizId = doc._id.toString();
    } catch (err) {
      console.error("[generate-quiz] failed to persist quiz:", err);
    }

    return NextResponse.json({ quiz, quizId, access: evaluateAccess(user) });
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
