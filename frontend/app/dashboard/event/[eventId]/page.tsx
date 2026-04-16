"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { FaceScanner } from "@/components/FaceScanner";
import { PhotoGrid } from "@/components/PhotoGrid";
import { PhotoUploader } from "@/components/PhotoUploader";
import { UniqueFaces } from "@/components/UniqueFaces";
import {
  getPersonsInPhotosAdmin,
  getShareLink,
  listEventPhotos,
  PersonInPhotosItem,
  PhotoItem,
} from "@/lib/api";

interface EventPageProps {
  params: {
    eventId: string;
  };
}

export default function EventPage({ params }: EventPageProps): JSX.Element {
  const [uploadedPhotos, setUploadedPhotos] = useState<PhotoItem[]>([]);
  const [searchResults, setSearchResults] = useState<PhotoItem[] | null>(null);
  const [selectedCompanion, setSelectedCompanion] = useState<PhotoItem[] | null>(
    null,
  );
  const [primaryPersonId, setPrimaryPersonId] = useState<string | null>(null);
  const [shareLinkStatus, setShareLinkStatus] = useState<"idle" | "copied" | "failed">("idle");

  const photosQuery = useQuery<PhotoItem[]>({
    queryKey: ["event-photos", params.eventId],
    queryFn: () => listEventPhotos(params.eventId),
    retry: false,
  });

  const shareLinkQuery = useQuery<{ share_url: string }>({
    queryKey: ["event-share-link", params.eventId],
    queryFn: () => getShareLink(params.eventId),
    retry: false,
  });

  useEffect(() => {
    setUploadedPhotos([]);
    setSearchResults(null);
    setSelectedCompanion(null);
    setPrimaryPersonId(null);
    setShareLinkStatus("idle");
  }, [params.eventId]);

  const photos = useMemo(() => {
    const seen = new Set<string>();
    return [...uploadedPhotos, ...(photosQuery.data ?? [])].filter((photo) => {
      if (seen.has(photo.photo_id)) {
        return false;
      }
      seen.add(photo.photo_id);
      return true;
    });
  }, [photosQuery.data, uploadedPhotos]);

  const displayedPhotos = useMemo(
    () => selectedCompanion ?? searchResults ?? photos,
    [photos, searchResults, selectedCompanion],
  );
  const searchResultPhotoIds = useMemo(
    () => (searchResults ?? []).map((photo) => photo.photo_id),
    [searchResults],
  );

  const primaryCandidatesQuery = useQuery<PersonInPhotosItem[]>({
    queryKey: [
      "event-primary-person-candidates",
      params.eventId,
      searchResultPhotoIds.join(","),
    ],
    queryFn: () => getPersonsInPhotosAdmin(params.eventId, searchResultPhotoIds),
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

  const photosError =
    photosQuery.error instanceof Error
      ? photosQuery.error.message
      : "Unable to load photos for this event.";

  const shareLink = shareLinkQuery.data?.share_url ?? "";

  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl px-6 py-8 sm:px-10">
      <header className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sea">
            Event Workspace
          </p>
          <h1 className="text-2xl font-bold text-ink sm:text-4xl">
            Event {params.eventId}
          </h1>
        </div>
        <Link
          href="/dashboard"
          className="text-sm font-medium text-sea underline-offset-4 hover:underline"
        >
          Back to dashboard
        </Link>
      </header>

      <section className="mb-6 glass rounded-2xl p-5 shadow-card sm:p-6">
        <h2 className="font-[var(--font-space)] text-xl font-semibold text-ink">Guest Share Link</h2>
        <p className="mt-2 text-sm text-slate-600">
          Share this URL with guests so they can search from their selfie and filter by companion.
        </p>
        <div className="mt-4 flex flex-col gap-3 lg:flex-row">
          <input
            type="text"
            readOnly
            value={shareLink}
            placeholder={shareLinkQuery.isLoading ? "Generating share link..." : "Share link unavailable"}
            className="focusable w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          />
          <button
            type="button"
            disabled={!shareLink}
            onClick={async () => {
              if (!shareLink) {
                return;
              }
              try {
                await navigator.clipboard.writeText(shareLink);
                setShareLinkStatus("copied");
              } catch {
                setShareLinkStatus("failed");
              }
            }}
            className="focusable rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {shareLinkStatus === "copied" ? "Copied" : "Copy link"}
          </button>
          {shareLink ? (
            <a
              href={shareLink}
              target="_blank"
              rel="noreferrer"
              className="focusable inline-flex items-center justify-center rounded-xl bg-sea px-4 py-2 text-sm font-semibold text-white transition hover:bg-sea/90"
            >
              Open guest page
            </a>
          ) : null}
        </div>
        {shareLinkQuery.error ? (
          <p className="mt-3 text-sm text-red-700">Could not load the share link for this event.</p>
        ) : null}
        {shareLinkStatus === "failed" ? (
          <p className="mt-2 text-xs text-amber-700">Clipboard copy failed. You can still copy the link manually.</p>
        ) : null}
      </section>

      <section className="grid gap-6 lg:grid-cols-1">
        <FaceScanner
          searchScope={params.eventId}
          title="1. Search by Face"
          subtitle="Start with one selfie to find the guest's photos. Then optionally add a second face or pick a detected person below."
          singleButtonLabel="Find guest photos"
          dualButtonLabel="Find with second selfie"
          initialMessage="Upload selfie to start guest retrieval."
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
        <PhotoUploader
          eventId={params.eventId}
          onUploaded={(newPhotos) => {
            setUploadedPhotos((current) => [...newPhotos, ...current]);
          }}
        />
        {searchResults ? (
          <section className="glass rounded-2xl p-5 shadow-card sm:p-6">
            <h2 className="font-[var(--font-space)] text-xl font-semibold text-ink">Guest Primary Identity</h2>
            <p className="mt-2 text-sm text-slate-600">
              We inferred identities from the current guest result set. Select the guest identity before choosing a companion.
            </p>
            {primaryCandidatesQuery.isLoading ? (
              <p className="mt-3 text-sm text-slate-500">Resolving identities in guest photos...</p>
            ) : null}
            {primaryCandidatesQuery.error ? (
              <p className="mt-3 text-sm text-red-600">Could not resolve identities from guest results.</p>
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
                      className={`rounded-xl border px-3 py-2 text-left text-sm transition ${
                        selected
                          ? "border-sea bg-sea/10 text-ink"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                      onClick={() => {
                        setPrimaryPersonId(candidate.person_id);
                        setSelectedCompanion(null);
                      }}
                    >
                      <p className="font-semibold">{name}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Appears in {candidate.photos_with_person} guest photos
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : null}
            {!primaryCandidatesQuery.isLoading && !primaryCandidatesQuery.error && !activePrimaryPerson ? (
              <p className="mt-3 text-sm text-slate-500">No identities found in the current guest result set yet.</p>
            ) : null}
          </section>
        ) : null}
        <UniqueFaces
          eventId={params.eventId}
          photos={photos}
          mode={searchResults ? "in-photos" : "all"}
          contextPhotoIds={searchResultPhotoIds}
          primaryPersonId={activePrimaryPerson?.person_id ?? null}
          title={searchResults ? "2. Add Companion Filter" : "Detected People"}
          subtitle={
            searchResults
              ? "Pick a person from the guest's result set to keep only photos where both appear together."
              : "Review detected identities and open their photos directly."
          }
          emptyMessage={
            searchResults
              ? "Run face search first to enable companion filtering."
              : "No faces extracted yet. Upload event photos and wait for indexing."
          }
          clearLabel={searchResults ? "Show guest photos only" : "Show all photos"}
          onSelectSearch={(results) => setSelectedCompanion(results)}
          onClearSelection={() => setSelectedCompanion(null)}
        />
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-2xl font-semibold text-ink">
            {selectedCompanion
              ? "Photos With Both People"
              : searchResults
                ? "Guest Search Results"
                : "All Event Photos"}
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
          <p className="text-slate-600">Loading photos...</p>
        ) : null}
        {photosQuery.error ? (
          <p className="text-red-700">{photosError}</p>
        ) : null}

        <PhotoGrid photos={displayedPhotos} />
      </section>
    </main>
  );
}
