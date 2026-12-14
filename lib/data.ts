// Data statis: motifs.json & results.json (angka dari training, jangan diubah manual).
import motifsJson from "@/data/motifs.json";
import resultsJson from "@/data/results.json";

export type Motif = {
  nama: string;
  asal?: string;
  makna?: string;
  dipakai_untuk?: string;
  contoh_gambar?: string;
};

export type ModelResult = {
  nama: string;
  map50: number;
  map50_95: number;
  precision: number;
  recall: number;
  inference_ms: number;
  params_m: number;
  per_class_map50?: Record<string, number>;
};

export type Results = {
  versi_dataset?: string;
  dataset: {
    sumber: string;
    jumlah_kelas: number;
    kelas: string[];
    jumlah_gambar: Record<string, number>;
  };
  models: ModelResult[];
  best_model: string;
};

export const motifs: Record<string, Motif> = motifsJson;
export const results: Results = resultsJson;

// Warna per class_id (sama dengan versi Flask)
export const PALETTE = ["#FF3B30", "#34C759", "#FFCC00", "#00C7BE", "#AF52DE"];
export const classColor = (id: number) => PALETTE[id % PALETTE.length];
// Warna teks yang terbaca di atas warna kelas
export const textOn = (color: string) => (["#FFCC00", "#34C759", "#00C7BE"].includes(color) ? "#000" : "#fff");

// Urutan kelas = urutan model.names (Kawung=0 … Truntum=4)
export const classNames: string[] = results.dataset.kelas;

export type Card = { key: string; motif: Motif | null; color: string; index: number };
export const cards: Card[] = classNames.map((key, index) => ({
  key,
  motif: motifs[key] ?? null,
  color: classColor(index),
  index,
}));

export const colorOf = (name: string) => {
  const i = classNames.indexOf(name);
  return i >= 0 ? classColor(i) : "#8B5A2B";
};

export const best: ModelResult | null = results.models.find((m) => m.nama === results.best_model) ?? null;

export const imgSrc = (path?: string) => (path ? `/${path.replace(/^\//, "")}` : undefined);

// Angka gaya Indonesia: 0,969
export const fmtId = (n: number, digits: number) => n.toFixed(digits).replace(".", ",");
