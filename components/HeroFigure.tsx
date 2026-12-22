"use client";

import { useState } from "react";
import { results } from "@/lib/data";

// Perbandingan foto asli vs hasil deteksi model (output asli model terpilih via ONNX, bukan ilustrasi)
export default function HeroFigure() {
  const [view, setView] = useState<"deteksi" | "asli">("deteksi");

  return (
    <figure>
      <div className="relative aspect-square overflow-hidden rounded-sm bg-paper ring-1 ring-ink/10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/img/hero-asli.jpg" alt="Gambar uji berisi empat potongan kain batik di atas foto meja" className="absolute inset-0 h-full w-full object-cover" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/img/hero-deteksi.jpg"
          alt="Hasil deteksi: Kawung 98%, Truntum 98%, Parang 98%, Parang 97%"
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${view === "deteksi" ? "opacity-100" : "opacity-0"}`}
        />
      </div>
      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] text-ink/55">
          Keluaran {results.best_model} pada gambar uji <span className="num text-ink/70">test_00071</span> (dataset v3)
        </span>
        <div className="inline-flex rounded-md border border-ink/15 p-0.5 text-[13px]" role="group" aria-label="Tampilan gambar">
          {(["deteksi", "asli"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              aria-pressed={view === v}
              className={`rounded px-2.5 py-1 transition-colors ${view === v ? "bg-ink text-mori" : "text-ink/60 hover:text-ink"}`}
            >
              {v === "deteksi" ? "Hasil deteksi" : "Foto asli"}
            </button>
          ))}
        </div>
      </figcaption>
    </figure>
  );
}
