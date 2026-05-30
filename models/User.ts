import mongoose, { Schema, model, models } from "mongoose";

/**
 * A signed-in user, upserted from their Google profile on sign-in.
 *
 * The `subscriptionStatus` / `trialUsed` fields are added now (unused in
 * Phase 3) so Phase 4's PayHere gating doesn't require a migration.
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
  },
  { timestamps: true },
);

export type UserDoc = mongoose.InferSchemaType<typeof userSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const User = models.User || model("User", userSchema);
