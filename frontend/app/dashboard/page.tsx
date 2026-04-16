"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { FormEvent, useState } from "react";

import {
  createEvent,
  EventItem,
  listEvents,
  loginUser,
  registerUser,
  TokenResponse,
} from "@/lib/api";
import {
  clearStoredAuthToken,
  getStoredAuthToken,
  setStoredAuthToken,
} from "@/lib/auth";
import { formatDateTime } from "@/lib/format";

export default function DashboardPage(): JSX.Element {
  const [eventName, setEventName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authToken, setAuthToken] = useState<string | null>(() => getStoredAuthToken());
  const queryClient = useQueryClient();

  const eventsQuery = useQuery<EventItem[]>({
    queryKey: ["events", authToken ?? "guest"],
    queryFn: listEvents,
    retry: false,
  });

  const createEventMutation = useMutation({
    mutationFn: createEvent,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["events"] });
      setEventName("");
    },
  });

  const authMutation = useMutation({
    mutationFn: async (): Promise<TokenResponse> => {
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail || !password) {
        throw new Error("Email and password are required.");
      }

      if (authMode === "register") {
        await registerUser(normalizedEmail, password);
      }
      return loginUser(normalizedEmail, password);
    },
    onSuccess: (token) => {
      setStoredAuthToken(token.access_token);
      setAuthToken(token.access_token);
      setPassword("");
      void queryClient.invalidateQueries({ queryKey: ["events"] });
    },
  });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!eventName.trim()) {
      return;
    }
    await createEventMutation.mutateAsync(eventName.trim());
  };

  const handleAuthSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    await authMutation.mutateAsync();
  };

  const handleSignOut = (): void => {
    clearStoredAuthToken();
    queryClient.removeQueries({ queryKey: ["events"] });
    setAuthToken(null);
    void queryClient.invalidateQueries({ queryKey: ["events"] });
  };

  const eventsError =
    eventsQuery.error instanceof Error
      ? eventsQuery.error.message
      : "Failed to load events. Check backend connectivity.";

  const authError =
    authMutation.error instanceof Error ? authMutation.error.message : null;

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-6 py-10 sm:px-10">
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sea">Photographer Console</p>
          <h1 className="font-[var(--font-space)] text-3xl font-bold text-ink sm:text-4xl">Dashboard</h1>
        </div>
        <Link href="/" className="text-sm font-medium text-sea underline-offset-4 hover:underline">
          Back to home
        </Link>
      </header>

      <section className="glass rounded-2xl p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h2 className="font-[var(--font-space)] text-xl font-semibold text-ink">
              Photographer Access
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Sign in to use production mode. In local demo mode with `AUTH_DISABLED=true`,
              uploads and events can still work without a token.
            </p>
          </div>
          {authToken ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="focusable rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Sign out
            </button>
          ) : null}
        </div>

        {!authToken ? (
          <form className="mt-4 grid gap-3 lg:grid-cols-[1fr_1fr_auto]" onSubmit={handleAuthSubmit}>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-label="Email address"
              placeholder="photographer@example.com"
              className="focusable rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none"
            />
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-label="Password"
              placeholder="At least 8 characters"
              className="focusable rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none"
            />
            <button
              type="submit"
              disabled={authMutation.isPending}
              className="focusable rounded-xl bg-sea px-5 py-3 text-sm font-semibold text-white transition hover:bg-sea/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {authMutation.isPending
                ? authMode === "register"
                  ? "Creating account..."
                  : "Signing in..."
                : authMode === "register"
                  ? "Create account"
                  : "Sign in"}
            </button>
          </form>
        ) : (
          <p className="mt-4 rounded-lg bg-pine/10 px-4 py-3 text-sm text-pine">
            Auth token saved in this browser. Dashboard requests will now include it.
          </p>
        )}

        {!authToken ? (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <span className="text-slate-600">
              {authMode === "register" ? "Already have an account?" : "Need an account?"}
            </span>
            <button
              type="button"
              onClick={() =>
                setAuthMode((current) => (current === "login" ? "register" : "login"))
              }
              className="font-semibold text-sea underline-offset-4 hover:underline"
            >
              {authMode === "register" ? "Switch to sign in" : "Switch to register"}
            </button>
          </div>
        ) : null}

        {authError ? <p className="mt-3 text-sm text-red-700">{authError}</p> : null}
      </section>

      <section className="mt-6 glass rounded-2xl p-5 shadow-card sm:p-6">
        <h2 className="font-[var(--font-space)] text-xl font-semibold text-ink">Create Event</h2>
        <form className="mt-4 flex flex-col gap-3 sm:flex-row" onSubmit={handleSubmit}>
          <input
            type="text"
            value={eventName}
            onChange={(event) => setEventName(event.target.value)}
            aria-label="Event name"
            placeholder="e.g. Priya + Arjun Wedding"
            className="focusable flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none"
          />
          <button
            type="submit"
            disabled={createEventMutation.isPending}
            className="focusable rounded-xl bg-pine px-5 py-3 text-sm font-semibold text-white transition hover:bg-pine/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {createEventMutation.isPending ? "Creating..." : "Create event"}
          </button>
        </form>
      </section>

      <section className="mt-8">
        <h2 className="font-[var(--font-space)] text-2xl font-semibold text-ink">Your Events</h2>
        {eventsQuery.isLoading ? <p className="mt-3 text-slate-600">Loading events...</p> : null}
        {eventsQuery.error ? (
          <p className="mt-3 text-sm text-red-700">{eventsError}</p>
        ) : null}

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {eventsQuery.data?.map((event) => (
            <article key={event.event_id} className="glass rounded-2xl p-5 shadow-card">
              <h3 className="text-lg font-semibold text-ink">{event.event_name}</h3>
              <p className="mt-2 text-xs text-slate-500">Share token: {event.share_token}</p>
              <p className="mt-1 text-xs text-slate-500">
                Created: {formatDateTime(event.created_at)}
              </p>
              <Link
                href={`/dashboard/event/${event.event_id}`}
                className="mt-4 inline-flex rounded-lg bg-sea px-4 py-2 text-sm font-semibold text-white transition hover:bg-sea/90"
              >
                Open event
              </Link>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
