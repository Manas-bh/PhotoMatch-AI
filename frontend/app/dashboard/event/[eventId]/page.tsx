"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useDropzone } from "react-dropzone";

import { FaceCropImage } from "@/components/FaceCropImage";
import { PhotoGrid } from "@/components/PhotoGrid";
import {
  getPersonsAdmin,
  getPersonPhotosAdmin,
  getShareLink,
  listEventPhotos,
  PersonItem,
  PhotoItem,
  uploadPhotos,
} from "@/lib/api";
import { compressImage } from "@/lib/compression";
import { processLocalColorGrading, isRawFormat, isBrowserDecodable } from "@/lib/image-processing";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "/api";
const BATCH_SIZE = 20;

interface EventPageProps {
  params: {
    eventId: string;
  };
}

export default function EventPage({ params }: EventPageProps): JSX.Element {
  const queryClient = useQueryClient();
  const [uploadedPhotos, setUploadedPhotos] = useState<PhotoItem[]>([]);
  const [activePerson, setActivePerson] = useState<string | null>(null);
  const [personPhotos, setPersonPhotos] = useState<PhotoItem[] | null>(null);
  const [personPhotosLoading, setPersonPhotosLoading] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [showSharePopover, setShowSharePopover] = useState(false);

  const photosQuery = useQuery<PhotoItem[]>({
    queryKey: ["event-photos", params.eventId],
    queryFn: () => listEventPhotos(params.eventId),
    retry: false,
    refetchInterval: 15000,
  });

  const personsQuery = useQuery<PersonItem[]>({
    queryKey: ["event-persons", params.eventId],
    queryFn: () => getPersonsAdmin(params.eventId),
    retry: false,
    refetchInterval: 10000,
  });

  const shareLinkQuery = useQuery<{ share_url: string }>({
    queryKey: ["event-share-link", params.eventId],
    queryFn: () => getShareLink(params.eventId),
    retry: false,
  });

  useEffect(() => {
    setUploadedPhotos([]);
    setActivePerson(null);
    setPersonPhotos(null);
    setShowUpload(false);
    setShowSharePopover(false);
  }, [params.eventId]);

  const photos = useMemo(() => {
    const seen = new Set<string>();
    return [...uploadedPhotos, ...(photosQuery.data ?? [])].filter((p) => {
      if (seen.has(p.photo_id)) return false;
      seen.add(p.photo_id);
      return true;
    });
  }, [photosQuery.data, uploadedPhotos]);

  const displayedPhotos = useMemo(
    () => personPhotos ?? photos,
    [photos, personPhotos],
  );

  const sortedPersons = useMemo(
    () => [...(personsQuery.data ?? [])].sort((a, b) => b.face_count - a.face_count),
    [personsQuery.data],
  );

  const handleSelectPerson = useCallback(async (personId: string) => {
    if (activePerson === personId) {
      setActivePerson(null);
      setPersonPhotos(null);
      return;
    }
    setActivePerson(personId);
    setPersonPhotosLoading(true);
    try {
      const res = await getPersonPhotosAdmin(params.eventId, personId);
      setPersonPhotos(res.photos);
    } catch {
      setPersonPhotos(null);
    } finally {
      setPersonPhotosLoading(false);
    }
  }, [activePerson, params.eventId]);

  const clearFilter = useCallback(() => {
    setActivePerson(null);
    setPersonPhotos(null);
  }, []);

  // Upload handler
  const handleFiles = useCallback(async (files: File[]) => {
    if (files.length === 0) return;
    setUploading(true);
    setUploadProgress(0);
    setUploadStatus(`Processing ${files.length} images...`);

    const processed: File[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        if (isRawFormat(file.name) && !isBrowserDecodable(file.name)) {
          setUploadProgress(((i + 1) / files.length) * 50);
          continue;
        }
        setUploadStatus(`Grading ${file.name} (${i + 1}/${files.length})...`);
        const graded = await processLocalColorGrading(file);
        const compressed = await compressImage(graded);
        processed.push(compressed);
      } catch {
        // skip
      }
      setUploadProgress(((i + 1) / files.length) * 50);
    }

    if (processed.length === 0) {
      setUploadStatus("No files could be processed.");
      setUploading(false);
      return;
    }

    for (let i = 0; i < processed.length; i += BATCH_SIZE) {
      const batch = processed.slice(i, i + BATCH_SIZE);
      setUploadStatus(`Uploading batch ${Math.floor(i / BATCH_SIZE) + 1}...`);
      const result = await uploadPhotos(params.eventId, batch);
      setUploadedPhotos((cur) => [...result.uploaded, ...cur]);
      setUploadProgress(50 + ((i + BATCH_SIZE) / processed.length) * 50);
    }

    setUploadProgress(100);
    setUploadStatus(`Uploaded ${processed.length} photo(s) successfully!`);
    setUploading(false);
    void queryClient.invalidateQueries({ queryKey: ["event-photos", params.eventId] });
    void queryClient.invalidateQueries({ queryKey: ["event-persons", params.eventId] });
  }, [params.eventId, queryClient]);

  const dropzone = useDropzone({
    onDrop: (accepted) => void handleFiles(accepted),
    accept: { "image/*": [] },
    disabled: uploading,
  });

  const shareLink = shareLinkQuery.data?.share_url ?? "";
  const activePersonData = sortedPersons.find((p) => p.person_id === activePerson);

  return (
    <main className="flex min-h-screen flex-col">
      {/* Header */}
      <header className="border-b border-slate-100 bg-white/80 px-6 py-4 backdrop-blur-sm sm:px-8 animate-fade-in">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Link href="/dashboard" className="text-slate-400 hover:text-ink transition-colors">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </Link>
              <h1 className="truncate font-[var(--font-space)] text-xl font-bold text-ink sm:text-2xl">
                Event Workspace
              </h1>
            </div>
            <div className="mt-1.5 flex items-center gap-4 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <polyline points="21 15 16 10 5 21" />
                </svg>
                {photos.length} photos
              </span>
              <span className="inline-flex items-center gap-1">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M5 20c0-4 3.5-7 7-7s7 3 7 7" />
                </svg>
                {sortedPersons.length} people
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Share button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowSharePopover((s) => !s)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="18" cy="5" r="3" />
                  <circle cx="6" cy="12" r="3" />
                  <circle cx="18" cy="19" r="3" />
                  <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                  <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                </svg>
                Share
              </button>
              {showSharePopover ? (
                <div className="absolute right-0 top-full z-30 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl animate-scale-in">
                  <p className="mb-2 text-xs font-semibold text-ink">Guest Share Link</p>
                  <p className="mb-3 text-[11px] text-slate-500">Share this URL with guests to let them search by selfie.</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={shareLink}
                      placeholder={shareLinkQuery.isLoading ? "Generating..." : "Unavailable"}
                      className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700"
                    />
                    <button
                      type="button"
                      disabled={!shareLink}
                      onClick={async () => {
                        if (!shareLink) return;
                        try {
                          await navigator.clipboard.writeText(shareLink);
                          setShareCopied(true);
                          setTimeout(() => setShareCopied(false), 2000);
                        } catch { /* */ }
                      }}
                      className="shrink-0 rounded-lg bg-sea px-3 py-2 text-xs font-semibold text-white transition hover:bg-sea/90 disabled:opacity-50"
                    >
                      {shareCopied ? "✓ Copied" : "Copy"}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Upload toggle */}
            <button
              type="button"
              onClick={() => setShowUpload((s) => !s)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sea to-pine px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:shadow-md"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" />
              </svg>
              Upload
            </button>
          </div>
        </div>

        {/* Inline upload dropzone */}
        {showUpload ? (
          <div className="mt-4 animate-scale-in">
            <div
              {...dropzone.getRootProps()}
              className={`dropzone-compact ${dropzone.isDragActive ? "drag-active" : ""} ${uploading ? "pointer-events-none opacity-60" : ""}`}
            >
              <input {...dropzone.getInputProps()} />
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="mx-auto mb-2 text-slate-400">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" />
              </svg>
              <p className="text-xs font-medium text-slate-600">
                {dropzone.isDragActive ? "Drop to upload" : "Drag photos here or click to select"}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">JPG, PNG, DNG · Auto color grading + compression</p>
            </div>
            {uploading ? (
              <div className="mt-3">
                <div className="progress-bar">
                  <div className="progress-bar-fill" style={{ width: `${Math.min(uploadProgress, 100)}%` }} />
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">{uploadStatus}</p>
              </div>
            ) : uploadStatus ? (
              <p className={`mt-2 text-[11px] ${uploadStatus.includes("successfully") ? "text-pine" : "text-slate-500"}`}>
                {uploadStatus}
              </p>
            ) : null}
          </div>
        ) : null}
      </header>

      {/* Filter bar */}
      {activePerson ? (
        <div className="flex items-center gap-3 border-b border-slate-100 bg-white/60 px-6 py-3 sm:px-8 animate-fade-in">
          <span className="text-xs text-slate-500">Filtering by:</span>
          <button
            type="button"
            onClick={clearFilter}
            className="filter-chip active"
          >
            {activePersonData ? (
              <>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M5 20c0-4 3.5-7 7-7s7 3 7 7" />
                </svg>
                {activePersonData.label?.trim() || `Person`}
                <span className="chip-close">
                  <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </span>
              </>
            ) : "Person"}
          </button>
          {personPhotosLoading ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-sea" style={{ animation: "spin-slow 1s linear infinite" }}>
              <path d="M21 12a9 9 0 11-6.219-8.56" />
            </svg>
          ) : null}
        </div>
      ) : null}

      {/* Main content: Gallery + People sidebar */}
      <div className="flex flex-1">
        {/* Gallery (main) */}
        <section className="flex-1 overflow-y-auto px-6 py-6 sm:px-8">
          {photosQuery.isLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                <div key={i} className="skeleton h-40 rounded-xl" />
              ))}
            </div>
          ) : photos.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-slate-400">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <polyline points="21 15 16 10 5 21" />
                </svg>
              </div>
              <p className="text-sm font-semibold text-ink">No photos yet</p>
              <p className="mt-1 text-xs text-slate-500">Click &quot;Upload&quot; to add photos to this event.</p>
            </div>
          ) : (
            <PhotoGrid photos={displayedPhotos} />
          )}
        </section>

        {/* People sidebar */}
        <aside className="hidden w-[300px] shrink-0 border-l border-slate-100 bg-white/60 backdrop-blur-sm lg:block">
          <div className="sticky top-0 p-5">
            <h3 className="mb-1 font-[var(--font-space)] text-sm font-bold text-ink">People</h3>
            <p className="mb-4 text-[11px] text-slate-500">
              {sortedPersons.length} detected · Click to filter gallery
            </p>

            {personsQuery.isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="skeleton h-11 w-11 rounded-full" />
                    <div className="flex-1 space-y-1.5">
                      <div className="skeleton h-3 w-20" />
                      <div className="skeleton h-2.5 w-14" />
                    </div>
                  </div>
                ))}
              </div>
            ) : sortedPersons.length === 0 ? (
              <div className="rounded-xl bg-slate-50 p-4 text-center">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="mx-auto mb-2 text-slate-300">
                  <circle cx="12" cy="8" r="5" />
                  <path d="M3 21c0-4.97 4.03-9 9-9s9 4.03 9 9" />
                </svg>
                <p className="text-[11px] text-slate-500">No faces detected yet.<br />Upload photos and wait for processing.</p>
              </div>
            ) : (
              <div className="people-panel space-y-1" style={{ maxHeight: "calc(100vh - 160px)" }}>
                {/* All photos chip */}
                <button
                  type="button"
                  onClick={clearFilter}
                  className={`person-card w-full ${!activePerson ? "active" : ""}`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="3" width="7" height="7" />
                      <rect x="14" y="3" width="7" height="7" />
                      <rect x="14" y="14" width="7" height="7" />
                      <rect x="3" y="14" width="7" height="7" />
                    </svg>
                  </div>
                  <div className="min-w-0 text-left">
                    <p className="text-xs font-semibold text-ink">All Photos</p>
                    <p className="text-[11px] text-slate-500">{photos.length} total</p>
                  </div>
                </button>

                {sortedPersons.map((person, i) => {
                  const faceCropUrl = person.sample_face
                    ? `${API_BASE}/faces/${person.sample_face.face_id}/crop`
                    : null;
                  const name = person.label?.trim() || `Person ${i + 1}`;
                  const isActive = activePerson === person.person_id;

                  return (
                    <button
                      key={person.person_id}
                      type="button"
                      onClick={() => handleSelectPerson(person.person_id)}
                      className={`person-card w-full ${isActive ? "active" : ""}`}
                    >
                      {faceCropUrl ? (
                        <FaceCropImage
                          faceCropUrl={faceCropUrl}
                          size={44}
                          className="person-avatar"
                          alt={name}
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                            <circle cx="12" cy="8" r="4" />
                            <path d="M5 20c0-4 3.5-7 7-7s7 3 7 7" />
                          </svg>
                        </div>
                      )}
                      <div className="min-w-0 text-left">
                        <p className="truncate text-xs font-semibold text-ink">{name}</p>
                        <p className="text-[11px] text-slate-500">
                          {person.face_count} photo{person.face_count !== 1 ? "s" : ""}
                        </p>
                      </div>
                      {isActive ? (
                        <div className="ml-auto">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-sea">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </div>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Mobile people panel (shown via FAB) */}
      <MobilePeopleSheet
        persons={sortedPersons}
        activePerson={activePerson}
        onSelectPerson={handleSelectPerson}
        onClear={clearFilter}
        photoCount={photos.length}
      />
    </main>
  );
}

/* Mobile bottom sheet for people */
function MobilePeopleSheet({
  persons,
  activePerson,
  onSelectPerson,
  onClear,
  photoCount,
}: {
  persons: PersonItem[];
  activePerson: string | null;
  onSelectPerson: (id: string) => void;
  onClear: () => void;
  photoCount: number;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const API_BASE = process.env.NEXT_PUBLIC_API_URL || "/api";

  return (
    <>
      {/* FAB - mobile only */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fab lg:hidden"
        aria-label="Show people"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="8" r="4" />
          <path d="M5 20c0-4 3.5-7 7-7s7 3 7 7" />
        </svg>
        {persons.length > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-ember text-[10px] font-bold text-white">
            {persons.length}
          </span>
        ) : null}
      </button>

      {/* Sheet overlay */}
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden animate-fade-in" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <div
            className="absolute bottom-0 left-0 right-0 max-h-[70vh] overflow-y-auto rounded-t-3xl bg-white p-6 animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-300" />
            <h3 className="mb-4 font-[var(--font-space)] text-lg font-bold text-ink">
              People ({persons.length})
            </h3>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => { onClear(); setOpen(false); }}
                className={`person-card w-full ${!activePerson ? "active" : ""}`}
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="3" width="7" height="7" />
                    <rect x="14" y="3" width="7" height="7" />
                    <rect x="14" y="14" width="7" height="7" />
                    <rect x="3" y="14" width="7" height="7" />
                  </svg>
                </div>
                <div className="text-left">
                  <p className="text-xs font-semibold text-ink">All Photos</p>
                  <p className="text-[11px] text-slate-500">{photoCount} total</p>
                </div>
              </button>
              {persons.map((person, i) => {
                const faceCropUrl = person.sample_face
                  ? `${API_BASE}/faces/${person.sample_face.face_id}/crop`
                  : null;
                const name = person.label?.trim() || `Person ${i + 1}`;
                return (
                  <button
                    key={person.person_id}
                    type="button"
                    onClick={() => { onSelectPerson(person.person_id); setOpen(false); }}
                    className={`person-card w-full ${activePerson === person.person_id ? "active" : ""}`}
                  >
                    {faceCropUrl ? (
                      <FaceCropImage faceCropUrl={faceCropUrl} size={44} className="person-avatar" alt={name} />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <circle cx="12" cy="8" r="4" />
                          <path d="M5 20c0-4 3.5-7 7-7s7 3 7 7" />
                        </svg>
                      </div>
                    )}
                    <div className="text-left">
                      <p className="truncate text-xs font-semibold text-ink">{name}</p>
                      <p className="text-[11px] text-slate-500">{person.face_count} photos</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
