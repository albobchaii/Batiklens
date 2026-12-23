"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ALLOWED_EXT, ALLOWED_TYPES, MAX_UPLOAD_MB } from "@/lib/config";
import { motifs } from "@/lib/data";
import { DetectError, detectImage, loadModel, summarize, type DetectionResult, type SummaryItem } from "@/lib/detector";
import { drawDetections } from "@/lib/draw";
import { canUseInPageCamera, shrinkPhoto } from "@/lib/camera";
import CameraDialog from "./CameraDialog";

type State = "awal" | "pratinjau" | "memuat" | "berhasil" | "kosong" | "error";

const TIPS = [
  ["Tegak lurus", "Arahkan kamera lurus ke kain, jangan miring."],
  ["Cahaya cukup", "Hindari bayangan dan foto yang buram."],
  ["Isi bingkai", "Usahakan motif memenuhi sebagian besar foto."],
];

const pct = (c: number) => `${Math.round(c * 100)}%`;

function validate(file: File): string | null {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (!ALLOWED_TYPES.includes(file.type) && !ALLOWED_EXT.includes(ext)) return "Format harus JPG atau PNG.";
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return `Ukuran gambar maksimal ${MAX_UPLOAD_MB} MB.`;
  return null;
}

export default function DetectionTool() {
  const [state, setState] = useState<State>("awal");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [result, setResult] = useState<DetectionResult | null>(null);
  const [summary, setSummary] = useState<SummaryItem[]>([]);
  const [clientError, setClientError] = useState<string | null>(null);
  const [errorText, setErrorText] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const dropzone = useRef<HTMLDivElement>(null);
  const [model, setModel] = useState<"memuat" | "siap" | "gagal">("memuat");
  const [cameraOpen, setCameraOpen] = useState(false);

  // Muat model sejak halaman dibuka agar deteksi pertama tidak menunggu
  const prepareModel = useCallback(() => {
    setModel("memuat");
    loadModel().then(() => setModel("siap"), () => setModel("gagal"));
  }, []);
  useEffect(prepareModel, [prepareModel]);

  // Bersihkan object URL saat diganti
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  useEffect(() => () => { if (resultUrl) URL.revokeObjectURL(resultUrl); }, [resultUrl]);

  const handleFile = useCallback((f?: File | null) => {
    if (!f) return;
    const problem = validate(f);
    if (problem) return setClientError(problem);
    setClientError(null);
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
    setResultUrl(null);
    setResult(null);
    setState("pratinjau");
  }, []);

  // Foto dari kamera HP diperkecil dulu agar tidak ditolak karena melebihi batas ukuran
  async function handleCameraFile(f?: File | null) {
    if (!f) return;
    let photo: File = f;
    try { photo = await shrinkPhoto(f); } catch { /* biarkan validasi biasa yang memberi pesan */ }
    handleFile(photo);
  }

  function openCamera() {
    if (canUseInPageCamera()) setCameraOpen(true);
    else cameraInput.current?.click();
  }

  const closeCamera = useCallback(() => setCameraOpen(false), []);

  async function detect() {
    if (!file) return;
    setState("memuat");
    try {
      const res = await detectImage(file);
      setResult(res);
      if (!res.detections.length) return setState("kosong");
      setSummary(summarize(res.detections));
      setResultUrl(await drawDetections(file, res.detections));
      setState("berhasil");
    } catch (e) {
      setErrorText(e instanceof DetectError ? e.message : "Terjadi kesalahan saat mendeteksi. Coba lagi.");
      setState("error");
    }
  }

  function reset() {
    setFile(null);
    setPreviewUrl(null);
    setResultUrl(null);
    setResult(null);
    setSummary([]);
    setClientError(null);
    if (fileInput.current) fileInput.current.value = "";
    if (cameraInput.current) cameraInput.current.value = "";
    setState("awal");
    requestAnimationFrame(() => dropzone.current?.focus());
  }

  const busy = state === "memuat";
  const shownImage = state === "berhasil" && resultUrl ? resultUrl : previewUrl;
  const anyLow = summary.some((s) => s.lowConfidence);

  return (
    <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
      {/* ---------- Area kerja ---------- */}
      <div className="lg:sticky lg:top-24 lg:col-span-7">
        {clientError && (
          <p className="notice-error mb-4" role="alert">{clientError}</p>
        )}

        {state === "awal" ? (
          <div
            ref={dropzone}
            tabIndex={0}
            role="button"
            aria-label="Pilih foto kain batik. Seret foto ke sini atau tekan Enter untuk memilih file."
            onClick={(e) => { if (!(e.target as HTMLElement).closest("button")) fileInput.current?.click(); }}
            onKeyDown={(e) => {
              if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); fileInput.current?.click(); }
            }}
            onDragEnter={(e) => { e.preventDefault(); setDragging(true); }}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={(e) => { e.preventDefault(); setDragging(false); }}
            onDrop={(e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files[0]); }}
            className={`flex aspect-[4/3] cursor-pointer flex-col items-center justify-center rounded-sm border border-dashed px-6 text-center transition-colors ${
              dragging ? "border-sogan-500 bg-sogan-50" : "border-ink/25 bg-paper hover:border-ink/45"
            }`}
          >
            <svg className="h-7 w-7 text-ink/40" fill="none" stroke="currentColor" strokeWidth="1.4" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16.5V18a2 2 0 002 2h12a2 2 0 002-2v-1.5M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5" />
            </svg>
            <p className="mt-5 font-serif text-2xl">Seret foto kain batik ke sini</p>
            <p className="mt-1.5 text-sm text-ink/50">atau pilih dari perangkat</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button type="button" className="btn-primary btn-sm" onClick={() => fileInput.current?.click()}>
                Pilih file
              </button>
              <button type="button" className="btn-secondary btn-sm" onClick={openCamera}>
                Ambil foto
              </button>
            </div>
            <p className="num mt-8 text-[11px] uppercase tracking-[0.08em] text-ink/40">JPG · PNG · maks {MAX_UPLOAD_MB} MB</p>
          </div>
        ) : (
          <figure>
            <div className="relative flex min-h-[280px] items-center justify-center overflow-hidden rounded-sm bg-paper ring-1 ring-ink/10">
              {shownImage && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={shownImage}
                  alt={
                    state === "berhasil"
                      ? `Hasil deteksi: ${summary.map((s) => `${s.count} ${s.label}`).join(", ")}`
                      : "Pratinjau foto yang akan dideteksi"
                  }
                  className={`max-h-[72vh] w-full object-contain transition-opacity ${busy ? "opacity-40" : ""}`}
                />
              )}
              {busy && (
                <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-ink/10" role="progressbar" aria-label="Mendeteksi motif">
                  <div className="h-full w-1/3 animate-[scan_1.1s_ease-in-out_infinite] bg-sogan-500" />
                </div>
              )}
            </div>

            <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <p className="num min-w-0 truncate text-xs text-ink/50">
                {file?.name}
                {state === "berhasil" && result && (
                  <>
                    <span className="mx-2 text-ink/25">/</span>
                    {result.detections.length} objek
                    <span className="mx-2 text-ink/25">/</span>
                    {result.inferenceTime.toLocaleString("id-ID", { maximumFractionDigits: 2 })} dtk
                    <span className="mx-2 text-ink/25">/</span>
                    {result.imageSize[0]}×{result.imageSize[1]} px
                  </>
                )}
              </p>
              {(state === "pratinjau" || state === "memuat") && (
                <div className="flex gap-3">
                  <button type="button" className="btn-secondary btn-sm" onClick={() => fileInput.current?.click()} disabled={busy}>
                    Ganti foto
                  </button>
                  <button type="button" className="btn-primary btn-sm" onClick={detect} disabled={busy || model === "memuat"}>
                    {busy ? "Mendeteksi…" : model === "memuat" ? "Memuat model…" : "Deteksi motif"}
                  </button>
                </div>
              )}
            </figcaption>
          </figure>
        )}

        <input ref={fileInput} type="file" className="hidden" accept=".jpg,.jpeg,.png,image/jpeg,image/png" onChange={(e) => handleFile(e.target.files?.[0])} />
        <input ref={cameraInput} type="file" className="hidden" accept="image/*" capture="environment" onChange={(e) => handleCameraFile(e.target.files?.[0])} />
        {cameraOpen && (
          <CameraDialog
            onClose={closeCamera}
            onCapture={(f) => { setCameraOpen(false); handleFile(f); }}
            onFallback={() => { setCameraOpen(false); cameraInput.current?.click(); }}
          />
        )}
      </div>

      {/* ---------- Panel hasil ---------- */}
      <div className="lg:col-span-5" aria-live="polite">
        {(state === "awal" || state === "pratinjau") && (
          <div>
            <h2 className="label">Tips foto</h2>
            <ol className="mt-4 divide-y divide-ink/10 border-y border-ink/10">
              {TIPS.map(([t, d], i) => (
                <li key={t} className="flex gap-4 py-4">
                  <span className="num pt-0.5 text-xs text-ink/40">{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <p className="font-medium">{t}</p>
                    <p className="mt-0.5 text-sm text-ink/55">{d}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-6 flex items-start gap-2 text-sm text-ink/55" role="status">
              <span
                className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${
                  model === "siap" ? "bg-emerald-600" : model === "gagal" ? "bg-red-600" : "animate-pulse bg-sogan-500"
                }`}
                aria-hidden="true"
              />
              <span>
                {model === "siap" && "Model siap. Foto diproses di perangkat Anda dan tidak diunggah."}
                {model === "memuat" && "Memuat model (sekitar 10 MB, hanya sekali)…"}
                {model === "gagal" && (
                  <>
                    Model gagal dimuat.{" "}
                    <button type="button" className="link" onClick={prepareModel}>
                      Coba lagi
                    </button>
                  </>
                )}
              </span>
            </p>
          </div>
        )}

        {state === "memuat" && (
          <div className="animate-pulse" aria-label="Memuat hasil">
            <div className="h-3 w-24 bg-ink/[.07]" />
            {[0, 1, 2].map((i) => (
              <div key={i} className="mt-7 space-y-2.5">
                <div className="h-3.5 w-2/3 bg-ink/[.07]" />
                <div className="h-1 bg-ink/[.07]" />
              </div>
            ))}
          </div>
        )}

        {state === "berhasil" && (
          <div>
            <div className="flex items-baseline justify-between">
              <h2 className="label">Motif terdeteksi</h2>
              <span className="num text-xs text-ink/50">{summary.length} motif</span>
            </div>
            {anyLow && (
              <p className="notice-warn mt-4" role="status">Keyakinan model rendah, hasil mungkin kurang tepat.</p>
            )}
            <ul className="mt-4 border-t border-ink/10">
              {summary.map((s) => (
                <li key={s.label} className="border-b border-ink/10 py-4">
                  <div className="flex items-center gap-2.5">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} aria-hidden="true" />
                    <span className="font-medium">{motifs[s.label]?.nama ?? s.label}</span>
                    {s.count > 1 && <span className="num text-xs text-ink/45">×{s.count}</span>}
                    {s.lowConfidence && <span className="text-xs text-sogan-700">kurang yakin</span>}
                    <span className="num ml-auto text-sm">{pct(s.maxConfidence)}</span>
                  </div>
                  <ConfidenceBar value={s.maxConfidence} color={s.color} />
                </li>
              ))}
            </ul>

            <div className="mt-12 space-y-10">
              {summary.map((s) => {
                const m = motifs[s.label];
                return (
                  <article key={s.label}>
                    <h3 className="font-serif text-2xl font-medium">{m?.nama ?? s.label}</h3>
                    {!m ? (
                      <p className="mt-2 text-sm text-ink/60">Informasi motif belum tersedia.</p>
                    ) : (
                      <>
                        {m.asal && <p className="mt-1 text-sm text-ink/50">{m.asal}</p>}
                        {m.makna && <p className="mt-3 text-[15px] leading-relaxed text-ink/75">{m.makna}</p>}
                        {m.dipakai_untuk && (
                          <p className="mt-3 text-sm">
                            <span className="label mr-2">Dipakai untuk</span>
                            {m.dipakai_untuk}
                          </p>
                        )}
                      </>
                    )}
                  </article>
                );
              })}
            </div>
            <button type="button" className="btn-secondary mt-12 w-full" onClick={reset}>
              Deteksi foto lain
            </button>
          </div>
        )}

        {state === "kosong" && (
          <div className="border-t border-ink/10 pt-6">
            <h2 className="font-serif text-2xl">Motif tidak dikenali</h2>
            <p className="mt-2 text-[15px] text-ink/60">Coba foto lebih dekat dan terang, dengan motif memenuhi bingkai.</p>
            <button type="button" className="btn-secondary mt-8 w-full" onClick={reset}>
              Deteksi foto lain
            </button>
          </div>
        )}

        {state === "error" && (
          <div className="border-t border-ink/10 pt-6">
            <h2 className="font-serif text-2xl">Deteksi gagal</h2>
            <p className="mt-2 text-[15px] text-ink/60" role="alert">{errorText}</p>
            <div className="mt-8 flex flex-col gap-3">
              <button type="button" className="btn-primary w-full" onClick={detect} >
                Coba lagi
              </button>
              <button type="button" className="btn-secondary w-full" onClick={reset}>
                Deteksi foto lain
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ConfidenceBar({ value, color }: { value: number; color: string }) {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setWidth(value * 100));
    return () => cancelAnimationFrame(id);
  }, [value]);
  return (
    <div className="mt-2.5 h-1 bg-ink/[.06]" role="img" aria-label={`Keyakinan ${pct(value)}`}>
      <div className="h-full transition-[width] duration-700 ease-out" style={{ width: `${width}%`, backgroundColor: color }} />
    </div>
  );
}
