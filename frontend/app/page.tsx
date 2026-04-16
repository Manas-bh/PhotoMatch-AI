import Link from "next/link";

export default function HomePage(): JSX.Element {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-center px-6 py-20 sm:px-10">
      <div className="glass rounded-3xl p-8 shadow-card sm:p-12">
        <p className="mb-4 inline-block rounded-full bg-pine/10 px-4 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-pine">
          FaceFind Platform
        </p>
        <h1 className="font-[var(--font-space)] text-4xl font-bold leading-tight text-ink sm:text-6xl">
          Event photos, instantly searchable by face.
        </h1>
        <p className="mt-5 max-w-2xl text-base text-slate-700 sm:text-lg">
          Photographers upload event photos. Guests take a selfie and retrieve every matching photo,
          including shots with another person.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/dashboard"
            className="focusable rounded-xl bg-pine px-5 py-3 text-sm font-semibold text-white transition hover:bg-pine/90"
          >
            Open Dashboard
          </Link>
          <a
            href="/api/health"
            className="focusable rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            API Health
          </a>
        </div>
      </div>
    </main>
  );
}
