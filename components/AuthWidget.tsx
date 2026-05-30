"use client";

import Link from "next/link";
import { signIn, signOut, useSession } from "next-auth/react";

/**
 * Floating auth control, top-right on every screen. Styled to match the
 * exam-paper theme: a small paper chip with mono labels.
 */
export default function AuthWidget() {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return (
      <div className="fixed right-4 top-4 z-50 font-mono text-[0.7rem] uppercase tracking-[0.18em] text-ink-soft">
        …
      </div>
    );
  }

  if (!session?.user) {
    return (
      <div className="fixed right-4 top-4 z-50">
        <button
          type="button"
          onClick={() => signIn("google")}
          className="border border-ink bg-paper/80 px-3 py-1.5 font-mono text-[0.7rem] uppercase tracking-[0.18em] backdrop-blur transition-colors hover:bg-ink hover:text-paper"
        >
          Sign in
        </button>
      </div>
    );
  }

  return (
    <div className="fixed right-4 top-4 z-50 flex items-center gap-3 border border-line bg-paper/80 px-3 py-1.5 backdrop-blur">
      <Link
        href="/pricing"
        className="font-mono text-[0.7rem] uppercase tracking-[0.18em] text-ink-soft transition-colors hover:text-mark"
      >
        Plan
      </Link>
      <span aria-hidden className="h-3 w-px bg-line" />
      <Link
        href="/history"
        className="font-mono text-[0.7rem] uppercase tracking-[0.18em] text-ink-soft transition-colors hover:text-mark"
      >
        History
      </Link>
      <span aria-hidden className="h-3 w-px bg-line" />
      <span className="max-w-[10ch] truncate font-mono text-[0.7rem] text-ink">
        {session.user.name?.split(" ")[0] ?? "You"}
      </span>
      <button
        type="button"
        onClick={() => signOut()}
        className="font-mono text-[0.7rem] uppercase tracking-[0.18em] text-ink-soft transition-colors hover:text-mark"
      >
        Out
      </button>
    </div>
  );
}
