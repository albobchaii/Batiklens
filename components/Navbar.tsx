"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "./Logo";

const LINKS = [
  { href: "/", label: "Beranda" },
  { href: "/galeri", label: "Galeri Motif" },
  { href: "/deteksi", label: "Deteksi" },
];

export default function Navbar() {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <header className="sticky top-0 z-30 border-b border-ink/10 bg-mori/90 backdrop-blur">
      <nav className="container-page flex h-14 items-center gap-8" aria-label="Navigasi utama">
        <Link href="/" className="flex items-center gap-2 text-ink">
          <Logo className="h-[18px] w-[18px] text-sogan-500" />
          <span className="font-serif text-[21px] font-medium tracking-[-0.01em]">BatikLens</span>
        </Link>

        <ul className="ml-auto hidden items-center gap-7 text-sm md:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={isActive(l.href) ? "page" : undefined}
                className={`relative py-[19px] transition-colors ${
                  isActive(l.href)
                    ? "text-ink after:absolute after:inset-x-0 after:bottom-[-1px] after:h-px after:bg-ink"
                    : "text-ink/55 hover:text-ink"
                }`}
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* Navigasi mobile: satu baris tab di bawah header */}
      <ul className="container-page flex justify-between border-t border-ink/[.06] text-[13px] md:hidden">
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              aria-current={isActive(l.href) ? "page" : undefined}
              className={`block border-b py-2.5 ${isActive(l.href) ? "border-ink text-ink" : "border-transparent text-ink/55"}`}
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </header>
  );
}
