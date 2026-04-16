"use client";

import { useCallback, useMemo, useState } from "react";
import { useDropzone } from "react-dropzone";

import { PhotoItem, uploadPhotos } from "@/lib/api";
import { compressImage } from "@/lib/compression";

import { processLocalColorGrading } from "@/lib/image-processing";

interface PhotoUploaderProps {
  eventId: string;
  onUploaded: (photos: PhotoItem[]) => void;
}

const BATCH_SIZE = 20;

export function PhotoUploader({ eventId, onUploaded }: PhotoUploaderProps): JSX.Element {
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState("Drop photos to start upload");

  const uploadBatch = useCallback(
    async (batch: File[]): Promise<void> => {
      const result = await uploadPhotos(eventId, batch);
      onUploaded(result.uploaded);
    },
    [eventId, onUploaded],
  );

  const handleFiles = useCallback(
    async (files: File[]): Promise<void> => {
      if (files.length === 0) {
        return;
      }

      setUploading(true);
      setStatus(`Processing ${files.length} images locally (RAW to JPG + Color Grading)...`);

      try {
        const processed: File[] = [];
        const skipped: string[] = [];
        for (let index = 0; index < files.length; index += 1) {
          const file = files[index];
          try {
            setStatus(`Color grading image ${index + 1}/${files.length}...`);
            const gradedFile = await processLocalColorGrading(file);

            setStatus(`Compressing image ${index + 1}/${files.length}...`);
            const compressedFile = await compressImage(gradedFile);
            processed.push(compressedFile);
          } catch (error) {
            console.warn(`Skipping unsupported image ${file.name}`, error);
            skipped.push(file.name);
          }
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
          setStatus(`Uploading batch ${Math.floor(index / BATCH_SIZE) + 1}...`);
          await uploadBatch(batch);
        }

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
    },
    disabled: uploading,
  });

  const borderClassName = useMemo(
    () => (dropzone.isDragActive ? "border-pine bg-pine/10" : "border-slate-300 bg-white/70"),
    [dropzone.isDragActive],
  );

  return (
    <section className="glass rounded-2xl p-5 shadow-card sm:p-6">
      <h2 className="font-[var(--font-space)] text-xl font-semibold text-ink">Photo Uploader</h2>
      <p className="mt-2 text-sm text-slate-600">
        Images are compressed in your browser first (max 3000px, JPEG quality 0.8).
      </p>

      <div
        {...dropzone.getRootProps()}
        className={`mt-4 cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition ${borderClassName}`}
      >
        <input {...dropzone.getInputProps()} />
        <p className="text-sm font-medium text-slate-700">
          {dropzone.isDragActive ? "Drop photos to upload" : "Drag and drop images here, or click to select"}
        </p>
        <p className="mt-2 text-xs text-slate-500">Batch upload with async face processing</p>
      </div>

      <p className="mt-4 rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700">{status}</p>
      {uploading ? <p className="mt-2 text-xs text-ember">Please keep this tab open during upload.</p> : null}
    </section>
  );
}
