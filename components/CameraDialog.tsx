"use client";

import { useEffect, useRef, useState } from "react";
import { captureFrame } from "@/lib/camera";

type Props = { onCapture: (f: File) => void; onClose: () => void; onFallback: () => void };

/** Kamera di dalam halaman, untuk laptop dan HP (lihat canUseInPageCamera). */
export default function CameraDialog({ onCapture, onClose, onFallback }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<"membuka" | "siap" | "gagal">("membuka");
  const [taking, setTaking] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then(async (s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          await video.current.play().catch(() => {});
        }
        setStatus("siap");
      })
      .catch(() => !cancelled && setStatus("gagal"));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  async function take() {
    if (!video.current || !video.current.videoWidth) return;
    setTaking(true);
    try {
      onCapture(await captureFrame(video.current));
    } finally {
      setTaking(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4" role="dialog" aria-modal="true" aria-label="Ambil foto dengan kamera">
      <div className="w-full max-w-2xl rounded-sm bg-paper p-4 ring-1 ring-ink/10 sm:p-5">
        <div className="relative flex aspect-[3/4] max-h-[70vh] w-full items-center justify-center overflow-hidden rounded-sm bg-ink sm:aspect-video">
          <video ref={video} playsInline muted className={`h-full w-full object-contain ${status === "siap" ? "" : "hidden"}`} />
          {status === "membuka" && <p className="text-sm text-paper/70">Membuka kamera…</p>}
          {status === "gagal" && (
            <div className="px-6 text-center" role="alert">
              <p className="text-sm text-paper/80">
                Kamera tidak dapat diakses. Izinkan akses kamera di peramban, atau gunakan kamera bawaan perangkat.
              </p>
              <button type="button" className="btn-secondary btn-sm mt-4" onClick={onFallback}>
                Buka kamera bawaan
              </button>
            </div>
          )}
        </div>
        <div className="mt-4 flex justify-end gap-3">
          <button type="button" className="btn-secondary btn-sm" onClick={onClose}>
            Batal
          </button>
          <button type="button" className="btn-primary btn-sm" onClick={take} disabled={status !== "siap" || taking}>
            Ambil foto
          </button>
        </div>
      </div>
    </div>
  );
}
