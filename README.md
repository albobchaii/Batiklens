# BatikLens

Aplikasi web **deteksi objek** untuk mengenali motif batik pada foto. Setiap motif yang ditemukan diberi
bounding box, nama motif, dan tingkat keyakinan, lalu dilengkapi asal daerah, makna, dan kegunaannya.

Tugas Besar Visi Komputer 2026 · Track: **Object Detection**

- Model: YOLOv8n (pretrained COCO) di-fine-tune untuk 5 motif: Kawung, Megamendung, Parang, Sekarjagad, Truntum,
  dipilih dari perbandingan tiga model (YOLOv8n, YOLO11n, RT-DETR-L)
- Mengenali motif pada kain, benda (tas, bantal, dompet), dan baju yang sedang dipakai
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

1. **Dataset sumber**: Batik Kawung, Megamendung, Parang, Sekarjagad, and Truntum Image Dataset (klasifikasi,
   5 motif, 2.448 citra) dari Mendeley Data.
2. **Buat dataset deteksi sintetis v4**:
   `python training/gen_v4.py "Batik Motif Dataset" batik_detection_v4 folder_foto_latar person_keypoints_val2017.json folder_val2017`
   - 3.300 gambar 640×640 (2.400 train, 450 valid, 450 test), label kotak diketahui dari posisi tempel
   - Lima jenis gambar: kolase motif 25%, **baju dipakai** 20% (badan atas orang di foto COCO diberi motif
     berdasarkan mask segmentasi dan titik bahu–pinggul, terang-gelap foto asli dipertahankan), **benda** 20%
     (tas, baju, bantal, rok, selendang, dompet dengan perspektif, lipatan, bayangan), **negatif** 20% (tanpa
     batik, label kosong), kain close-up 15%
   - Split 70/15/15 per citra sumber dan per foto COCO, jadi tidak ada gambar sumber yang sama di train dan test
   - Jenis tiap gambar dicatat di `<split>/modes.json` untuk evaluasi per jenis
3. **Training**: jalankan `training/train_batik_v4.ipynb` di Google Colab (GPU T4), atau
   `training/train_batik_v4_kaggle.ipynb` di Kaggle. Ketiga model dilatih dengan pengaturan sama: imgsz 640,
   100 epoch, patience 20, seed 42, batch 16 (RT-DETR-L batch 8 karena memori). Checkpoint disimpan tiap epoch,
   sehingga training bisa dilanjutkan bila sesi terputus.
4. **Ekspor ke web**:
   ```bash
   pip install ultralytics onnx onnxruntime onnxslim
   python training/export_onnx.py best.pt batik_detection_v3/test/images
   cp best.onnx public/model/best.onnx
   ```
   Skrip ini juga membandingkan pipeline web dengan PyTorch. Hasil untuk model saat ini: 450/450 gambar uji identik.

Versi sebelumnya (`gen_v3.py`, `train_batik_v3.ipynb`) tetap disimpan untuk riwayat. Log dan grafik training v4
ada di `training/hasil_v4/`.

## Hasil (test set v4, 450 gambar)

| Model | mAP@50 | mAP@50-95 | Precision | Recall | Inferensi (T4) | Parameter | Ukuran |
|---|---|---|---|---|---|---|---|
| **YOLOv8n** (dipakai) | 0,917 | 0,877 | 0,869 | 0,905 | 4,4 ms | 3,14 jt | 6,5 MB |
| YOLO11n | 0,914 | 0,881 | 0,902 | 0,858 | 5,3 ms | 2,61 jt | 5,5 MB |
| RT-DETR-L | 0,942 | 0,912 | 0,920 | 0,890 | 31,6 ms | 32,82 jt | 66,2 MB |

mAP@50 per jenis gambar dan jumlah gambar tanpa batik yang tetap diberi deteksi (conf 0,25):

| Model | Baju dipakai | Benda | Close-up | Kolase | Negatif terdeteksi |
|---|---|---|---|---|---|
| YOLOv8n | 0,778 | 0,902 | 0,953 | 0,971 | 3/90 |
| YOLO11n | 0,748 | 0,926 | 0,917 | 0,964 | 8/90 |
| RT-DETR-L | 0,812 | 0,950 | 0,985 | 0,980 | 10/90 |

Sumber: `data/results.json` (keluaran notebook). **Aturan pemilihan** (ditetapkan sebelum training): model harus
≤ 5 juta parameter karena diunduh dan dijalankan di peramban; di antara kandidat dipilih mAP@50-95 tertinggi, dan
bila selisihnya < 0,01 dipilih yang lebih cepat. RT-DETR-L paling akurat tetapi 11× lebih besar dan 7× lebih lambat,
sehingga tidak lolos. YOLOv8n dan YOLO11n hanya berselisih 0,003, sehingga dipilih YOLOv8n yang lebih cepat; YOLOv8n
juga paling jarang salah deteksi pada gambar tanpa batik. YOLOv8n dan YOLO11n berjalan 100 epoch; RT-DETR-L berhenti
di epoch 50 karena early stopping (bobot terbaik di epoch 30).

**Riwayat dataset**: v2 → v3 menambahkan gambar negatif dan latar foto nyata (YOLO11n: gambar tanpa batik yang diberi
deteksi turun dari 61/91 ke 2/91); v3 → v4 menambahkan batik pada benda dan baju yang dipakai orang.

**Keterbatasan**: semua data uji di atas sintetis. Baju yang dipakai adalah kasus tersulit (mAP@50 0,75–0,81), dan
kinerja pada foto nyata bisa lebih rendah. Sekarjagad paling sulit di antara motif karena tersusun dari banyak motif kecil.

## Deploy ke Vercel

Import repo ini di [vercel.com/new](https://vercel.com/new). Framework terdeteksi otomatis (Next.js), tanpa
pengaturan tambahan. Hasilnya situs statis; inferensi berjalan di browser pengunjung.

## Atribusi & lisensi

| Komponen | Sumber | Lisensi |
|---|---|---|
| Model & kode training | [Ultralytics YOLO](https://github.com/ultralytics/ultralytics) (YOLOv8n, YOLO11n, RT-DETR-L) | AGPL-3.0 |
| Letterbox & NMS di `lib/detector.ts`, `training/export_onnx.py` | Diadaptasi dari Ultralytics | AGPL-3.0 |
| Dataset motif batik | Batik Kawung, Megamendung, Parang, Sekarjagad, and Truntum Image Dataset, Mendeley Data, https://data.mendeley.com/datasets/5hp2dg7n3m M. T. D. Putra & M. F. Al Zamzami (2025), doi:10.17632/5hp2dg7n3m.1; CC BY 4.0 |
| Latar foto, gambar negatif, orang untuk mode baju dipakai | [COCO](https://cocodataset.org) val2017 + anotasi keypoints (Lin et al., 2014) | Anotasi CC BY 4.0; gambar mengikuti lisensi Flickr masing-masing |
| Inferensi browser | [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) | MIT |
| Framework web | Next.js, React, Tailwind CSS | MIT |
| Font | Newsreader, IBM Plex Sans, IBM Plex Mono (Google Fonts) | SIL Open Font License 1.1 |

Gambar di `public/img/galeri/` berasal dari dataset Mendeley di atas. Gambar di `public/img/hero-*.jpg` adalah
gambar uji sintetis v3 (potongan dataset Mendeley di atas foto COCO) dan keluaran model yang sedang dipakai.

Karena model diturunkan dari Ultralytics YOLO (AGPL-3.0), kode di repo ini juga dirilis dengan lisensi
**AGPL-3.0** (lihat `LICENSE`).
