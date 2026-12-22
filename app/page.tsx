import Link from "next/link";
import HeroFigure from "@/components/HeroFigure";
import { MAX_UPLOAD_MB } from "@/lib/config";
import { best, cards, fmtId, imgSrc, results } from "@/lib/data";

const STEPS = [
  { title: "Unggah foto", text: `Pilih atau potret kain batik. Format JPG atau PNG, maksimal ${MAX_UPLOAD_MB} MB.` },
  { title: "Model menandai motif", text: `${results.best_model} mencari setiap area bermotif dan memberi kotak, nama motif, serta tingkat keyakinan.` },
  { title: "Baca filosofinya", text: "Setiap motif yang ditemukan dilengkapi asal daerah, makna, dan kegunaannya." },
];

export default function HomePage() {
  const total = Object.values(results.dataset.jumlah_gambar).reduce((a, b) => a + b, 0);
  const specs = [
    { k: "Motif", v: String(cards.length) },
    { k: "Model", v: results.best_model },
    { k: "mAP@50 uji", v: best ? fmtId(best.map50, 3) : "–" },
    { k: "Dataset", v: `${total.toLocaleString("id-ID")} gambar` },
  ];

  return (
    <>
      {/* Hero */}
      <section className="container-page grid gap-12 pb-16 pt-12 md:pt-20 lg:grid-cols-12 lg:gap-16">
        <div className="flex flex-col lg:col-span-6 lg:pt-6">
          <h1 className="display">
            Kenali motif batik dari satu foto.
          </h1>
          <p className="lead mt-6 max-w-[34rem]">
            BatikLens menandai setiap motif pada kain dengan kotak, menyebut namanya beserta tingkat keyakinan model, lalu
            menjelaskan asal dan maknanya.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link href="/deteksi" className="btn-primary">
              Mulai deteksi
            </Link>
            <Link href="/galeri" className="link text-[15px]">
              Lihat lima motif
            </Link>
          </div>

          <dl className="mt-auto grid grid-cols-2 gap-x-6 gap-y-5 border-t border-ink/10 pt-6 max-lg:mt-14 sm:grid-cols-4">
            {specs.map((s) => (
              <div key={s.k}>
                <dt className="label">{s.k}</dt>
                <dd className="num mt-1.5 text-[15px] text-ink">{s.v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="lg:col-span-6">
          <HeroFigure />
        </div>
      </section>

      {/* Katalog motif */}
      <section className="container-page">
        <div className="rule pt-14">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h2 className="h-section">Motif yang dikenali</h2>
          <Link href="/galeri" className="link text-sm">
            Baca filosofi setiap motif
          </Link>
        </div>
        <ol className="mt-10 grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 lg:grid-cols-5">
          {cards.map((c) => (
            <li key={c.key}>
              <Link href={`/galeri#motif-${c.key}`} className="group block">
                <div className="aspect-[4/5] overflow-hidden rounded-sm bg-paper ring-1 ring-ink/10">
                  {c.motif?.contoh_gambar && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imgSrc(c.motif.contoh_gambar)}
                      alt={`Contoh kain motif ${c.motif.nama}`}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      loading="lazy"
                    />
                  )}
                </div>
                <p className="num mt-3 text-xs text-ink/40">{String(c.index + 1).padStart(2, "0")}</p>
                <p className="mt-0.5 font-serif text-xl font-medium group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
                  {c.motif?.nama ?? c.key}
                </p>
                {c.motif?.asal && <p className="mt-0.5 text-[13px] leading-snug text-ink/55">{c.motif.asal}</p>}
              </Link>
            </li>
          ))}
        </ol>
        </div>
      </section>

      {/* Cara kerja */}
      <section className="container-page mt-24 grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="h-section">Cara kerja</h2>
          <p className="mt-3 max-w-xs text-[15px] leading-relaxed text-ink/60">
            Deteksi objek, bukan klasifikasi: satu foto bisa berisi beberapa motif sekaligus.
          </p>
        </div>
        <ol className="grid gap-8 sm:grid-cols-3 lg:col-span-8">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rule pt-5">
              <p className="num text-xs text-sogan-500">{String(i + 1).padStart(2, "0")}</p>
              <h3 className="mt-3 font-medium">{s.title}</h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-ink/60">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
