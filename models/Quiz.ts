import mongoose, { Schema, model, models } from "mongoose";

/** A persisted question — mirrors the generated MCQ shape. */
const questionSchema = new Schema(
  {
    type: { type: String, default: "mcq" },
    prompt: { type: String, required: true },
    options: { type: [String], required: true },
    correctIndex: { type: Number, required: true },
    explanation: { type: String, required: true },
  },
  { _id: false },
);

/** A quiz generated for a signed-in user, saved so it can be revisited. */
const quizSchema = new Schema(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    subject: { type: String, required: true },
    difficulty: { type: String, required: true },
    questions: { type: [questionSchema], required: true },
  },
  { timestamps: true },
);

export type QuizDoc = mongoose.InferSchemaType<typeof quizSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Quiz = models.Quiz || model("Quiz", quizSchema);
