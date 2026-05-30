"use client";

import { useState } from "react";
import {
  DIFFICULTIES,
  MAX_QUESTIONS,
  MIN_QUESTIONS,
  type Difficulty,
  type Quiz,
} from "@/lib/quiz-schema";

/**
 * Phase 1 UI: a single client component that walks through three stages —
 * "setup" (pick subject/count/difficulty) -> "quiz" (one question at a time)
 * -> "results" (score + per-question review). Intentionally minimal styling;
 * polish lands in Phase 2.
 */

type Stage = "setup" | "quiz" | "results";

export default function Home() {
  const [stage, setStage] = useState<Stage>("setup");

  // setup form state
  const [subject, setSubject] = useState("");
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // quiz state
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!subject.trim()) {
      setError("Please enter a subject.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/generate-quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: subject.trim(), count, difficulty }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error ?? "Failed to generate quiz.");
      }
      const generated = data.quiz as Quiz;
      setQuiz(generated);
      setAnswers(new Array(generated.questions.length).fill(null));
      setCurrent(0);
      setStage("quiz");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  function selectOption(optionIndex: number) {
    setAnswers((prev) => {
      const next = [...prev];
      next[current] = optionIndex;
      return next;
    });
  }

  function goNext() {
    if (!quiz) return;
    if (current < quiz.questions.length - 1) {
      setCurrent((c) => c + 1);
    } else {
      setStage("results");
    }
  }

  function restart() {
    setStage("setup");
    setQuiz(null);
    setAnswers([]);
    setCurrent(0);
    setError(null);
  }

  // ---- SETUP ----
  if (stage === "setup") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center gap-6 p-6">
        <header>
          <h1 className="text-3xl font-bold">AI Quiz Generator</h1>
          <p className="text-zinc-600 dark:text-zinc-400">
            Enter a subject and Claude will build a quiz for you.
          </p>
        </header>

        <form onSubmit={handleGenerate} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1">
            <span className="font-medium">Subject</span>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Photosynthesis, World War II, React hooks"
              className="rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
              autoFocus
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-medium">Number of questions: {count}</span>
            <input
              type="range"
              min={MIN_QUESTIONS}
              max={MAX_QUESTIONS}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
            />
          </label>

          <fieldset className="flex flex-col gap-1">
            <legend className="font-medium">Difficulty</legend>
            <div className="flex gap-2">
              {DIFFICULTIES.map((d) => (
                <button
                  type="button"
                  key={d}
                  onClick={() => setDifficulty(d)}
                  className={`flex-1 rounded border px-3 py-2 capitalize ${
                    difficulty === d
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-zinc-300 dark:border-zinc-700"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </fieldset>

          {error && (
            <p className="rounded bg-red-100 px-3 py-2 text-red-800 dark:bg-red-950 dark:text-red-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="rounded bg-blue-600 px-4 py-3 font-semibold text-white disabled:opacity-50"
          >
            {loading ? "Generating quiz…" : "Generate Quiz"}
          </button>
        </form>
      </main>
    );
  }

  // ---- QUIZ ----
  if (stage === "quiz" && quiz) {
    const q = quiz.questions[current];
    const selected = answers[current];
    const isLast = current === quiz.questions.length - 1;

    return (
      <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center gap-6 p-6">
        <div>
          <p className="text-sm text-zinc-500">
            Question {current + 1} of {quiz.questions.length}
          </p>
          <div className="mt-1 h-2 w-full overflow-hidden rounded bg-zinc-200 dark:bg-zinc-800">
            <div
              className="h-full bg-blue-600 transition-all"
              style={{
                width: `${((current + 1) / quiz.questions.length) * 100}%`,
              }}
            />
          </div>
        </div>

        <h2 className="text-xl font-semibold">{q.prompt}</h2>

        <div className="flex flex-col gap-2">
          {q.options.map((opt, i) => (
            <button
              key={i}
              onClick={() => selectOption(i)}
              className={`rounded border px-4 py-3 text-left ${
                selected === i
                  ? "border-blue-600 bg-blue-50 dark:bg-blue-950"
                  : "border-zinc-300 dark:border-zinc-700"
              }`}
            >
              {opt}
            </button>
          ))}
        </div>

        <button
          onClick={goNext}
          disabled={selected === null}
          className="rounded bg-blue-600 px-4 py-3 font-semibold text-white disabled:opacity-50"
        >
          {isLast ? "Finish" : "Next"}
        </button>
      </main>
    );
  }

  // ---- RESULTS ----
  if (stage === "results" && quiz) {
    const score = quiz.questions.reduce(
      (acc, q, i) => acc + (answers[i] === q.correctIndex ? 1 : 0),
      0,
    );

    return (
      <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col gap-6 p-6 py-12">
        <header className="text-center">
          <h1 className="text-3xl font-bold">
            You scored {score} / {quiz.questions.length}
          </h1>
          <p className="text-zinc-600 dark:text-zinc-400">
            {quiz.subject} · {quiz.difficulty}
          </p>
        </header>

        <ol className="flex flex-col gap-5">
          {quiz.questions.map((q, i) => {
            const userAnswer = answers[i];
            const correct = userAnswer === q.correctIndex;
            return (
              <li
                key={q.id}
                className="rounded border border-zinc-300 p-4 dark:border-zinc-700"
              >
                <p className="font-semibold">
                  {i + 1}. {q.prompt}
                </p>
                <ul className="mt-2 flex flex-col gap-1">
                  {q.options.map((opt, oi) => {
                    const isCorrect = oi === q.correctIndex;
                    const isChosen = oi === userAnswer;
                    return (
                      <li
                        key={oi}
                        className={`rounded px-2 py-1 text-sm ${
                          isCorrect
                            ? "bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-100"
                            : isChosen
                              ? "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-100"
                              : ""
                        }`}
                      >
                        {opt}
                        {isCorrect && " ✓"}
                        {isChosen && !isCorrect && " ✗ (your answer)"}
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                  {correct ? "Correct. " : "Incorrect. "}
                  {q.explanation}
                </p>
              </li>
            );
          })}
        </ol>

        <button
          onClick={restart}
          className="rounded bg-blue-600 px-4 py-3 font-semibold text-white"
        >
          Make another quiz
        </button>
      </main>
    );
  }

  return null;
}
