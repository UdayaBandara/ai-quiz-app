import mongoose, { Schema, model, models } from "mongoose";

/**
 * A signed-in user, upserted from their Google profile on sign-in.
 *
 * Phase 4 (PayHere) gating fields:
 * - `freeQuizzesUsed`  — count of quizzes generated on the free trial. The
 *   trial allows FREE_QUIZ_LIMIT generations (see lib/access.ts).
 * - `subscriptionStatus` — "active" lets the user generate without limit.
 * - `payhereOrderId` / `payhereSubscriptionId` — link a user to their PayHere
 *   checkout + recurring subscription so the notify webhook can find them.
 * - `subscriptionRenewsAt` — informational; last known next-renewal date.
 */
const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, index: true },
    name: { type: String },
    image: { type: String },
    subscriptionStatus: {
      type: String,
      enum: ["none", "trialing", "active", "expired"],
      default: "none",
    },
    trialUsed: { type: Boolean, default: false },
    freeQuizzesUsed: { type: Number, default: 0 },
    payhereOrderId: { type: String, index: true },
    payhereSubscriptionId: { type: String, index: true },
    subscriptionRenewsAt: { type: Date },
  },
  { timestamps: true },
);

export type UserDoc = mongoose.InferSchemaType<typeof userSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const User = models.User || model("User", userSchema);
