import type { Metadata } from "next";
import DetectionTool from "@/components/DetectionTool";

export const metadata: Metadata = { title: "Deteksi" };

export default function DeteksiPage() {
  return (
    <div className="container-page pt-12 md:pt-16">
      <header className="grid gap-6 border-b border-ink/10 pb-10 lg:grid-cols-12">
        <h1 className="h-page lg:col-span-6">Deteksi Motif</h1>
        <p className="lead lg:col-span-6 lg:pt-3">
          Unggah atau potret kain batik. Hasilnya berupa kotak di setiap motif, nama motif, tingkat keyakinan, dan
          filosofinya.
        </p>
      </header>
      <div className="pt-10">
        <DetectionTool />
      </div>
    </div>
  );
}
