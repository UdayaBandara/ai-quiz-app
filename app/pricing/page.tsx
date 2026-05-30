"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSession, signIn } from "next-auth/react";

import { SubscribeButton } from "@/components/SubscribeButton";
import { FREE_QUIZ_LIMIT, type AccessState } from "@/lib/access";

type Me = {
  subscriptionStatus: string;
  access: AccessState;
};

function StatusBanner() {
  const params = useSearchParams();
  const status = params.get("status");
  if (status === "success") {
    return (
      <div className="rounded-lg border border-correct/40 bg-correct/10 px-4 py-3 text-sm text-correct">
        Payment received. If your subscription doesn&apos;t show as active yet,
        give it a moment — PayHere confirms it in the background.
      </div>
    );
  }
  if (status === "cancelled") {
    return (
      <div className="rounded-lg border border-ink/20 bg-paper px-4 py-3 text-sm text-ink/70">
        Checkout cancelled. You can subscribe whenever you&apos;re ready.
      </div>
    );
  }
  return null;
}

function PricingInner() {
  const { status } = useSession();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    if (status !== "authenticated") return;
    let active = true;
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d) setMe(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [status]);

  const subscribed = me?.access.subscribed ?? false;
  const remaining = me?.access.freeQuizzesRemaining ?? FREE_QUIZ_LIMIT;

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-8 px-6 py-16">
      <header className="space-y-2 text-center">
        <h1 className="font-[family-name:var(--font-display)] text-4xl text-ink">
          Quiz App Subscription
        </h1>
        <p className="text-ink/60">
          {FREE_QUIZ_LIMIT} quizzes free. Then LKR 500 / month for unlimited
          AI-generated quizzes.
        </p>
      </header>

      <Suspense fallback={null}>
        <StatusBanner />
      </Suspense>

      <section className="rounded-2xl border border-ink/15 bg-paper/60 p-8 shadow-sm">
        {status === "loading" ? (
          <p className="text-center text-ink/50">Loading…</p>
        ) : status !== "authenticated" ? (
          <div className="flex flex-col items-center gap-4 text-center">
            <p className="text-ink/70">Sign in to start your free trial.</p>
            <button
              onClick={() => signIn("google")}
              className="rounded-full border border-ink/20 bg-paper px-6 py-3 text-sm font-medium text-ink transition hover:border-ink/40"
            >
              Sign in with Google
            </button>
          </div>
        ) : subscribed ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="text-lg font-semibold text-correct">
              You&apos;re subscribed ✓
            </span>
            <p className="text-ink/60">
              Enjoy unlimited quizzes. Thanks for supporting the app!
            </p>
            <Link href="/" className="text-sm text-ink/70 underline">
              Back to quizzes
            </Link>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-5 text-center">
            <p className="text-ink/70">
              {remaining > 0
                ? `${remaining} of ${FREE_QUIZ_LIMIT} free quizzes left.`
                : "You've used all your free quizzes."}
            </p>
            <div className="text-3xl font-bold text-ink">
              LKR 500
              <span className="text-base font-normal text-ink/50"> / month</span>
            </div>
            <SubscribeButton />
            <p className="text-xs text-ink/40">
              Secure recurring payment via PayHere. Cancel anytime.
            </p>
            <Link href="/" className="text-sm text-ink/70 underline">
              Back to quizzes
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}

export default function PricingPage() {
  return <PricingInner />;
}
