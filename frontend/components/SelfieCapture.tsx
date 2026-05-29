"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface SelfieCaptureProps {
  onCapture: (file: File) => void;
  className?: string;
}

type CaptureState = "idle" | "camera" | "captured" | "fallback";

export function SelfieCapture({ onCapture, className = "" }: SelfieCaptureProps): JSX.Element {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<CaptureState>("idle");
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async (facing: "user" | "environment") => {
    stopStream();
    setCameraError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setState("camera");
    } catch (err) {
      console.warn("Camera access denied or unavailable", err);
      setCameraError("Camera not available. Use file upload instead.");
      setState("fallback");
    }
  }, [stopStream]);

  useEffect(() => {
    return () => {
      stopStream();
      if (capturedUrl) {
        URL.revokeObjectURL(capturedUrl);
      }
    };
  }, [stopStream, capturedUrl]);

  const handleOpenCamera = (): void => {
    void startCamera(facingMode);
  };

  const handleFlipCamera = (): void => {
    const next = facingMode === "user" ? "environment" : "user";
    setFacingMode(next);
    void startCamera(next);
  };

  const handleCapture = (): void => {
    const video = videoRef.current;
    if (!video) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0);
    stopStream();

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], "selfie.jpg", { type: "image/jpeg", lastModified: Date.now() });
        const url = URL.createObjectURL(blob);
        setCapturedUrl(url);
        setState("captured");
        onCapture(file);
      },
      "image/jpeg",
      0.9,
    );
  };

  const handleRetake = (): void => {
    if (capturedUrl) {
      URL.revokeObjectURL(capturedUrl);
      setCapturedUrl(null);
    }
    void startCamera(facingMode);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setCapturedUrl(url);
    setState("captured");
    onCapture(file);
  };

  return (
    <div className={`${className}`}>
      {/* Idle state — show the open camera button */}
      {state === "idle" && (
        <div className="flex flex-col items-center gap-4">
          <button
            type="button"
            onClick={handleOpenCamera}
            className="focusable group flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-slate-300 bg-white/70 px-8 py-8 transition-all hover:border-sea hover:bg-sea/5"
          >
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-sea to-pine text-white shadow-lg shadow-sea/20 transition-transform group-hover:scale-110">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
            </div>
            <span className="text-sm font-semibold text-slate-700">Take a Selfie</span>
            <span className="text-xs text-slate-500">Or upload a photo below</span>
          </button>
          <label className="focusable cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50">
            Upload photo instead
            <input type="file" accept="image/*" className="hidden" onChange={handleFileInput} />
          </label>
        </div>
      )}

      {/* Camera state — live preview */}
      {state === "camera" && (
        <div className="flex flex-col items-center gap-4">
          <div className="relative overflow-hidden rounded-2xl border-2 border-sea/30 shadow-lg">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="block h-64 w-64 object-cover sm:h-72 sm:w-72"
              style={{ transform: facingMode === "user" ? "scaleX(-1)" : "none" }}
            />
            {/* Camera overlay ring */}
            <div className="pointer-events-none absolute inset-0 rounded-2xl border-4 border-white/20" />
          </div>

          <div className="flex items-center gap-3">
            {/* Capture button */}
            <button
              type="button"
              onClick={handleCapture}
              className="focusable relative flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-lg shadow-sea/20 transition-transform hover:scale-105"
              aria-label="Capture selfie"
            >
              <div className="h-12 w-12 rounded-full bg-gradient-to-br from-sea to-pine" />
              <div className="absolute inset-0 rounded-full border-4 border-sea/30" style={{ animation: "pulse-ring 2s infinite" }} />
            </button>

            {/* Flip button */}
            <button
              type="button"
              onClick={handleFlipCamera}
              className="focusable flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-600 transition hover:bg-slate-50"
              aria-label="Switch camera"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M1 4v6h6M23 20v-6h-6" />
                <path d="M20.49 9A9 9 0 005.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 013.51 15" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Captured state — show preview */}
      {state === "captured" && capturedUrl && (
        <div className="flex flex-col items-center gap-4 animate-fade-in-scale">
          <div className="relative overflow-hidden rounded-2xl border-2 border-pine/20 shadow-lg">
            <img
              src={capturedUrl}
              alt="Captured selfie"
              className="block h-64 w-64 object-cover sm:h-72 sm:w-72"
            />
            <div className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-pine text-white">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRetake}
            className="focusable rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Retake
          </button>
        </div>
      )}

      {/* Fallback state — file upload only */}
      {state === "fallback" && (
        <div className="flex flex-col items-center gap-3">
          {cameraError ? (
            <p className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-700">{cameraError}</p>
          ) : null}
          <label className="focusable cursor-pointer rounded-xl border-2 border-dashed border-slate-300 bg-white/70 px-8 py-6 text-center transition hover:border-sea hover:bg-sea/5">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="mx-auto mb-2 text-slate-400">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" />
            </svg>
            <span className="text-sm font-semibold text-slate-700">Upload a photo of yourself</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleFileInput} />
          </label>
        </div>
      )}
    </div>
  );
}
