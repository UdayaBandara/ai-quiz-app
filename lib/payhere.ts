import "server-only";
import { createHash } from "node:crypto";

/**
 * PayHere checkout + notify helpers.
 *
 * Subscription plan (decided in Phase 4): LKR 500 / month, recurring forever.
 * Sandbox is used by default; flip PAYHERE_SANDBOX=false for live.
 *
 * Docs: https://support.payhere.lk/api-&-mobile-sdk/checkout-api
 * Hash rules (the two that matter):
 *   checkout `hash` = UPPER( md5( merchant_id + order_id + amount + currency
 *                                 + UPPER(md5(merchant_secret)) ) )
 *   notify `md5sig` = UPPER( md5( merchant_id + order_id + payhere_amount
 *                                 + payhere_currency + status_code
 *                                 + UPPER(md5(merchant_secret)) ) )
 */

export const SUBSCRIPTION_AMOUNT = "500.00";
export const SUBSCRIPTION_CURRENCY = "LKR";
export const SUBSCRIPTION_RECURRENCE = "1 Month";
export const SUBSCRIPTION_DURATION = "Forever";
export const SUBSCRIPTION_LABEL = "Quiz App — Monthly subscription";

/** PayHere success status code in notify callbacks. */
export const PAYHERE_STATUS_SUCCESS = "2";

function md5(input: string): string {
  return createHash("md5").update(input, "utf8").digest("hex");
}

function getMerchantId(): string {
  const id = process.env.PAYHERE_MERCHANT_ID;
  if (!id) throw new Error("PAYHERE_MERCHANT_ID is not set.");
  return id;
}

function getMerchantSecret(): string {
  const secret = process.env.PAYHERE_MERCHANT_SECRET;
  if (!secret) throw new Error("PAYHERE_MERCHANT_SECRET is not set.");
  return secret;
}

export function isPayHereConfigured(): boolean {
  return Boolean(
    process.env.PAYHERE_MERCHANT_ID && process.env.PAYHERE_MERCHANT_SECRET,
  );
}

function isSandbox(): boolean {
  // Default to sandbox unless explicitly turned off.
  return process.env.PAYHERE_SANDBOX !== "false";
}

export function getCheckoutUrl(): string {
  return isSandbox()
    ? "https://sandbox.payhere.lk/pay/checkout"
    : "https://www.payhere.lk/pay/checkout";
}

/** App base URL for return/cancel/notify URLs (env-driven; localhost default). */
function getBaseUrl(): string {
  return (
    process.env.APP_BASE_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

function checkoutHash(orderId: string): string {
  const hashedSecret = md5(getMerchantSecret()).toUpperCase();
  const raw =
    getMerchantId() +
    orderId +
    SUBSCRIPTION_AMOUNT +
    SUBSCRIPTION_CURRENCY +
    hashedSecret;
  return md5(raw).toUpperCase();
}

export type CheckoutPayload = {
  action: string;
  fields: Record<string, string>;
};

/**
 * Build the self-submitting form payload for a recurring subscription.
 * PayHere requires customer name/email/phone/address fields to be present;
 * Google sign-in only gives us name + email, so the rest are placeholders the
 * payer can correct on PayHere's page.
 */
export function buildCheckoutPayload(opts: {
  orderId: string;
  firstName: string;
  lastName: string;
  email: string;
}): CheckoutPayload {
  const base = getBaseUrl();
  return {
    action: getCheckoutUrl(),
    fields: {
      merchant_id: getMerchantId(),
      return_url: `${base}/pricing?status=success`,
      cancel_url: `${base}/pricing?status=cancelled`,
      notify_url: `${base}/api/payhere/notify`,
      order_id: opts.orderId,
      items: SUBSCRIPTION_LABEL,
      currency: SUBSCRIPTION_CURRENCY,
      amount: SUBSCRIPTION_AMOUNT,
      // Recurring subscription params.
      recurrence: SUBSCRIPTION_RECURRENCE,
      duration: SUBSCRIPTION_DURATION,
      first_name: opts.firstName || "Quiz",
      last_name: opts.lastName || "User",
      email: opts.email,
      phone: "0770000000",
      address: "N/A",
      city: "Colombo",
      country: "Sri Lanka",
      hash: checkoutHash(opts.orderId),
    },
  };
}

/** Fields PayHere posts to the notify webhook that we verify. */
export type NotifyParams = {
  merchant_id?: string;
  order_id?: string;
  payhere_amount?: string;
  payhere_currency?: string;
  status_code?: string;
  md5sig?: string;
};

/**
 * Recompute md5sig locally and constant-time compare against the posted one.
 * Never trust a notify (or the browser redirect) without this passing.
 */
export function verifyNotifySignature(p: NotifyParams): boolean {
  if (
    !p.merchant_id ||
    !p.order_id ||
    !p.payhere_amount ||
    !p.payhere_currency ||
    !p.status_code ||
    !p.md5sig
  ) {
    return false;
  }
  const hashedSecret = md5(getMerchantSecret()).toUpperCase();
  const raw =
    p.merchant_id +
    p.order_id +
    p.payhere_amount +
    p.payhere_currency +
    p.status_code +
    hashedSecret;
  const expected = md5(raw).toUpperCase();
  return timingSafeEqual(expected, p.md5sig.toUpperCase());
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
