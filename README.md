# BatikLens

Aplikasi web **deteksi objek** untuk mengenali motif batik pada foto. Setiap motif yang ditemukan diberi
bounding box, nama motif, dan tingkat keyakinan, lalu dilengkapi asal daerah, makna, dan kegunaannya.

Tugas Besar Visi Komputer 2026 · Track: **Object Detection**

- Model: YOLO11n (pretrained COCO) di-fine-tune untuk 5 motif: Kawung, Megamendung, Parang, Sekarjagad, Truntum
- Inferensi berjalan **di browser** (ONNX Runtime Web), jadi foto pengguna tidak diunggah ke server
- Situs statis Next.js, bisa di-deploy gratis ke Vercel

## Fitur

- Unggah foto (JPG/PNG, maks. 5 MB) atau ambil foto langsung dengan kamera HP
- Bounding box + label + confidence di atas foto, waktu inferensi, dan ukuran gambar
- Ringkasan per motif, peringatan bila keyakinan model rendah (< 50%)
- Penanganan error: format salah, file terlalu besar, file rusak, model gagal dimuat, tidak ada motif terdeteksi
- Galeri motif berisi asal, makna, dan kegunaan

## Struktur

```
app/                 halaman (Beranda, Galeri Motif, Deteksi)
components/          komponen UI (DetectionTool = halaman deteksi)
lib/detector.ts      pipeline deteksi: letterbox → ONNX → decode → NMS
lib/draw.ts          menggambar bbox dan label di canvas
lib/config.ts        threshold (conf 0.25, IoU 0.45) dan batas unggahan
data/                motifs.json (filosofi motif), results.json (hasil evaluasi dari training)
public/model/        best.onnx (hasil ekspor dari best.pt)
training/            pembuatan dataset, notebook training, ekspor + verifikasi ONNX
```

## Menjalankan aplikasi

Butuh Node.js 20 atau lebih baru.

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # build statis ke folder out/
npm run lint       # cek TypeScript
```

`npm run dev` dan `npm run build` otomatis menyalin file WebAssembly ONNX Runtime ke `public/ort/`
(`scripts/copy-ort.mjs`).

## Reproduksi model

1. **Dataset sumber**: Batik Image Dataset (klasifikasi, 5 motif) dari Mendeley Data.
2. **Buat dataset deteksi sintetis v3**:
   `python training/gen_v3.py "Batik Motif Dataset" batik_detection_v3 folder_foto_latar`
   - Gambar 640×640 berisi 1–4 potongan motif dengan bounding box yang diketahui; 30% kain close-up memenuhi frame
   - 20% gambar **negatif** (tanpa batik, label kosong), 60% latar memakai foto nyata (COCO)
   - Split 70/15/15 **per gambar sumber**, jadi tidak ada gambar sumber yang sama di train dan test
   - Hasil: 2.400 train, 450 valid, 450 test
3. **Training**: jalankan `training/train_batik_v3.ipynb` di Google Colab (GPU T4). YOLOv8n dan YOLO11n
   dilatih dengan pengaturan identik: imgsz 640, 100 epoch, patience 20, batch 16, seed 42.
4. **Ekspor ke web**:
   ```bash
   pip install ultralytics onnx onnxruntime onnxslim
   python training/export_onnx.py best.pt batik_detection_v3/test/images
   cp best.onnx public/model/best.onnx
   ```
   Skrip ini juga membandingkan pipeline web dengan PyTorch. Hasil untuk model saat ini: 450/450 gambar uji identik.

## Hasil (test set v3, 450 gambar)

| Model | mAP@50 | mAP@50-95 | Precision | Recall | Parameter |
|---|---|---|---|---|---|
| YOLOv8n | 0,949 | 0,947 | 0,939 | 0,895 | 3,14 jt |
| **YOLO11n** (dipakai) | 0,946 | 0,943 | 0,903 | 0,895 | 2,61 jt |

Sumber: `data/results.json`. YOLO11n dipilih karena mAP-nya setara (selisih 0,002) dengan parameter 17% lebih sedikit.

**v2 → v3 (efek gambar negatif)**, diukur dengan conf 0,25:

| Model YOLO11n | Gambar tanpa batik yang diberi deteksi (91 gambar) | mAP@50 di test v3 |
|---|---|---|
| dilatih v2 | 61 (67%) | 0,789 |
| dilatih v3 | 2 (2%) | 0,946 |

**Keterbatasan**: semua data uji di atas sintetis, sehingga kinerja pada foto nyata (kain terlipat, dipakai orang,
latar ramai) bisa lebih rendah. Sekarjagad paling sulit karena tersusun dari banyak motif kecil.

## Deploy ke Vercel

Import repo ini di [vercel.com/new](https://vercel.com/new). Framework terdeteksi otomatis (Next.js), tanpa
pengaturan tambahan. Hasilnya situs statis; inferensi berjalan di browser pengunjung.

## Atribusi & lisensi

| Komponen | Sumber | Lisensi |
|---|---|---|
| Model & kode training | [Ultralytics YOLO](https://github.com/ultralytics/ultralytics) (YOLO11n, YOLOv8n) | AGPL-3.0 |
| Letterbox & NMS di `lib/detector.ts`, `training/export_onnx.py` | Diadaptasi dari Ultralytics | AGPL-3.0 |
| Dataset motif batik | Batik Kawung, Megamendung, Parang, Sekarjagad, and Truntum Image Dataset, Mendeley Data, https://data.mendeley.com/datasets/5hp2dg7n3m | _[lengkapi: lisensi & penulis dari halaman dataset]_ |
| Latar foto & gambar negatif | [COCO](https://cocodataset.org) (Lin et al., 2014) | Anotasi CC BY 4.0; gambar mengikuti lisensi Flickr masing-masing |
| Inferensi browser | [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) | MIT |
| Framework web | Next.js, React, Tailwind CSS | MIT |
| Font | Newsreader, IBM Plex Sans, IBM Plex Mono (Google Fonts) | SIL Open Font License 1.1 |

Gambar di `public/img/galeri/` berasal dari dataset Mendeley di atas. Gambar di `public/img/hero-*.jpg` adalah
gambar uji sintetis v3 (potongan dataset Mendeley di atas foto COCO) dan keluaran model.

Karena model diturunkan dari Ultralytics YOLO (AGPL-3.0), kode di repo ini juga dirilis dengan lisensi
**AGPL-3.0** (lihat `LICENSE`).
