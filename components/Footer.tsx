import Link from "next/link";
import Logo from "./Logo";

export default function Footer() {
  return (
    <footer className="mt-24 border-t border-ink/10">
      <div className="container-page grid gap-8 py-10 text-sm md:grid-cols-12">
        <div className="md:col-span-5">
          <p className="flex items-center gap-2">
            <Logo className="h-4 w-4 text-sogan-500" />
            <span className="font-serif text-lg font-medium">BatikLens</span>
          </p>
          <p className="mt-2 max-w-xs text-ink/55">Deteksi motif batik dari foto. Tugas Besar Visi Komputer, 2026.</p>
        </div>
        <div className="md:col-span-3">
          <p className="label">Halaman</p>
          <ul className="mt-3 space-y-1.5 text-ink/70">
            <li><Link className="hover:text-ink" href="/galeri">Galeri Motif</Link></li>
            <li><Link className="hover:text-ink" href="/deteksi">Deteksi</Link></li>
          </ul>
        </div>
        <div className="md:col-span-4">
          <p className="label">Sumber data</p>
          <p className="mt-3 text-ink/70">
            Batik Image Dataset,{" "}
            <a className="link" href="https://data.mendeley.com/datasets/5hp2dg7n3m" target="_blank" rel="noopener noreferrer">
              Mendeley Data
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
