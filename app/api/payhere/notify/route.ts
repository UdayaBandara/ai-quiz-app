import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import {
  PAYHERE_STATUS_SUCCESS,
  verifyNotifySignature,
  type NotifyParams,
} from "@/lib/payhere";

/**
 * POST /api/payhere/notify  (server-to-server webhook)
 *
 * PayHere calls this with a form-encoded body after every charge (initial and
 * each recurring renewal). We MUST verify `md5sig` locally before trusting it —
 * the browser redirect (return_url) is not authoritative.
 *
 * status_code 2 = success → mark the user active.
 * negative codes (-1 cancelled, -2 failed, -3 chargedback) → mark expired.
 * 0 = pending → leave unchanged.
 */
export const runtime = "nodejs";

export async function POST(request: Request) {
  let params: NotifyParams & { subscription_id?: string };
  try {
    const form = await request.formData();
    const get = (k: string) => {
      const v = form.get(k);
      return typeof v === "string" ? v : undefined;
    };
    params = {
      merchant_id: get("merchant_id"),
      order_id: get("order_id"),
      payhere_amount: get("payhere_amount"),
      payhere_currency: get("payhere_currency"),
      status_code: get("status_code"),
      md5sig: get("md5sig"),
      subscription_id: get("subscription_id"),
    };
  } catch (err) {
    console.error("[payhere/notify] could not parse body:", err);
    return new Response("Bad Request", { status: 400 });
  }

  if (!verifyNotifySignature(params)) {
    console.warn(
      `[payhere/notify] signature mismatch for order ${params.order_id ?? "?"}`,
    );
    // 200 so PayHere doesn't retry a forged/invalid request indefinitely.
    return new Response("Invalid signature", { status: 200 });
  }

  try {
    await connectToDatabase();
    const user = await User.findOne({ payhereOrderId: params.order_id });
    if (!user) {
      console.warn(
        `[payhere/notify] no user for order ${params.order_id ?? "?"}`,
      );
      return new Response("OK", { status: 200 });
    }

    const code = params.status_code;
    if (code === PAYHERE_STATUS_SUCCESS) {
      user.subscriptionStatus = "active";
      user.trialUsed = true;
      if (params.subscription_id) {
        user.payhereSubscriptionId = params.subscription_id;
      }
      // Monthly plan → next renewal ~30 days out (informational only).
      user.subscriptionRenewsAt = new Date(Date.now() + 30 * 86400_000);
    } else if (code && Number(code) < 0) {
      user.subscriptionStatus = "expired";
    }
    await user.save();
    console.log(
      `[payhere/notify] order ${params.order_id} status ${code} → ${user.subscriptionStatus}`,
    );
  } catch (err) {
    console.error("[payhere/notify] processing failed:", err);
    // Signal failure so PayHere retries later.
    return new Response("Server error", { status: 500 });
  }

  return new Response("OK", { status: 200 });
}
