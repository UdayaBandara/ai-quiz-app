"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  DIFFICULTIES,
  MAX_QUESTIONS,
  MIN_QUESTIONS,
  type Difficulty,
  type Quiz,
} from "@/lib/quiz-schema";

/**
 * "Graded in Red Ink" — an examination-paper aesthetic.
 *
 * Three-stage state machine (setup -> quiz -> results). In Phase 3, signed-in
 * users get their generated quiz persisted (quizId returned by the API) and
 * their completed attempt recorded to history when they reach the results.
 */

type Stage = "setup" | "quiz" | "results";
type SaveState = "idle" | "saving" | "saved" | "error";

const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

const LOADING_LINES = [
  "Briefing the examiner…",
  "Drafting the questions…",
  "Weighing the options…",
  "Sealing the answer key…",
];

const PRESETS = [5, 10, 15, 20];

function gradeFor(pct: number): { letter: string; remark: string } {
  if (pct >= 90) return { letter: "A", remark: "Distinction" };
  if (pct >= 75) return { letter: "B", remark: "Merit" };
  if (pct >= 60) return { letter: "C", remark: "Pass" };
  if (pct >= 40) return { letter: "D", remark: "Borderline" };
  return { letter: "F", remark: "See me" };
}

export default function Home() {
  const { status } = useSession();
  const [stage, setStage] = useState<Stage>("setup");

  // setup
  const [subject, setSubject] = useState("");
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [loading, setLoading] = useState(false);
  const [loadingLine, setLoadingLine] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [needsUpgrade, setNeedsUpgrade] = useState(false);

  // quiz
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [quizId, setQuizId] = useState<string | null>(null);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);

  // history persistence
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const savedFor = useRef<string | null>(null);

  // cycle the loading lines for a touch of life
  useEffect(() => {
    if (!loading) {
      setLoadingLine(0);
      return;
    }
    const id = setInterval(
      () => setLoadingLine((n) => (n + 1) % LOADING_LINES.length),
      1500,
    );
    return () => clearInterval(id);
  }, [loading]);

  const handleGenerate = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      setError(null);
      setNeedsUpgrade(false);
      if (!subject.trim()) {
        setError("Name a subject for your exam first.");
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
        if (res.status === 402) setNeedsUpgrade(true);
        if (!res.ok) throw new Error(data?.error ?? "Failed to set the paper.");
        const generated = data.quiz as Quiz;
        setQuiz(generated);
        setQuizId(typeof data.quizId === "string" ? data.quizId : null);
        setAnswers(new Array(generated.questions.length).fill(null));
        setCurrent(0);
        setSaveState("idle");
        savedFor.current = null;
        setStage("quiz");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setLoading(false);
      }
    },
    [subject, count, difficulty],
  );

  const selectOption = useCallback(
    (optionIndex: number) => {
      setAnswers((prev) => {
        const next = [...prev];
        next[current] = optionIndex;
        return next;
      });
    },
    [current],
  );

  const goNext = useCallback(() => {
    if (!quiz) return;
    if (answers[current] === null) return;
    if (current < quiz.questions.length - 1) setCurrent((c) => c + 1);
    else setStage("results");
  }, [quiz, answers, current]);

  const goPrev = useCallback(() => {
    setCurrent((c) => Math.max(0, c - 1));
  }, []);

  // keyboard control during the quiz
  useEffect(() => {
    if (stage !== "quiz" || !quiz) return;
    function onKey(e: KeyboardEvent) {
      const optionCount = quiz!.questions[current].options.length;
      const key = e.key.toLowerCase();
      const letterIdx = OPTION_LETTERS.findIndex((l) => l.toLowerCase() === key);
      const numIdx = Number(e.key) - 1;
      if (letterIdx >= 0 && letterIdx < optionCount) {
        e.preventDefault();
        selectOption(letterIdx);
      } else if (numIdx >= 0 && numIdx < optionCount) {
        e.preventDefault();
        selectOption(numIdx);
      } else if (e.key === "Enter" || e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stage, quiz, current, selectOption, goNext, goPrev]);

  // record the attempt to history once, when a signed-in user reaches results
  useEffect(() => {
    if (stage !== "results" || !quiz) return;
    if (status !== "authenticated" || !quizId) return;
    if (savedFor.current === quizId) return;
    savedFor.current = quizId;

    const score = quiz.questions.reduce(
      (acc, q, i) => acc + (answers[i] === q.correctIndex ? 1 : 0),
      0,
    );
    setSaveState("saving");
    fetch("/api/attempts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quizId,
        subject: quiz.subject,
        difficulty: quiz.difficulty,
        answers: answers.map((a) => (a === null ? -1 : a)),
        score,
        total: quiz.questions.length,
      }),
    })
      .then((r) => setSaveState(r.ok ? "saved" : "error"))
      .catch(() => setSaveState("error"));
  }, [stage, quiz, status, quizId, answers]);

  function restart() {
    setStage("setup");
    setQuiz(null);
    setQuizId(null);
    setAnswers([]);
    setCurrent(0);
    setError(null);
    setNeedsUpgrade(false);
    setSaveState("idle");
    savedFor.current = null;
  }

  /* ----------------------------- SETUP ----------------------------- */
  if (stage === "setup") {
    return (
      <main className="relative mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center px-6 py-16">
        <Masthead />

        <form onSubmit={handleGenerate} className="mt-10">
          <div className="animate-rise" style={{ animationDelay: "60ms" }}>
            <h1 className="font-display text-[clamp(2.5rem,7vw,4.25rem)] font-light leading-[0.98] tracking-tight">
              Set yourself an exam
              <br />
              on <span className="italic text-mark">anything.</span>
            </h1>
          </div>

          <div className="mt-10 animate-rise" style={{ animationDelay: "140ms" }}>
            <label
              htmlFor="subject"
              className="font-mono text-xs uppercase tracking-[0.2em] text-ink-soft"
            >
              Subject of examination
            </label>
            <input
              id="subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Photosynthesis, the French Revolution, React hooks…"
              autoFocus
              className="mt-2 w-full border-b-2 border-ink bg-transparent pb-2 font-serif text-2xl italic text-ink placeholder:text-ink-soft/50 focus:border-mark focus:outline-none"
            />
          </div>

          <div
            className="mt-10 grid animate-rise gap-8 sm:grid-cols-2"
            style={{ animationDelay: "220ms" }}
          >
            <fieldset>
              <legend className="font-mono text-xs uppercase tracking-[0.2em] text-ink-soft">
                Questions
              </legend>
              <div className="mt-3 flex items-center gap-4">
                <Stepper value={count} onChange={setCount} />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setCount(p)}
                    className={`font-mono text-xs px-2.5 py-1 border transition-colors ${
                      count === p
                        ? "border-ink bg-ink text-paper"
                        : "border-line text-ink-soft hover:border-ink"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="font-mono text-xs uppercase tracking-[0.2em] text-ink-soft">
                Difficulty
              </legend>
              <div
                role="radiogroup"
                aria-label="Difficulty"
                className="mt-3 flex flex-col gap-1.5"
              >
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="radio"
                    aria-checked={difficulty === d}
                    onClick={() => setDifficulty(d)}
                    className={`group flex items-center gap-3 border px-3 py-2 text-left transition-colors ${
                      difficulty === d
                        ? "border-mark bg-mark/5"
                        : "border-line hover:border-ink"
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`h-2.5 w-2.5 rounded-full border transition-colors ${
                        difficulty === d
                          ? "border-mark bg-mark"
                          : "border-ink-soft"
                      }`}
                    />
                    <span className="font-sans text-sm capitalize">{d}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-8 animate-rise border-l-2 border-mark bg-wrong-soft px-4 py-3 font-sans text-sm text-mark-deep"
            >
              <p>{error}</p>
              {needsUpgrade && (
                <Link
                  href="/pricing"
                  className="mt-2 inline-block font-mono text-xs uppercase tracking-[0.18em] underline underline-offset-4 hover:text-ink"
                >
                  See subscription →
                </Link>
              )}
            </div>
          )}

          <div className="mt-10 animate-rise" style={{ animationDelay: "300ms" }}>
            <button
              type="submit"
              disabled={loading}
              className="group inline-flex items-center gap-3 bg-ink px-7 py-4 font-mono text-sm uppercase tracking-[0.18em] text-paper transition-colors hover:bg-mark disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Setting the paper" : "Set the paper"}
              <span className="transition-transform group-hover:translate-x-1">
                →
              </span>
            </button>
            {status === "authenticated" && (
              <p className="mt-3 font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-soft">
                Your results will be saved to your history.
              </p>
            )}
          </div>
        </form>

        {loading && <LoadingOverlay line={LOADING_LINES[loadingLine]} />}
      </main>
    );
  }

  /* ------------------------------ QUIZ ------------------------------ */
  if (stage === "quiz" && quiz) {
    const q = quiz.questions[current];
    const selected = answers[current];
    const isLast = current === quiz.questions.length - 1;
    const pct =
      ((current + (selected !== null ? 1 : 0)) / quiz.questions.length) * 100;

    return (
      <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col px-6 py-10">
        <div className="flex items-baseline justify-between font-mono text-xs uppercase tracking-[0.2em] text-ink-soft">
          <span className="text-ink">
            Q{String(current + 1).padStart(2, "0")}{" "}
            <span className="text-ink-soft">/ {quiz.questions.length}</span>
          </span>
          <span className="truncate pl-4 text-right">
            {quiz.subject} · {quiz.difficulty}
          </span>
        </div>
        <div className="mt-2 h-px w-full bg-line">
          <div
            className="h-px bg-mark transition-all duration-500 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div key={current} className="ruled mt-12 flex-1 animate-rise">
          <h2 className="font-display text-[clamp(1.6rem,4.5vw,2.5rem)] font-light leading-tight">
            {q.prompt}
          </h2>

          <div
            role="radiogroup"
            aria-label={`Question ${current + 1}`}
            className="mt-8 flex flex-col gap-2.5"
          >
            {q.options.map((opt, i) => {
              const chosen = selected === i;
              return (
                <button
                  key={i}
                  role="radio"
                  aria-checked={chosen}
                  onClick={() => selectOption(i)}
                  className={`group flex items-start gap-4 border px-4 py-3.5 text-left transition-all ${
                    chosen
                      ? "border-ink bg-ink text-paper"
                      : "border-line bg-paper/40 hover:border-ink hover:bg-panel"
                  }`}
                >
                  <span
                    aria-hidden
                    className={`flex h-7 w-7 shrink-0 items-center justify-center border font-mono text-sm transition-colors ${
                      chosen
                        ? "border-paper/40 bg-mark text-paper"
                        : "border-line text-ink-soft group-hover:border-ink group-hover:text-ink"
                    }`}
                  >
                    {OPTION_LETTERS[i]}
                  </span>
                  <span className="pt-0.5 font-sans text-base leading-snug">
                    {opt}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-10 flex items-center justify-between">
          <button
            type="button"
            onClick={goPrev}
            disabled={current === 0}
            className="font-mono text-xs uppercase tracking-[0.18em] text-ink-soft transition-colors hover:text-ink disabled:invisible"
          >
            ← Back
          </button>

          <span className="hidden font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-soft sm:block">
            Press 1–4 to answer · Enter to continue
          </span>

          <button
            type="button"
            onClick={goNext}
            disabled={selected === null}
            className="inline-flex items-center gap-3 bg-ink px-6 py-3.5 font-mono text-sm uppercase tracking-[0.18em] text-paper transition-colors hover:bg-mark disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isLast ? "Hand in" : "Next"}
            <span aria-hidden>→</span>
          </button>
        </div>
      </main>
    );
  }

  /* ----------------------------- RESULTS ---------------------------- */
  if (stage === "results" && quiz) {
    const score = quiz.questions.reduce(
      (acc, q, i) => acc + (answers[i] === q.correctIndex ? 1 : 0),
      0,
    );
    const total = quiz.questions.length;
    const pct = Math.round((score / total) * 100);
    const grade = gradeFor(pct);

    return (
      <main className="mx-auto w-full max-w-2xl px-6 py-16">
        <header className="animate-rise">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-ink-soft">
            Result · {quiz.subject} · {quiz.difficulty}
          </p>
          <div className="mt-4 flex items-end justify-between gap-6">
            <div>
              <div className="font-display text-[clamp(4rem,16vw,8rem)] font-light leading-[0.8]">
                {score}
                <span className="text-ink-soft">/{total}</span>
              </div>
              <p className="mt-3 font-serif text-lg italic text-ink-soft">
                {pct}% — {grade.remark.toLowerCase()}.
              </p>
              <SaveNote status={status} saveState={saveState} />
            </div>
            <Stamp letter={grade.letter} remark={grade.remark} />
          </div>
        </header>

        <hr className="my-10 border-line" />

        <ol className="flex flex-col gap-10">
          {quiz.questions.map((q, i) => {
            const userAnswer = answers[i];
            const correct = userAnswer === q.correctIndex;
            return (
              <li
                key={q.id}
                className="animate-rise"
                style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}
              >
                <div className="flex items-start gap-3">
                  <Mark correct={correct} />
                  <h3 className="font-display text-xl font-light leading-snug">
                    <span className="font-mono text-sm text-ink-soft">
                      {String(i + 1).padStart(2, "0")}.
                    </span>{" "}
                    {q.prompt}
                  </h3>
                </div>

                <ul className="mt-3 flex flex-col gap-1 pl-9">
                  {q.options.map((opt, oi) => {
                    const isCorrect = oi === q.correctIndex;
                    const isChosen = oi === userAnswer;
                    return (
                      <li
                        key={oi}
                        className={`flex items-center gap-3 px-3 py-1.5 text-sm ${
                          isCorrect
                            ? "bg-correct-soft text-correct"
                            : isChosen
                              ? "bg-wrong-soft text-mark-deep line-through decoration-mark/60"
                              : "text-ink-soft"
                        }`}
                      >
                        <span className="font-mono text-xs">
                          {OPTION_LETTERS[oi]}
                        </span>
                        <span className="font-sans">{opt}</span>
                        {isCorrect && (
                          <span className="ml-auto font-mono text-xs uppercase tracking-wide">
                            correct
                          </span>
                        )}
                        {isChosen && !isCorrect && (
                          <span className="ml-auto font-mono text-xs uppercase tracking-wide">
                            your answer
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>

                <p className="mt-3 pl-9 font-serif text-[0.95rem] italic leading-relaxed text-ink-soft">
                  {q.explanation}
                </p>
              </li>
            );
          })}
        </ol>

        <hr className="my-10 border-line" />

        <button
          type="button"
          onClick={restart}
          className="group inline-flex items-center gap-3 bg-ink px-7 py-4 font-mono text-sm uppercase tracking-[0.18em] text-paper transition-colors hover:bg-mark"
        >
          Sit another paper
          <span className="transition-transform group-hover:translate-x-1">
            →
          </span>
        </button>
      </main>
    );
  }

  return null;
}

/* ---------------------------- components ---------------------------- */

function Masthead() {
  return (
    <div className="flex items-center justify-between border-b border-line pb-3 font-mono text-xs uppercase tracking-[0.25em] text-ink-soft animate-rise">
      <span className="text-ink">
        The&nbsp;<span className="text-mark">Examiner</span>
      </span>
      <span>No. {new Date().getFullYear()}</span>
    </div>
  );
}

function SaveNote({
  status,
  saveState,
}: {
  status: "authenticated" | "loading" | "unauthenticated";
  saveState: SaveState;
}) {
  if (status !== "authenticated") {
    return (
      <p className="mt-2 font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-soft">
        Sign in to save your results.
      </p>
    );
  }
  const label =
    saveState === "saving"
      ? "Saving to history…"
      : saveState === "saved"
        ? "Saved to your history ✓"
        : saveState === "error"
          ? "Couldn’t save to history."
          : "";
  if (!label) return null;
  return (
    <p
      aria-live="polite"
      className="mt-2 font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-soft"
    >
      {label}
    </p>
  );
}

function Stepper({
  value,
  onChange,
}: {
  value: number;
  onChange: (n: number) => void;
}) {
  const clamp = (n: number) =>
    Math.min(MAX_QUESTIONS, Math.max(MIN_QUESTIONS, n));
  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        aria-label="Fewer questions"
        onClick={() => onChange(clamp(value - 1))}
        disabled={value <= MIN_QUESTIONS}
        className="flex h-9 w-9 items-center justify-center border border-line font-mono text-lg transition-colors hover:border-ink disabled:opacity-30"
      >
        −
      </button>
      <span
        aria-live="polite"
        className="w-12 text-center font-display text-4xl font-light tabular-nums"
      >
        {value}
      </span>
      <button
        type="button"
        aria-label="More questions"
        onClick={() => onChange(clamp(value + 1))}
        disabled={value >= MAX_QUESTIONS}
        className="flex h-9 w-9 items-center justify-center border border-line font-mono text-lg transition-colors hover:border-ink disabled:opacity-30"
      >
        +
      </button>
    </div>
  );
}

function Stamp({ letter, remark }: { letter: string; remark: string }) {
  return (
    <div
      aria-hidden
      className="shrink-0 -rotate-6 select-none border-[3px] border-mark px-4 py-2 text-center text-mark"
      style={{ boxShadow: "0 0 0 1px var(--color-mark) inset" }}
    >
      <div className="font-display text-4xl font-semibold leading-none">
        {letter}
      </div>
      <div className="mt-1 font-mono text-[0.6rem] uppercase tracking-[0.2em]">
        {remark}
      </div>
    </div>
  );
}

function Mark({ correct }: { correct: boolean }) {
  return (
    <span
      aria-hidden
      className={`mt-1 font-display text-2xl leading-none ${
        correct ? "text-correct" : "text-mark"
      }`}
    >
      {correct ? "✓" : "✗"}
    </span>
  );
}

function LoadingOverlay({ line }: { line: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-40 flex items-center justify-center bg-paper/85 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-xs px-6 text-center">
        <div className="mx-auto h-px w-40 overflow-hidden bg-line">
          <div className="loading-bar h-px w-full bg-mark" />
        </div>
        <p className="mt-6 font-serif text-xl italic">{line}</p>
        <p className="mt-2 font-mono text-xs uppercase tracking-[0.2em] text-ink-soft">
          Claude is writing your paper
        </p>
      </div>
    </div>
  );
}
