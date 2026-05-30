import mongoose, { Schema, model, models } from "mongoose";

/**
 * A user's attempt at a quiz: their chosen answers and the resulting score.
 * Subject/difficulty are denormalized so the history list can render without a
 * join back to the Quiz.
 */
const quizAttemptSchema = new Schema(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    quizId: { type: Schema.Types.ObjectId, ref: "Quiz", required: true },
    subject: { type: String, required: true },
    difficulty: { type: String, required: true },
    // selected option index per question; -1 means unanswered
    answers: { type: [Number], required: true },
    score: { type: Number, required: true },
    total: { type: Number, required: true },
  },
  { timestamps: true },
);

export type QuizAttemptDoc = mongoose.InferSchemaType<
  typeof quizAttemptSchema
> & { _id: mongoose.Types.ObjectId; createdAt: Date };

export const QuizAttempt =
  models.QuizAttempt || model("QuizAttempt", quizAttemptSchema);
