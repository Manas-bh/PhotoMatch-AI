"use client";

import { useCallback, useEffect, useState } from "react";

import { PhotoItem } from "@/lib/api";
import { formatDate } from "@/lib/format";

interface PhotoGridProps {
  photos: PhotoItem[];
}

export function PhotoGrid({ photos }: PhotoGridProps): JSX.Element {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState(false);

  const closeLightbox = useCallback(() => setLightboxIndex(null), []);

  const navigateLightbox = useCallback(
    (direction: 1 | -1) => {
      setLightboxIndex((current) => {
        if (current === null) return null;
        const next = current + direction;
        if (next < 0 || next >= photos.length) return current;
        return next;
      });
    },
    [photos.length],
  );

  useEffect(() => {
    if (lightboxIndex === null) return;
    const handler = (e: KeyboardEvent): void => {
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") navigateLightbox(-1);
      if (e.key === "ArrowRight") navigateLightbox(1);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [lightboxIndex, closeLightbox, navigateLightbox]);

  const toggleSelect = (photoId: string): void => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(photoId)) {
        next.delete(photoId);
      } else {
        next.add(photoId);
      }
      return next;
    });
  };

  const handleBulkDownload = (): void => {
    const selectedPhotos = photos.filter((p) => selectedIds.has(p.photo_id));
    selectedPhotos.forEach((photo) => {
      const a = document.createElement("a");
      a.href = photo.image_url;
      a.download = "";
      a.target = "_blank";
      a.rel = "noreferrer";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });
  };

  if (photos.length === 0) {
    return (
      <div className="glass-strong rounded-2xl p-10 text-center shadow-card animate-fade-in">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" className="mx-auto mb-3 text-slate-300">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <polyline points="21 15 16 10 5 21" />
        </svg>
        <p className="text-sm text-slate-500">No photos yet. Upload images or run a search.</p>
      </div>
    );
  }

  return (
    <>
      {/* Controls bar */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          {photos.length} photo{photos.length !== 1 ? "s" : ""}
          {selectMode && selectedIds.size > 0 ? ` · ${selectedIds.size} selected` : ""}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectMode(!selectMode);
              if (selectMode) setSelectedIds(new Set());
            }}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              selectMode
                ? "border-sea bg-sea/10 text-sea"
                : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {selectMode ? "Cancel" : "Select"}
          </button>
          {selectMode && selectedIds.size > 0 ? (
            <button
              type="button"
              onClick={handleBulkDownload}
              className="rounded-lg bg-pine px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-pine/90"
            >
              Download {selectedIds.size}
            </button>
          ) : null}
        </div>
      </div>

      {/* Photo grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 stagger-children">
        {photos.map((photo, index) => {
          const preview = photo.thumbnail_url || photo.image_url;
          const isSelected = selectedIds.has(photo.photo_id);
          return (
            <article
              key={photo.photo_id}
              className={`group glass overflow-hidden rounded-xl shadow-card transition-all ${
                isSelected ? "ring-2 ring-sea ring-offset-2" : ""
              }`}
            >
              <div className="relative cursor-pointer overflow-hidden">
                <img
                  src={preview}
                  alt="Event photo"
                  className="h-48 w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  loading="lazy"
                  onClick={() => {
                    if (selectMode) {
                      toggleSelect(photo.photo_id);
                    } else {
                      setLightboxIndex(index);
                    }
                  }}
                />

                {/* Hover overlay */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100" />

                {/* Select checkbox */}
                {selectMode ? (
                  <button
                    type="button"
                    onClick={() => toggleSelect(photo.photo_id)}
                    className={`absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-md border-2 transition ${
                      isSelected
                        ? "border-sea bg-sea text-white"
                        : "border-white/80 bg-white/50 backdrop-blur-sm"
                    }`}
                  >
                    {isSelected ? (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    ) : null}
                  </button>
                ) : null}

                {/* Download button on hover */}
                {!selectMode ? (
                  <a
                    href={photo.image_url}
                    download
                    target="_blank"
                    rel="noreferrer"
                    className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-slate-700 opacity-0 shadow-sm backdrop-blur-sm transition-opacity hover:bg-white group-hover:opacity-100"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" />
                    </svg>
                  </a>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                <time className="truncate text-xs text-slate-500">
                  {formatDate(photo.created_at)}
                </time>
              </div>
            </article>
          );
        })}
      </div>

      {/* Lightbox */}
      {lightboxIndex !== null && photos[lightboxIndex] ? (
        <div
          className="lightbox-overlay"
          onClick={closeLightbox}
          role="dialog"
          aria-label="Photo lightbox"
        >
          <div
            className="relative max-h-[90vh] max-w-[90vw] animate-fade-in-scale"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={photos[lightboxIndex].image_url}
              alt="Full resolution"
              className="max-h-[85vh] max-w-[85vw] rounded-xl object-contain shadow-2xl"
            />

            {/* Controls */}
            <div className="absolute -bottom-14 left-1/2 flex -translate-x-1/2 items-center gap-3">
              <button
                type="button"
                onClick={() => navigateLightbox(-1)}
                disabled={lightboxIndex === 0}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-sm transition hover:bg-white/30 disabled:opacity-30"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </button>
              <span className="text-sm text-white/80">
                {lightboxIndex + 1} / {photos.length}
              </span>
              <button
                type="button"
                onClick={() => navigateLightbox(1)}
                disabled={lightboxIndex === photos.length - 1}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-sm transition hover:bg-white/30 disabled:opacity-30"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </button>
              <a
                href={photos[lightboxIndex].image_url}
                download
                target="_blank"
                rel="noreferrer"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-sm transition hover:bg-white/30"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" />
                </svg>
              </a>
            </div>

            {/* Close button */}
            <button
              type="button"
              onClick={closeLightbox}
              className="absolute -right-3 -top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-sm transition hover:bg-white/30"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
