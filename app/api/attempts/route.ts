import { NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/auth";
import { connectToDatabase } from "@/lib/db";
import { QuizAttempt } from "@/models/QuizAttempt";
import { DIFFICULTIES } from "@/lib/quiz-schema";

export const runtime = "nodejs";

const attemptSchema = z.object({
  quizId: z.string().min(1),
  subject: z.string().min(1),
  difficulty: z.enum(DIFFICULTIES),
  answers: z.array(z.number().int()),
  score: z.number().int().min(0),
  total: z.number().int().min(1),
});

/** POST /api/attempts — record a signed-in user's completed quiz. */
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body." }, { status: 400 });
  }

  const parsed = attemptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid attempt." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    await QuizAttempt.create({ ownerId: session.user.id, ...parsed.data });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[attempts] failed to save:", err);
    return NextResponse.json(
      { error: "Could not save your attempt." },
      { status: 500 },
    );
  }
}
