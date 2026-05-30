import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import {
  buildCheckoutPayload,
  isPayHereConfigured,
  SUBSCRIPTION_AMOUNT,
  SUBSCRIPTION_CURRENCY,
} from "@/lib/payhere";

/**
 * POST /api/payhere/checkout
 *
 * Starts a subscription checkout for the signed-in user. Returns the PayHere
 * form action + fields; the client posts them to PayHere (self-submitting form).
 * We record the generated order_id on the user so the notify webhook can match
 * the payment back to this account.
 */
export const runtime = "nodejs";

export async function POST() {
  if (!isPayHereConfigured()) {
    return NextResponse.json(
      { error: "Payments are not configured. Missing PayHere credentials." },
      { status: 500 },
    );
  }

  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Please sign in to subscribe." },
      { status: 401 },
    );
  }

  try {
    await connectToDatabase();
    const user = await User.findById(session.user.id);
    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    // Unique, readable, <50 chars. New order per checkout attempt.
    const orderId = `QA-${user._id.toString()}-${Date.now()}`;
    user.payhereOrderId = orderId;
    await user.save();

    const [firstName, ...rest] = (session.user.name ?? "Quiz User").split(" ");
    const payload = buildCheckoutPayload({
      orderId,
      firstName,
      lastName: rest.join(" "),
      email: session.user.email ?? user.email,
    });

    return NextResponse.json({
      ...payload,
      amount: SUBSCRIPTION_AMOUNT,
      currency: SUBSCRIPTION_CURRENCY,
    });
  } catch (err) {
    console.error("[payhere/checkout] failed:", err);
    return NextResponse.json(
      { error: "Could not start checkout. Please try again." },
      { status: 500 },
    );
  }
}
