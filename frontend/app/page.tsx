import Link from "next/link";

export default function HomePage(): JSX.Element {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 py-16">
      {/* Subtle grid pattern background */}
      <div 
        className="pointer-events-none absolute inset-0 z-0 opacity-[0.03]"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%2311131a' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
        }}
      />

      {/* Decorative background orbs */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div className="absolute -left-32 -top-32 h-[500px] w-[500px] rounded-full bg-gradient-to-br from-sea/20 to-pine/10 blur-[100px]" />
        <div className="absolute -right-24 top-1/4 h-[400px] w-[400px] rounded-full bg-gradient-to-bl from-ember/15 to-sand/20 blur-[90px]" />
        <div className="absolute bottom-0 left-1/3 h-[350px] w-[350px] rounded-full bg-gradient-to-t from-sea/10 to-transparent blur-[80px]" />
      </div>

      {/* Hero Content */}
      <div className="relative z-10 mx-auto w-full max-w-5xl animate-fade-in">
        {/* Badge */}
        <div className="mb-6 flex justify-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-sea/20 bg-white/70 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-sea backdrop-blur-sm">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-sea animate-float" />
            AI-Powered Photo Discovery
          </span>
        </div>

        {/* Headline */}
        <h1 className="text-center font-[var(--font-space)] text-4xl font-bold leading-[1.1] tracking-tight text-ink sm:text-5xl md:text-6xl lg:text-7xl">
          Find your event photos
          <br />
          <span className="bg-gradient-to-r from-sea to-pine bg-clip-text text-transparent">
            instantly by face.
          </span>
        </h1>

        <p className="mx-auto mt-5 max-w-2xl text-center text-base text-slate-600 sm:text-lg">
          Photographers upload event photos. Guests snap a selfie and retrieve
          every matching shot — including photos with friends and family.
        </p>

        {/* Role Selection Cards */}
        <div className="mt-12 grid gap-5 sm:grid-cols-2 sm:gap-6">
          {/* Photographer Card */}
          <Link
            href="/dashboard"
            className="group glass-strong card-hover rounded-3xl p-7 shadow-card sm:p-8"
            id="photographer-entry"
          >
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-pine to-sea text-white shadow-lg shadow-pine/20 transition-transform duration-300 group-hover:scale-110">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
            </div>
            <h2 className="font-[var(--font-space)] text-xl font-bold text-ink sm:text-2xl">
              I&apos;m a Photographer
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Create events, upload photos in bulk, manage face clusters, and share event
              links with your clients.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-sea transition-colors group-hover:text-pine">
              Open Dashboard
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-hover:translate-x-1">
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            </div>
          </Link>

          {/* Guest Card */}
          <Link
            href="/guest"
            className="group glass-strong card-hover rounded-3xl p-7 shadow-card sm:p-8"
            id="guest-entry"
          >
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-ember to-ember-light text-white shadow-lg shadow-ember/20 transition-transform duration-300 group-hover:scale-110">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="8" r="5" />
                <path d="M3 21c0-4.97 4.03-9 9-9s9 4.03 9 9" />
              </svg>
            </div>
            <h2 className="font-[var(--font-space)] text-xl font-bold text-ink sm:text-2xl">
              I&apos;m a Guest
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Take a selfie or upload a photo of yourself to instantly find all event
              photos you appear in.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-ember transition-colors group-hover:text-ember-light">
              Find My Photos
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-hover:translate-x-1">
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            </div>
          </Link>
        </div>
        
        {/* Social Proof */}
        <div className="mt-12 flex justify-center">
          <div className="flex items-center gap-4 rounded-full bg-white/50 px-5 py-2.5 shadow-sm backdrop-blur-sm border border-slate-200">
            <div className="flex -space-x-2">
              <div className="h-7 w-7 rounded-full border-2 border-white bg-slate-200"></div>
              <div className="h-7 w-7 rounded-full border-2 border-white bg-slate-300"></div>
              <div className="h-7 w-7 rounded-full border-2 border-white bg-slate-400"></div>
              <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-sea text-[10px] font-bold text-white">
                +2k
              </div>
            </div>
            <p className="text-xs font-semibold text-slate-600">
              Trusted by 2,000+ photographers worldwide
            </p>
          </div>
        </div>

        {/* Bottom info */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>
            Privacy-first face matching
          </span>
          <span className="flex items-center gap-1.5">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" /></svg>
            Instant AI-powered search
          </span>
          <span className="flex items-center gap-1.5">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4-4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" /></svg>
            Find photos with friends
          </span>
        </div>
      </div>
    </main>
  );
}
