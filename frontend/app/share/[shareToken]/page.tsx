"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import { FaceScanner } from "@/components/FaceScanner";
import { PhotoGrid } from "@/components/PhotoGrid";
import { UniqueFaces } from "@/components/UniqueFaces";
import { getPersonsInPhotosShared, PersonInPhotosItem } from "@/lib/api";
import { getSharedEvent, listSharedEventPhotos, PhotoItem } from "@/lib/api";

interface SharePageProps {
  params: {
    shareToken: string;
  };
}

export default function SharePage({ params }: SharePageProps): JSX.Element {
  const [searchResults, setSearchResults] = useState<PhotoItem[] | null>(null);
  const [selectedCompanion, setSelectedCompanion] = useState<PhotoItem[] | null>(null);
  const [primaryPersonId, setPrimaryPersonId] = useState<string | null>(null);

  const eventQuery = useQuery({
    queryKey: ["shared-event", params.shareToken],
    queryFn: () => getSharedEvent(params.shareToken),
    retry: false,
  });

  const photosQuery = useQuery<PhotoItem[]>({
    queryKey: ["shared-event-photos", params.shareToken],
    queryFn: () => listSharedEventPhotos(params.shareToken),
    enabled: !!eventQuery.data,
    retry: false,
  });

  const photos = useMemo(() => photosQuery.data ?? [], [photosQuery.data]);
  const activePhotos = useMemo(
    () => selectedCompanion ?? searchResults ?? photos,
    [photos, searchResults, selectedCompanion],
  );
  const displayedPhotos = useMemo(
    () => activePhotos,
    [activePhotos],
  );
  const searchResultPhotoIds = useMemo(
    () => (searchResults ?? []).map((photo) => photo.photo_id),
    [searchResults],
  );

  const primaryCandidatesQuery = useQuery<PersonInPhotosItem[]>({
    queryKey: ["primary-person-candidates", params.shareToken, searchResultPhotoIds.join(",")],
    queryFn: () => getPersonsInPhotosShared(params.shareToken, searchResultPhotoIds),
    enabled: searchResultPhotoIds.length > 0,
    retry: false,
  });

  const activePrimaryPerson = useMemo(() => {
    if (!searchResults) {
      return null;
    }
    const candidates = primaryCandidatesQuery.data ?? [];
    if (candidates.length === 0) {
      return null;
    }
    if (primaryPersonId) {
      const exact = candidates.find((candidate) => candidate.person_id === primaryPersonId);
      if (exact) {
        return exact;
      }
    }
    return candidates[0] ?? null;
  }, [primaryCandidatesQuery.data, primaryPersonId, searchResults]);

  if (eventQuery.isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <div className="text-center animate-fade-in">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="mx-auto mb-3 text-sea" style={{ animation: "spin-slow 2s linear infinite" }}>
            <path d="M21 12a9 9 0 11-6.219-8.56" />
          </svg>
          <p className="text-sm text-slate-600">Loading event...</p>
        </div>
      </main>
    );
  }

  if (eventQuery.error || !eventQuery.data) {
    return (
      <main className="flex min-h-screen items-center justify-center px-6">
        <div className="glass-strong rounded-2xl p-10 text-center shadow-card animate-fade-in">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="mx-auto mb-3 text-red-400">
            <circle cx="12" cy="12" r="10" />
            <line x1="15" y1="9" x2="9" y2="15" />
            <line x1="9" y1="9" x2="15" y2="15" />
          </svg>
          <p className="text-lg font-semibold text-ink">Invalid share link</p>
          <p className="mt-2 text-sm text-slate-600">
            This link may have expired or the share code is incorrect.
          </p>
          <Link
            href="/guest"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sea to-sea-light px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:shadow-md"
          >
            Try another code
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-6 py-8 sm:px-10">
      <header className="mb-8 flex flex-col gap-3 animate-fade-in">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ember">
              Guest Gallery
            </p>
            <h1 className="font-[var(--font-space)] text-2xl font-bold text-ink sm:text-4xl">
              {eventQuery.data.event_name}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Take a selfie or upload a photo of yourself to find all photos you appear in.
            </p>
          </div>
          <Link
            href="/guest"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 underline-offset-4 hover:underline"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M13 8H3M7 4l-4 4 4 4" />
            </svg>
            Back
          </Link>
        </div>
      </header>

      <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <FaceScanner
          searchScope={{ shareToken: params.shareToken }}
          title="1. Find Your Face"
          subtitle="Take a selfie to get your photo set. Then optionally pick a companion."
          singleButtonLabel="Find my photos"
          dualButtonLabel="Find with second selfie"
          initialMessage="Start with your selfie to unlock companion filtering."
          showCamera={true}
          onResults={(results) => {
            setSearchResults(results);
            setSelectedCompanion(null);
            setPrimaryPersonId(null);
          }}
          onReset={() => {
            setSearchResults(null);
            setSelectedCompanion(null);
            setPrimaryPersonId(null);
          }}
        />

        {searchResults ? (
          <section className="glass-strong rounded-2xl p-5 shadow-card sm:p-6 animate-fade-in">
            <h2 className="font-[var(--font-space)] text-xl font-semibold text-ink">Your Detected Identity</h2>
            <p className="mt-2 text-sm text-slate-600">
              We inferred this from your photo set. Switch if needed before selecting a companion.
            </p>
            {primaryCandidatesQuery.isLoading ? (
              <div className="mt-3 space-y-2">
                <div className="skeleton h-14 rounded-xl" />
                <div className="skeleton h-14 rounded-xl" />
              </div>
            ) : null}
            {primaryCandidatesQuery.error ? (
              <p className="mt-3 text-sm text-red-600">Could not resolve identities from your photos.</p>
            ) : null}
            {activePrimaryPerson ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {(primaryCandidatesQuery.data ?? []).map((candidate, index) => {
                  const name = candidate.label?.trim() || `Person ${index + 1}`;
                  const selected = candidate.person_id === activePrimaryPerson.person_id;
                  return (
                    <button
                      key={candidate.person_id}
                      type="button"
                      className={`rounded-xl border px-4 py-3 text-left text-sm transition ${
                        selected
                          ? "border-sea bg-sea/10 text-ink shadow-sm"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                      onClick={() => {
                        setPrimaryPersonId(candidate.person_id);
                        setSelectedCompanion(null);
                      }}
                    >
                      <p className="font-semibold">{name}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Appears in {candidate.photos_with_person} of your photos
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </section>
        ) : null}

        <UniqueFaces
          shareToken={params.shareToken}
          photos={photos}
          mode={searchResults ? "in-photos" : "all"}
          contextPhotoIds={searchResultPhotoIds}
          primaryPersonId={activePrimaryPerson?.person_id ?? null}
          onSelectPerson={() => {}}
          title={searchResults ? "2. Pick Companion" : "Detected People"}
          subtitle={
            searchResults
              ? "Choose someone to keep only photos where both of you appear."
              : "Browse detected people in the full gallery."
          }
          emptyMessage={
            searchResults
              ? "Run 'Find my photos' first, then companion choices will appear here."
              : "No faces extracted yet for this event."
          }
          clearLabel={searchResults ? "Show my photos only" : "Show all photos"}
          onSelectSearch={(results) => setSelectedCompanion(results)}
          onClearSelection={() => setSelectedCompanion(null)}
        />
      </section>

      <section className="mt-8 animate-fade-in" style={{ animationDelay: "160ms" }}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-[var(--font-space)] text-2xl font-semibold text-ink">
            {selectedCompanion
              ? "Photos With Both People"
              : searchResults
                ? "Your Photos"
                : "All Photos"}
          </h2>
          {searchResults || selectedCompanion ? (
            <button
              type="button"
              onClick={() => {
                setSearchResults(null);
                setSelectedCompanion(null);
                setPrimaryPersonId(null);
              }}
              className="focusable rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Show all photos
            </button>
          ) : null}
        </div>

        {photosQuery.isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="skeleton h-48 rounded-xl" />
            ))}
          </div>
        ) : null}
        {photosQuery.error ? (
          <p className="text-red-700">
            Unable to load photos for this share link.
          </p>
        ) : null}
        <PhotoGrid photos={displayedPhotos} />
      </section>
    </main>
  );
}
