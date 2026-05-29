"use client";

import { useMutation } from "@tanstack/react-query";
import { ChangeEvent, useState } from "react";

import { PhotoItem, searchFace, SearchScope, searchTwoFaces } from "@/lib/api";
import { SelfieCapture } from "@/components/SelfieCapture";

interface FaceScannerProps {
  searchScope: SearchScope | string;
  onResults: (photos: PhotoItem[]) => void;
  onReset: () => void;
  title?: string;
  subtitle?: string;
  singleButtonLabel?: string;
  dualButtonLabel?: string;
  initialMessage?: string;
  showCamera?: boolean;
}

export function FaceScanner({
  searchScope,
  onResults,
  onReset,
  title = "Face Search",
  subtitle = "Search this event by one face or two faces together.",
  singleButtonLabel = "Find my photos",
  dualButtonLabel = "Find photos with another person",
  initialMessage = "Upload a selfie to search event photos.",
  showCamera = false,
}: FaceScannerProps): JSX.Element {
  const [selfie, setSelfie] = useState<File | null>(null);
  const [secondSelfie, setSecondSelfie] = useState<File | null>(null);
  const [message, setMessage] = useState(initialMessage);
  const [showSecondInput, setShowSecondInput] = useState(false);

  const searchOneMutation = useMutation({
    mutationFn: async (): Promise<PhotoItem[]> => {
      if (!selfie) {
        throw new Error("Upload at least one selfie");
      }
      const response = await searchFace(searchScope, selfie);
      return response.photos;
    },
    onSuccess: (photos) => {
      onResults(photos);
      setMessage(`Found ${photos.length} photo${photos.length !== 1 ? "s" : ""}.`);
    },
    onError: (error) => {
      onReset();
      setMessage(
        error instanceof Error ? error.message : "No match found or face detection failed.",
      );
    },
  });

  const searchTwoMutation = useMutation({
    mutationFn: async (): Promise<PhotoItem[]> => {
      if (!selfie || !secondSelfie) {
        throw new Error("Upload both selfies");
      }
      const response = await searchTwoFaces(searchScope, selfie, secondSelfie);
      return response.photos;
    },
    onSuccess: (photos) => {
      onResults(photos);
      setMessage(`Found ${photos.length} photo${photos.length !== 1 ? "s" : ""} containing both people.`);
    },
    onError: (error) => {
      onReset();
      setMessage(
        error instanceof Error ? error.message : "Two-face search failed. Ensure both faces are clear.",
      );
    },
  });

  const onSingleSelfieChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0] ?? null;
    setSelfie(file);
  };

  const onSecondSelfieChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0] ?? null;
    setSecondSelfie(file);
  };

  const pending = searchOneMutation.isPending || searchTwoMutation.isPending;

  return (
    <section className="glass-strong rounded-2xl p-5 shadow-card sm:p-6 animate-fade-in">
      <h2 className="font-[var(--font-space)] text-xl font-semibold text-ink">{title}</h2>
      <p className="mt-2 text-sm text-slate-600">
        {subtitle}
      </p>

      <div className="mt-5 space-y-4">
        {/* Primary selfie input */}
        {showCamera ? (
          <div>
            <p className="mb-2 text-sm font-medium text-slate-700">Your selfie</p>
            <SelfieCapture
              onCapture={(file) => {
                setSelfie(file);
                setMessage("Selfie captured! Click search to find your photos.");
              }}
            />
          </div>
        ) : (
          <label className="block text-sm font-medium text-slate-700">
            Your selfie
            <input
              type="file"
              accept="image/*"
              capture="user"
              onChange={onSingleSelfieChange}
              className="focusable mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-sea/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-sea"
            />
          </label>
        )}

        {/* Toggle second face input */}
        {!showSecondInput ? (
          <button
            type="button"
            onClick={() => setShowSecondInput(true)}
            className="text-xs font-medium text-sea hover:text-pine transition-colors"
          >
            + Add second person&apos;s selfie
          </button>
        ) : (
          <label className="block text-sm font-medium text-slate-700 animate-fade-in">
            Second selfie (for finding photos with both people)
            <input
              type="file"
              accept="image/*"
              onChange={onSecondSelfieChange}
              className="focusable mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-ember/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ember"
            />
          </label>
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => searchOneMutation.mutate()}
          disabled={!selfie || pending}
          className="focusable btn-glow rounded-xl bg-gradient-to-r from-sea to-sea-light px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
        >
          {searchOneMutation.isPending ? (
            <span className="flex items-center gap-2">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="animate-spin">
                <path d="M21 12a9 9 0 11-6.219-8.56" />
              </svg>
              Searching...
            </span>
          ) : singleButtonLabel}
        </button>
        {showSecondInput ? (
          <button
            type="button"
            onClick={() => searchTwoMutation.mutate()}
            disabled={!selfie || !secondSelfie || pending}
            className="focusable rounded-xl bg-gradient-to-r from-ember to-ember-light px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
          >
            {searchTwoMutation.isPending ? "Searching..." : dualButtonLabel}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            onReset();
            setMessage("Showing all photos.");
          }}
          className="focusable rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          Reset
        </button>
      </div>

      {/* Status message */}
      <div className={`mt-4 rounded-xl px-4 py-3 text-sm ${
        message.startsWith("Found")
          ? "bg-pine/10 text-pine"
          : message.includes("failed") || message.includes("error")
            ? "bg-red-50 text-red-700"
            : "bg-slate-100 text-slate-700"
      }`}>
        {message}
      </div>
    </section>
  );
}
