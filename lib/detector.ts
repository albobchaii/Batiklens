// Deteksi motif di browser: letterbox 640 → ONNX Runtime Web → decode → NMS per kelas.
// Letterbox & NMS diadaptasi dari Ultralytics (LetterBox di ultralytics/data/augment.py,
// non_max_suppression di ultralytics/utils), lisensi AGPL-3.0: https://github.com/ultralytics/ultralytics
// Hasilnya diverifikasi identik dengan PyTorch pada 450 gambar uji (lihat training/export_onnx.py).
import type { InferenceSession, Tensor } from "onnxruntime-web";
import { CONF_THRESHOLD, IMG_SIZE, IOU_THRESHOLD, LOW_CONF_WARNING } from "./config";
import { classColor, classNames } from "./data";
import { loadBitmap } from "./draw";

export type Detection = {
  label: string;
  classId: number;
  confidence: number;
  bbox: [number, number, number, number]; // x1, y1, x2, y2 dalam piksel gambar asli
};

export type DetectionResult = {
  detections: Detection[]; // urut dari confidence tertinggi
  inferenceTime: number; // detik
  imageSize: [number, number]; // lebar, tinggi
};

export type SummaryItem = {
  label: string;
  count: number;
  maxConfidence: number;
  lowConfidence: boolean;
  color: string;
};

export class DetectError extends Error {}

const MODEL_URL = "/model/best.onnx";
const MAX_DET = 300;

type Ort = typeof import("onnxruntime-web");
let ortModule: Ort | null = null;
let sessionPromise: Promise<InferenceSession> | null = null;
// Urutan kelas = model.names (sudah dicek: Kawung=0 … Truntum=4)
const names: string[] = classNames;

/** Muat model sekali; panggilan berikutnya memakai sesi yang sama. */
export function loadModel(): Promise<InferenceSession> {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const ort = await import("onnxruntime-web/wasm");
      ort.env.wasm.wasmPaths = "/ort/";
      ort.env.wasm.numThreads = 1; // tanpa SharedArrayBuffer agar jalan di semua hosting
      ortModule = ort as unknown as Ort;
      const session = await ort.InferenceSession.create(MODEL_URL, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
      return session;
    })().catch((e) => {
      sessionPromise = null; // izinkan coba lagi
      throw e;
    });
  }
  return sessionPromise;
}

/** Letterbox ke 640×640 (latar abu-abu 114) dan ubah ke tensor CHW 0–1. */
function preprocess(bmp: ImageBitmap) {
  const r = Math.min(IMG_SIZE / bmp.width, IMG_SIZE / bmp.height);
  const nw = Math.round(bmp.width * r);
  const nh = Math.round(bmp.height * r);
  const left = Math.floor((IMG_SIZE - nw) / 2);
  const top = Math.floor((IMG_SIZE - nh) / 2);

  const canvas = document.createElement("canvas");
  canvas.width = IMG_SIZE;
  canvas.height = IMG_SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "rgb(114,114,114)";
  ctx.fillRect(0, 0, IMG_SIZE, IMG_SIZE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, left, top, nw, nh);

  const { data } = ctx.getImageData(0, 0, IMG_SIZE, IMG_SIZE);
  const area = IMG_SIZE * IMG_SIZE;
  const input = new Float32Array(3 * area);
  for (let i = 0; i < area; i++) {
    input[i] = data[i * 4] / 255;
    input[area + i] = data[i * 4 + 1] / 255;
    input[2 * area + i] = data[i * 4 + 2] / 255;
  }
  return { input, r, left, top };
}

function iou(a: number[], b: number[]) {
  const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const inter = w * h;
  return inter / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter + 1e-9);
}

/** Output [1, 4+nc, 8400] → kotak setelah filter confidence dan NMS per kelas. */
function postprocess(out: Float32Array, dims: readonly number[], r: number, left: number, top: number, W: number, H: number): Detection[] {
  const ch = dims[1];
  const n = dims[2];
  const nc = ch - 4;
  const cand: { box: number[]; conf: number; cls: number }[] = [];
  for (let i = 0; i < n; i++) {
    let best = 0;
    let cls = 0;
    for (let c = 0; c < nc; c++) {
      const s = out[(4 + c) * n + i];
      if (s > best) {
        best = s;
        cls = c;
      }
    }
    if (best < CONF_THRESHOLD) continue;
    const cx = out[i], cy = out[n + i], w = out[2 * n + i], h = out[3 * n + i];
    cand.push({ box: [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], conf: best, cls });
  }
  cand.sort((a, b) => b.conf - a.conf);

  const kept: typeof cand = [];
  for (const c of cand) {
    if (kept.length >= MAX_DET) break;
    if (kept.every((k) => k.cls !== c.cls || iou(k.box, c.box) <= IOU_THRESHOLD)) kept.push(c);
  }

  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);
  return kept.map((k) => ({
    label: names[k.cls] ?? `Kelas ${k.cls}`,
    classId: k.cls,
    confidence: k.conf,
    bbox: [
      clamp((k.box[0] - left) / r, W),
      clamp((k.box[1] - top) / r, H),
      clamp((k.box[2] - left) / r, W),
      clamp((k.box[3] - top) / r, H),
    ],
  }));
}

export async function detectImage(file: Blob): Promise<DetectionResult> {
  let session: InferenceSession;
  try {
    session = await loadModel();
  } catch {
    throw new DetectError("Model gagal dimuat. Periksa koneksi lalu coba lagi.");
  }

  let bmp: ImageBitmap;
  try {
    bmp = await loadBitmap(file);
  } catch {
    throw new DetectError("File tidak dapat dibaca sebagai gambar.");
  }

  const t0 = performance.now();
  const W = bmp.width;
  const H = bmp.height;
  const { input, r, left, top } = preprocess(bmp);
  bmp.close();

  const ort = ortModule!;
  const tensor = new ort.Tensor("float32", input, [1, 3, IMG_SIZE, IMG_SIZE]);
  const outputs = await session.run({ [session.inputNames[0]]: tensor });
  const out = outputs[session.outputNames[0]] as Tensor;
  const detections = postprocess(out.data as Float32Array, out.dims, r, left, top, W, H);
  const inferenceTime = (performance.now() - t0) / 1000;

  return { detections, inferenceTime, imageSize: [W, H] };
}

/** Ringkasan per motif: jumlah, confidence tertinggi, tanda kurang yakin. */
export function summarize(detections: Detection[]): SummaryItem[] {
  const map = new Map<string, SummaryItem>();
  for (const d of detections) {
    const s = map.get(d.label);
    if (s) {
      s.count += 1;
      s.maxConfidence = Math.max(s.maxConfidence, d.confidence);
    } else {
      map.set(d.label, {
        label: d.label,
        count: 1,
        maxConfidence: d.confidence,
        lowConfidence: false,
        color: classColor(d.classId),
      });
    }
  }
  const items = [...map.values()].sort((a, b) => b.maxConfidence - a.maxConfidence);
  items.forEach((s) => (s.lowConfidence = s.maxConfidence < LOW_CONF_WARNING));
  return items;
}
