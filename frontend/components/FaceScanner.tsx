"use client";

import { useMutation } from "@tanstack/react-query";
import { ChangeEvent, useState } from "react";

import { PhotoItem, searchFace, SearchScope, searchTwoFaces } from "@/lib/api";

interface FaceScannerProps {
  searchScope: SearchScope | string;
  onResults: (photos: PhotoItem[]) => void;
  onReset: () => void;
  title?: string;
  subtitle?: string;
  singleButtonLabel?: string;
  dualButtonLabel?: string;
  initialMessage?: string;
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
}: FaceScannerProps): JSX.Element {
  const [selfie, setSelfie] = useState<File | null>(null);
  const [secondSelfie, setSecondSelfie] = useState<File | null>(null);
  const [message, setMessage] = useState(initialMessage);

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
      setMessage(`Found ${photos.length} photos.`);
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
      setMessage(`Found ${photos.length} photos containing both people.`);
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
    <section className="glass rounded-2xl p-5 shadow-card sm:p-6">
      <h2 className="font-[var(--font-space)] text-xl font-semibold text-ink">{title}</h2>
      <p className="mt-2 text-sm text-slate-600">
        {subtitle}
      </p>

      <div className="mt-4 space-y-4">
        <label className="block text-sm font-medium text-slate-700">
          Your selfie
          <input
            type="file"
            accept="image/*"
            onChange={onSingleSelfieChange}
            className="focusable mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Second selfie (optional)
          <input
            type="file"
            accept="image/*"
            onChange={onSecondSelfieChange}
            className="focusable mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </label>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => searchOneMutation.mutate()}
          disabled={!selfie || pending}
          className="focusable rounded-xl bg-sea px-4 py-2 text-sm font-semibold text-white transition hover:bg-sea/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {searchOneMutation.isPending ? "Searching..." : singleButtonLabel}
        </button>
        <button
          type="button"
          onClick={() => searchTwoMutation.mutate()}
          disabled={!selfie || !secondSelfie || pending}
          className="focusable rounded-xl bg-ember px-4 py-2 text-sm font-semibold text-white transition hover:bg-ember/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {searchTwoMutation.isPending ? "Searching two faces..." : dualButtonLabel}
        </button>
        <button
          type="button"
          onClick={() => {
            onReset();
            setMessage("Showing all photos.");
          }}
          className="focusable rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Reset
        </button>
      </div>

      <p className="mt-4 rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700">{message}</p>
    </section>
  );
}
