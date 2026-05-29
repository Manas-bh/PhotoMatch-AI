"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";

import {
  createEvent,
  EventItem,
  listEvents,
} from "@/lib/api";
import { formatDateTime } from "@/lib/format";

export default function DashboardPage(): JSX.Element {
  const [eventName, setEventName] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const queryClient = useQueryClient();

  const eventsQuery = useQuery<EventItem[]>({
    queryKey: ["events"],
    queryFn: listEvents,
    retry: false,
  });

  const createEventMutation = useMutation({
    mutationFn: createEvent,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["events"] });
      setEventName("");
      setShowCreateForm(false);
    },
  });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!eventName.trim()) return;
    await createEventMutation.mutateAsync(eventName.trim());
  };

  const stats = useMemo(() => {
    const events = eventsQuery.data ?? [];
    return {
      totalEvents: events.length,
      totalPhotos: events.reduce((sum, e) => sum + (e.photo_count ?? 0), 0),
      totalPeople: events.reduce((sum, e) => sum + (e.face_count ?? 0), 0),
    };
  }, [eventsQuery.data]);

  const eventsError =
    eventsQuery.error instanceof Error
      ? eventsQuery.error.message
      : "Failed to load events.";

  // Color palette for event cards without covers
  const cardGradients = [
    "linear-gradient(135deg, #1a3b34, #2e6f6b, #3a8a7d)",
    "linear-gradient(135deg, #2e4057, #3d6b8e, #5a9cbd)",
    "linear-gradient(135deg, #4a2545, #7b3f6b, #a05a8c)",
    "linear-gradient(135deg, #3d3522, #6b5c3a, #8a7a55)",
    "linear-gradient(135deg, #2d1b4e, #4a3572, #6b4f99)",
    "linear-gradient(135deg, #1a3345, #2b5570, #3d7a9e)",
  ];

  return (
    <main className="min-h-screen px-6 py-8 sm:px-10">
      {/* Header */}
      <header className="mb-8 animate-fade-in">
        <h1 className="font-[var(--font-space)] text-3xl font-bold text-ink sm:text-4xl">
          Dashboard
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Manage your events, upload photos, and review detected faces.
        </p>
      </header>

      {/* Stats Row */}
      <div className="mb-8 grid gap-4 sm:grid-cols-3 animate-fade-in" style={{ animationDelay: "60ms" }}>
        <div className="stat-card">
          <div className="stat-icon bg-sea/10 text-sea">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
          </div>
          <div>
            <p className="text-2xl font-bold text-ink">{stats.totalEvents}</p>
            <p className="text-xs text-slate-500">Events</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon bg-pine/10 text-pine">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
          </div>
          <div>
            <p className="text-2xl font-bold text-ink">{stats.totalPhotos}</p>
            <p className="text-xs text-slate-500">Photos</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon bg-ember/10 text-ember">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="8" r="4" />
              <path d="M5 20c0-4 3.5-7 7-7s7 3 7 7" />
            </svg>
          </div>
          <div>
            <p className="text-2xl font-bold text-ink">{stats.totalPeople}</p>
            <p className="text-xs text-slate-500">People Detected</p>
          </div>
        </div>
      </div>

      {/* Events Section */}
      <section className="animate-fade-in" style={{ animationDelay: "120ms" }}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-[var(--font-space)] text-xl font-semibold text-ink">Your Events</h2>
          <button
            type="button"
            onClick={() => setShowCreateForm((s) => !s)}
            className="focusable inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sea to-pine px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:shadow-md"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            New Event
          </button>
        </div>

        {/* Inline create form */}
        {showCreateForm ? (
          <form
            className="mb-6 glass-strong rounded-2xl p-5 shadow-card animate-scale-in"
            onSubmit={handleSubmit}
          >
            <p className="mb-3 text-sm font-semibold text-ink">Create a new event</p>
            <div className="flex gap-3">
              <input
                type="text"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                autoFocus
                placeholder="e.g. Priya + Arjun Wedding"
                className="focusable flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition-shadow focus:shadow-lg focus:shadow-sea/10"
              />
              <button
                type="submit"
                disabled={createEventMutation.isPending || !eventName.trim()}
                className="focusable rounded-xl bg-gradient-to-r from-pine to-pine-light px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
              >
                {createEventMutation.isPending ? "Creating..." : "Create"}
              </button>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : null}

        {/* Loading */}
        {eventsQuery.isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton rounded-[20px]" style={{ aspectRatio: "16/10" }} />
            ))}
          </div>
        ) : null}

        {/* Error */}
        {eventsQuery.error ? (
          <div className="glass-strong rounded-2xl p-6 text-center shadow-card">
            <p className="text-sm text-red-600">{eventsError}</p>
          </div>
        ) : null}

        {/* Empty state */}
        {eventsQuery.data?.length === 0 ? (
          <div className="glass-strong rounded-2xl p-12 text-center shadow-card">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-slate-400">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </div>
            <p className="text-sm font-semibold text-ink">No events yet</p>
            <p className="mt-1 text-xs text-slate-500">Click &quot;New Event&quot; above to get started.</p>
          </div>
        ) : null}

        {/* Event cards grid */}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 stagger-children">
          {eventsQuery.data?.map((event, index) => (
            <Link
              key={event.event_id}
              href={`/dashboard/event/${event.event_id}`}
              className="event-card group"
            >
              {/* Cover gradient */}
              <div
                className="event-cover"
                style={{ background: cardGradients[index % cardGradients.length] }}
              >
                {/* Subtle pattern overlay */}
                <div
                  className="absolute inset-0 opacity-[0.07]"
                  style={{
                    backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
                  }}
                />
              </div>

              {/* Dark overlay for text readability */}
              <div className="event-overlay" />

              {/* Badges */}
              <div className="event-badges">
                {event.photo_count > 0 ? (
                  <span className="event-badge">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <rect x="3" y="3" width="18" height="18" rx="2" />
                      <circle cx="8.5" cy="8.5" r="1.5" />
                      <polyline points="21 15 16 10 5 21" />
                    </svg>
                    {event.photo_count}
                  </span>
                ) : null}
                {event.face_count > 0 ? (
                  <span className="event-badge">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <circle cx="12" cy="8" r="4" />
                      <path d="M5 20c0-4 3.5-7 7-7s7 3 7 7" />
                    </svg>
                    {event.face_count}
                  </span>
                ) : null}
              </div>

              {/* Content */}
              <div className="event-content">
                <h3 className="text-lg font-bold leading-tight">{event.event_name}</h3>
                <p className="mt-1 text-xs opacity-70">{formatDateTime(event.created_at)}</p>
                <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                  Open workspace
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M3 8h10M9 4l4 4-4 4" />
                  </svg>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
