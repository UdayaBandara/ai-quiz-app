"use client";

import { useState } from "react";

/**
 * Starts a PayHere subscription checkout. We ask our API for the signed payload,
 * then build and submit a hidden form so the browser navigates to PayHere
 * (their checkout requires a real form POST, not fetch).
 */
export function SubscribeButton({
  label = "Subscribe — LKR 500 / month",
  className,
}: {
  label?: string;
  className?: string;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function startCheckout() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/payhere/checkout", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error ?? "Could not start checkout.");
      }

      const form = document.createElement("form");
      form.method = "POST";
      form.action = data.action;
      for (const [name, value] of Object.entries(
        data.fields as Record<string, string>,
      )) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        form.appendChild(input);
      }
      document.body.appendChild(form);
      form.submit();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        onClick={startCheckout}
        disabled={loading}
        className={
          className ??
          "rounded-full bg-mark px-6 py-3 text-sm font-semibold text-paper shadow-sm transition hover:opacity-90 disabled:opacity-60"
        }
      >
        {loading ? "Redirecting…" : label}
      </button>
      {error ? <p className="text-sm text-mark">{error}</p> : null}
    </div>
  );
}
