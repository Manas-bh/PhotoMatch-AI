"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import Link from "next/link";

export default function GuestPage(): JSX.Element {
  const router = useRouter();
  const [shareCode, setShareCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const code = shareCode.trim();
    if (!code) {
      setError("Please enter a share code.");
      return;
    }
    setError(null);
    router.push(`/share/${encodeURIComponent(code)}`);
  };

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 py-16">
      {/* Background decoration */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div className="absolute -right-32 -top-32 h-[450px] w-[450px] rounded-full bg-gradient-to-bl from-ember/20 to-sand/15 blur-[100px]" />
        <div className="absolute -left-24 bottom-0 h-[400px] w-[400px] rounded-full bg-gradient-to-tr from-sea/15 to-pine/10 blur-[90px]" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-lg animate-fade-in">
        {/* Back link */}
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-ink"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M13 8H3M7 4l-4 4 4 4" />
          </svg>
          Back to home
        </Link>

        {/* Main card */}
        <div className="glass-strong rounded-3xl p-8 shadow-card sm:p-10">
          {/* Icon */}
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-ember to-ember-light text-white shadow-lg shadow-ember/20">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="5" />
              <path d="M3 21c0-4.97 4.03-9 9-9s9 4.03 9 9" />
            </svg>
          </div>

          <h1 className="font-[var(--font-space)] text-2xl font-bold text-ink sm:text-3xl">
            Find Your Photos
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Enter the event share code from your photographer. You&apos;ll be able to
            take a selfie and instantly discover every photo you appear in.
          </p>

          {/* Share Code Form */}
          <form className="mt-8" onSubmit={handleSubmit}>
            <label className="block text-sm font-medium text-slate-700" htmlFor="guest-share-code">
              Event Share Code
            </label>
            <div className="mt-2 flex gap-3">
              <input
                id="guest-share-code"
                type="text"
                value={shareCode}
                onChange={(e) => {
                  setShareCode(e.target.value);
                  setError(null);
                }}
                placeholder="e.g. abc123xyz"
                className="focusable flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition-shadow focus:shadow-lg focus:shadow-sea/10"
              />
              <button
                type="submit"
                className="focusable btn-glow rounded-xl bg-gradient-to-r from-ember to-ember-light px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-ember/20 transition-all hover:shadow-xl hover:shadow-ember/30"
              >
                Go
              </button>
            </div>
            {error ? (
              <p className="mt-2 text-sm text-red-600">{error}</p>
            ) : null}
          </form>

          {/* Divider */}
          <div className="my-8 flex items-center gap-4">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs font-medium text-slate-400">OR</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          {/* QR / Instructions */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5">
            <h3 className="text-sm font-semibold text-ink">
              How to get your share code
            </h3>
            <ol className="mt-3 space-y-2 text-sm text-slate-600">
              <li className="flex items-start gap-2">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sea/10 text-xs font-bold text-sea">
                  1
                </span>
                Ask your photographer for the event link or share code
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sea/10 text-xs font-bold text-sea">
                  2
                </span>
                Enter the code above or use the direct link
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sea/10 text-xs font-bold text-sea">
                  3
                </span>
                Take a selfie to find all your photos instantly
              </li>
            </ol>
          </div>
        </div>

        {/* Bottom features */}
        <div className="mt-6 flex flex-wrap justify-center gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>
            No account required
          </span>
          <span className="flex items-center gap-1.5">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" /></svg>
            Download in full resolution
          </span>
        </div>
      </div>
    </main>
  );
}
