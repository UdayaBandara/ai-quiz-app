import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import { evaluateAccess } from "@/lib/access";

/**
 * GET /api/me
 *
 * Returns the signed-in user's subscription/trial access so the UI can show
 * remaining free quizzes and the upgrade prompt. 401 when not signed in.
 */
export const runtime = "nodejs";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  try {
    await connectToDatabase();
    const user = await User.findById(session.user.id);
    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }
    return NextResponse.json({
      name: user.name,
      email: user.email,
      subscriptionStatus: user.subscriptionStatus,
      access: evaluateAccess(user),
    });
  } catch (err) {
    console.error("[me] failed:", err);
    return NextResponse.json(
      { error: "Could not load your account." },
      { status: 500 },
    );
  }
}
