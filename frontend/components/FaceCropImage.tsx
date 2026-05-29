"use client";

import { useState } from "react";

interface BBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  score: number;
}

interface FaceCropImageProps {
  /** URL returned by the backend /faces/{face_id}/crop endpoint */
  faceCropUrl: string;
  size?: number;
  className?: string;
  alt?: string;
}

/**
 * Renders a face crop thumbnail loaded from the backend face crop endpoint.
 * Shows a skeleton shimmer while loading and a person silhouette on error.
 */
export function FaceCropImage({
  faceCropUrl,
  size = 80,
  className = "",
  alt = "Face",
}: FaceCropImageProps): JSX.Element {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  if (error) {
    return (
      <div
        className={`flex items-center justify-center rounded-2xl bg-slate-200 text-slate-400 ${className}`}
        style={{ width: size, height: size }}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="12" cy="8" r="4" />
          <path d="M5 20c0-4 3.5-7 7-7s7 3 7 7" />
        </svg>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden rounded-2xl ${className}`} style={{ width: size, height: size }}>
      {!loaded && (
        <div className="skeleton absolute inset-0" style={{ width: size, height: size }} />
      )}
      <img
        src={faceCropUrl}
        alt={alt}
        width={size}
        height={size}
        className={`block object-cover transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
        style={{ width: size, height: size }}
        onLoad={() => setLoaded(true)}
        onError={() => setError(true)}
      />
    </div>
  );
}
