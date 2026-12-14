// Menggambar bbox + label ("Kawung 91%") di atas foto, hasilnya URL gambar JPEG.
import { classColor, textOn } from "./data";
import type { Detection } from "./detector";

const MAX_SIDE = 1600;

/** Baca file sebagai bitmap dengan orientasi EXIF yang benar. */
export async function loadBitmap(file: Blob): Promise<ImageBitmap> {
  return createImageBitmap(file, { imageOrientation: "from-image" });
}

export async function drawDetections(file: Blob, detections: Detection[]): Promise<string> {
  const bmp = await loadBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();

  const line = Math.max(2, Math.round(Math.min(w, h) / 200));
  const fontSize = Math.max(12, Math.round(Math.min(w, h) / 32));
  ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
  ctx.textBaseline = "top";

  // Gambar dari confidence terendah supaya label tertinggi ada di atas
  for (const d of [...detections].reverse()) {
    const color = classColor(d.classId);
    const [x1, y1, x2, y2] = d.bbox.map((v) => v * scale);
    ctx.strokeStyle = color;
    ctx.lineWidth = line;
    ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);

    const text = `${d.label} ${Math.round(d.confidence * 100)}%`;
    const pad = Math.round(fontSize * 0.3);
    const tw = ctx.measureText(text).width + pad * 2;
    const th = fontSize + pad * 2;
    const tx = Math.min(Math.max(0, x1 - line / 2), w - tw);
    const ty = y1 - th >= 0 ? y1 - th : y1; // di atas kotak, atau di dalam jika mepet tepi
    ctx.fillStyle = color;
    ctx.fillRect(tx, ty, tw, th);
    ctx.fillStyle = textOn(color);
    ctx.fillText(text, tx + pad, ty + pad);
  }

  const blob: Blob = await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Gagal membuat gambar"))), "image/jpeg", 0.9),
  );
  return URL.createObjectURL(blob);
}
