/**
 * Subscription / free-trial access rules.
 *
 * Plan decision: every signed-in user gets FREE_QUIZ_LIMIT free quiz
 * generations. After that they must hold an active PayHere subscription.
 *
 * This module is client-safe (no server-only imports) so the UI can show the
 * same numbers the API enforces.
 */

export const FREE_QUIZ_LIMIT = 3;

export type AccessState = {
  /** May this user generate another quiz right now? */
  canGenerate: boolean;
  /** Active paid subscriber? */
  subscribed: boolean;
  /** Free generations already consumed. */
  freeQuizzesUsed: number;
  /** Free generations still available (0 once exhausted). */
  freeQuizzesRemaining: number;
};

/** Minimal shape we need from a user record to decide access. */
type AccessInput = {
  subscriptionStatus?: string | null;
  freeQuizzesUsed?: number | null;
};

export function evaluateAccess(user: AccessInput): AccessState {
  const subscribed = user.subscriptionStatus === "active";
  const used = user.freeQuizzesUsed ?? 0;
  const remaining = Math.max(0, FREE_QUIZ_LIMIT - used);
  return {
    subscribed,
    freeQuizzesUsed: used,
    freeQuizzesRemaining: remaining,
    canGenerate: subscribed || remaining > 0,
  };
}
