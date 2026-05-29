"use client";

import { useCallback, useMemo, useState } from "react";
import { useDropzone } from "react-dropzone";

import { PhotoItem, uploadPhotos } from "@/lib/api";
import { compressImage } from "@/lib/compression";
import { processLocalColorGrading, isRawFormat, isBrowserDecodable } from "@/lib/image-processing";

interface PhotoUploaderProps {
  eventId: string;
  onUploaded: (photos: PhotoItem[]) => void;
}

interface FileStatus {
  name: string;
  state: "pending" | "grading" | "compressing" | "done" | "skipped" | "error";
  error?: string;
}

const BATCH_SIZE = 20;

export function PhotoUploader({ eventId, onUploaded }: PhotoUploaderProps): JSX.Element {
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState("Drop photos to start upload");
  const [fileStatuses, setFileStatuses] = useState<FileStatus[]>([]);
  const [progress, setProgress] = useState(0);

  const uploadBatch = useCallback(
    async (batch: File[]): Promise<void> => {
      const result = await uploadPhotos(eventId, batch);
      onUploaded(result.uploaded);
    },
    [eventId, onUploaded],
  );

  const updateFileStatus = (index: number, update: Partial<FileStatus>): void => {
    setFileStatuses((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], ...update };
      return next;
    });
  };

  const handleFiles = useCallback(
    async (files: File[]): Promise<void> => {
      if (files.length === 0) {
        return;
      }

      setUploading(true);
      setProgress(0);
      setFileStatuses(files.map((f) => ({ name: f.name, state: "pending" })));
      setStatus(`Processing ${files.length} images...`);

      try {
        const processed: File[] = [];
        const skipped: string[] = [];
        for (let index = 0; index < files.length; index += 1) {
          const file = files[index];
          try {
            // Check for RAW formats
            if (isRawFormat(file.name)) {
              if (!isBrowserDecodable(file.name)) {
                updateFileStatus(index, { state: "skipped", error: "Unsupported RAW format" });
                skipped.push(file.name);
                setProgress(((index + 1) / files.length) * 50);
                continue;
              }
            }

            updateFileStatus(index, { state: "grading" });
            setStatus(`Color grading ${file.name} (${index + 1}/${files.length})...`);
            const gradedFile = await processLocalColorGrading(file);

            updateFileStatus(index, { state: "compressing" });
            setStatus(`Compressing ${file.name} (${index + 1}/${files.length})...`);
            const compressedFile = await compressImage(gradedFile);
            processed.push(compressedFile);
            updateFileStatus(index, { state: "done" });
          } catch (error) {
            console.warn(`Skipping unsupported image ${file.name}`, error);
            updateFileStatus(index, {
              state: "error",
              error: error instanceof Error ? error.message : "Processing failed",
            });
            skipped.push(file.name);
          }
          setProgress(((index + 1) / files.length) * 50);
        }

        if (processed.length === 0) {
          if (skipped.length > 0) {
            setStatus(
              `No files uploaded. ${skipped.length} file(s) failed local processing.`,
            );
            return;
          }
          setStatus("No files uploaded.");
          return;
        }

        for (let index = 0; index < processed.length; index += BATCH_SIZE) {
          const batch = processed.slice(index, index + BATCH_SIZE);
          const batchNum = Math.floor(index / BATCH_SIZE) + 1;
          const totalBatches = Math.ceil(processed.length / BATCH_SIZE);
          setStatus(`Uploading batch ${batchNum}/${totalBatches}...`);
          await uploadBatch(batch);
          setProgress(50 + ((index + BATCH_SIZE) / processed.length) * 50);
        }

        setProgress(100);
        if (skipped.length > 0) {
          setStatus(
            `Uploaded ${processed.length} photo(s). Skipped ${skipped.length} unsupported file(s).`,
          );
        } else {
          setStatus(`Uploaded ${processed.length} graded photos successfully!`);
        }
      } catch (e) {
        console.error("Upload error", e);
        setStatus("Upload failed. Please retry.");
      } finally {
        setUploading(false);
      }
    },
    [uploadBatch],
  );

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      void handleFiles(acceptedFiles);
    },
    [handleFiles],
  );

  const dropzone = useDropzone({
    onDrop,
    accept: {
      "image/*": [],
      "image/x-canon-cr2": [".cr2"],
      "image/x-canon-cr3": [".cr3"],
      "image/x-nikon-nef": [".nef"],
      "image/x-sony-arw": [".arw"],
      "image/x-adobe-dng": [".dng"],
      "image/x-fuji-raf": [".raf"],
      "image/x-panasonic-rw2": [".rw2"],
      "image/x-olympus-orf": [".orf"],
    },
    disabled: uploading,
  });

  const borderClassName = useMemo(
    () => (dropzone.isDragActive ? "border-pine bg-pine/10" : "border-slate-300 bg-white/70"),
    [dropzone.isDragActive],
  );

  const activeStatuses = fileStatuses.filter((s) => s.state !== "pending");

  return (
    <section className="glass-strong rounded-2xl p-5 shadow-card sm:p-6 animate-fade-in">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-[var(--font-space)] text-xl font-semibold text-ink">Photo Uploader</h2>
          <p className="mt-2 text-sm text-slate-600">
            Drop JPG, JPEG, PNG, or DNG files. Images are color-graded and compressed in your browser before upload.
          </p>
        </div>
        {uploading ? (
          <div className="flex h-8 w-8 items-center justify-center">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-sea" style={{ animation: "spin-slow 1.5s linear infinite" }}>
              <path d="M21 12a9 9 0 11-6.219-8.56" />
            </svg>
          </div>
        ) : null}
      </div>

      <div
        {...dropzone.getRootProps()}
        className={`mt-4 cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition-all ${borderClassName} ${
          uploading ? "pointer-events-none opacity-60" : "hover:border-sea hover:bg-sea/5"
        }`}
      >
        <input {...dropzone.getInputProps()} />
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="mx-auto mb-3 text-slate-400">
          <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" />
        </svg>
        <p className="text-sm font-medium text-slate-700">
          {dropzone.isDragActive ? "Drop photos to upload" : "Drag and drop images here, or click to select"}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          Supports JPG, PNG, DNG · Batch upload with async face processing
        </p>
      </div>

      {/* Progress bar */}
      {uploading ? (
        <div className="mt-4">
          <div className="progress-bar">
            <div
              className="progress-bar-fill"
              style={{ width: `${Math.min(progress, 100)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">{Math.round(progress)}% complete</p>
        </div>
      ) : null}

      {/* Status message */}
      <div className={`mt-4 rounded-xl px-4 py-3 text-sm ${
        status.includes("successfully") || status.includes("Uploaded")
          ? "bg-pine/10 text-pine"
          : status.includes("failed") || status.includes("No files")
            ? "bg-red-50 text-red-700"
            : "bg-slate-100 text-slate-700"
      }`}>
        {status}
      </div>

      {/* Per-file status */}
      {activeStatuses.length > 0 && uploading ? (
        <div className="mt-3 max-h-32 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3">
          {fileStatuses.map((fs, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              {fs.state === "done" ? (
                <span className="text-pine">✓</span>
              ) : fs.state === "skipped" || fs.state === "error" ? (
                <span className="text-red-500">✗</span>
              ) : fs.state === "pending" ? (
                <span className="text-slate-300">○</span>
              ) : (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-sea" style={{ animation: "spin-slow 1s linear infinite" }}>
                  <path d="M21 12a9 9 0 11-6.219-8.56" />
                </svg>
              )}
              <span className="truncate text-slate-600">{fs.name}</span>
              {fs.error ? <span className="text-red-500">— {fs.error}</span> : null}
            </div>
          ))}
        </div>
      ) : null}

      {uploading ? (
        <p className="mt-2 text-xs text-ember">Please keep this tab open during upload.</p>
      ) : null}
    </section>
  );
}
