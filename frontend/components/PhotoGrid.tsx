"use client";

import { PhotoItem } from "@/lib/api";
import { formatDate } from "@/lib/format";

interface PhotoGridProps {
  photos: PhotoItem[];
}

export function PhotoGrid({ photos }: PhotoGridProps): JSX.Element {
  if (photos.length === 0) {
    return (
      <div className="glass rounded-2xl p-8 text-center text-sm text-slate-600 shadow-card">
        No photos yet. Upload images or run a search.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {photos.map((photo) => {
        const preview = photo.thumbnail_url || photo.image_url;
        return (
          <article key={photo.photo_id} className="glass overflow-hidden rounded-xl shadow-card">
            <img src={preview} alt="Event" className="h-48 w-full object-cover" loading="lazy" />
            <div className="flex items-center justify-between gap-2 p-2">
              <time className="truncate text-xs text-slate-500">
                {formatDate(photo.created_at)}
              </time>
              <a
                href={photo.image_url}
                download
                target="_blank"
                rel="noreferrer"
                className="rounded-md bg-pine px-2 py-1 text-xs font-semibold text-white hover:bg-pine/90"
              >
                Download
              </a>
            </div>
          </article>
        );
      })}
    </div>
  );
}
