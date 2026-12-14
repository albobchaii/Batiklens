import type { Metadata } from "next";
import { cards, imgSrc } from "@/lib/data";

export const metadata: Metadata = { title: "Galeri Motif" };

export default function GaleriPage() {
  return (
    <div className="container-page pt-12 md:pt-16">
      <header className="grid gap-6 border-b border-ink/10 pb-10 lg:grid-cols-12">
        <h1 className="h-page lg:col-span-6">Galeri Motif</h1>
        <p className="lead lg:col-span-6 lg:pt-3">
          Lima motif yang dapat dikenali BatikLens, lengkap dengan asal daerah, makna, dan kegunaannya. Nomor kelas sama
          dengan urutan kelas pada model.
        </p>
      </header>

      {/* Indeks cepat */}
      <nav aria-label="Daftar motif" className="no-scrollbar flex gap-6 overflow-x-auto border-b border-ink/10 py-3 text-sm">
        {cards.map((c) => (
          <a key={c.key} href={`#motif-${c.key}`} className="flex shrink-0 items-center gap-2 text-ink/60 hover:text-ink">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} aria-hidden="true" />
            {c.motif?.nama ?? c.key}
          </a>
        ))}
      </nav>

      <ol>
        {cards.map((c) => {
          const m = c.motif;
          return (
            <li key={c.key} id={`motif-${c.key}`} className="grid scroll-mt-28 gap-8 border-b border-ink/10 py-12 md:grid-cols-12 md:gap-12">
              <div className="md:col-span-5">
                <div className="aspect-[4/3] overflow-hidden rounded-sm bg-paper ring-1 ring-ink/10">
                  {m?.contoh_gambar && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imgSrc(m.contoh_gambar)} alt={`Contoh kain motif ${m.nama}`} className="h-full w-full object-cover" loading="lazy" />
                  )}
                </div>
              </div>

              <div className="md:col-span-7">
                <p className="flex items-center gap-3 font-mono text-xs text-ink/45">
                  <span>{String(c.index + 1).padStart(2, "0")}</span>
                  <span className="h-px w-6 bg-ink/20" aria-hidden="true" />
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} aria-hidden="true" />
                    kelas {c.index}
                  </span>
                </p>
                <h2 className="mt-3 font-serif text-4xl font-medium tracking-[-0.01em]">{m?.nama ?? c.key}</h2>

                {!m ? (
                  <p className="mt-4 text-ink/60">Informasi motif belum tersedia.</p>
                ) : (
                  <>
                    {m.makna && <p className="mt-5 max-w-[60ch] text-[16px] leading-[1.75] text-ink/75">{m.makna}</p>}
                    <dl className="mt-8 grid gap-x-8 gap-y-5 border-t border-ink/10 pt-5 sm:grid-cols-2">
                      {m.asal && (
                        <div>
                          <dt className="label">Asal</dt>
                          <dd className="mt-1.5 text-[15px]">{m.asal}</dd>
                        </div>
                      )}
                      {m.dipakai_untuk && (
                        <div>
                          <dt className="label">Dipakai untuk</dt>
                          <dd className="mt-1.5 text-[15px]">{m.dipakai_untuk}</dd>
                        </div>
                      )}
                    </dl>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
