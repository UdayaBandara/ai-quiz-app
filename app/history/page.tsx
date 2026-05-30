import Link from "next/link";

import { auth } from "@/auth";
import { connectToDatabase } from "@/lib/db";
import { QuizAttempt, type QuizAttemptDoc } from "@/models/QuizAttempt";

export const runtime = "nodejs";
// Always render per-request (depends on the signed-in user).
export const dynamic = "force-dynamic";

function gradeRemark(pct: number): string {
  if (pct >= 90) return "Distinction";
  if (pct >= 75) return "Merit";
  if (pct >= 60) return "Pass";
  if (pct >= 40) return "Borderline";
  return "See me";
}

export default async function HistoryPage() {
  const session = await auth();

  if (!session?.user?.id) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center px-6 py-16">
        <h1 className="font-display text-4xl font-light">Your history</h1>
        <p className="mt-4 font-serif text-lg italic text-ink-soft">
          Sign in to keep a record of every paper you sit.
        </p>
        <Link
          href="/"
          className="mt-8 font-mono text-xs uppercase tracking-[0.18em] text-ink-soft transition-colors hover:text-mark"
        >
          ← Back to the desk
        </Link>
      </main>
    );
  }

  await connectToDatabase();
  const attempts = (await QuizAttempt.find({ ownerId: session.user.id })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean()) as unknown as QuizAttemptDoc[];

  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-16">
      <header className="flex items-baseline justify-between border-b border-line pb-3">
        <h1 className="font-display text-4xl font-light">Your history</h1>
        <Link
          href="/"
          className="font-mono text-xs uppercase tracking-[0.18em] text-ink-soft transition-colors hover:text-mark"
        >
          New paper →
        </Link>
      </header>

      {attempts.length === 0 ? (
        <p className="mt-10 font-serif text-lg italic text-ink-soft">
          No papers sat yet. Your marked scripts will appear here.
        </p>
      ) : (
        <ol className="mt-8 flex flex-col divide-y divide-line">
          {attempts.map((a) => {
            const pct = Math.round((a.score / a.total) * 100);
            return (
              <li
                key={a._id.toString()}
                className="flex items-center justify-between gap-4 py-4"
              >
                <div className="min-w-0">
                  <p className="truncate font-display text-lg font-light">
                    {a.subject}
                  </p>
                  <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-soft">
                    {a.difficulty} ·{" "}
                    {new Date(a.createdAt).toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-display text-2xl font-light tabular-nums">
                    {a.score}
                    <span className="text-ink-soft">/{a.total}</span>
                  </p>
                  <p className="font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-soft">
                    {pct}% · {gradeRemark(pct)}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </main>
  );
}
