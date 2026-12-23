import { loadBitmap } from "./draw";

// Sisi terpanjang foto kamera setelah diperkecil. Model hanya memakai 640 px,
// jadi 2048 px masih jauh lebih dari cukup dan ukuran berkas tetap kecil.
const MAX_SIDE = 2048;

function canvasToFile(canvas: HTMLCanvasElement, name: string): Promise<File> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(new File([b], name, { type: "image/jpeg" })) : reject(new Error("Gagal menyimpan foto."))),
      "image/jpeg",
      0.9,
    ),
  );
}

/** Foto kamera HP sering 5-10 MB. Perkecil ke JPEG agar lolos batas unggah; orientasi EXIF ikut diterapkan. */
export async function shrinkPhoto(file: File): Promise<File> {
  const bmp = await loadBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvasToFile(canvas, "foto-kamera.jpg");
}

/** Ambil satu bingkai dari video kamera sebagai berkas JPEG. */
export function captureFrame(video: HTMLVideoElement): Promise<File> {
  const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvasToFile(canvas, "foto-kamera.jpg");
}

/**
 * Kamera dibuka di dalam halaman (getUserMedia) bila tersedia, juga di HP. Membuka aplikasi kamera bawaan
 * lewat input file membuat Android bisa menutup tab peramban saat memori sedikit, sehingga foto hilang.
 * Input file hanya dipakai bila getUserMedia tidak ada atau gagal.
 */
export function canUseInPageCamera(): boolean {
  return !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;
}
