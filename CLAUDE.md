# Aturan singkat (BatikLens versi Next.js)

- Tugas ini **Object Detection** (bbox + label + confidence). Jangan ubah jadi klasifikasi.
- Situs statis (`output: "export"`) untuk Vercel; inferensi nanti di browser dengan ONNX Runtime Web.
- Jangan membuat model palsu. `public/model/best.onnx` hanya hasil ekspor dari `best.pt` milik pengguna.
- Jangan ubah angka di `data/results.json`.
- Nama kelas dan urutannya mengikuti model (Kawung=0 … Truntum=4); kunci `data/motifs.json` harus sama persis.
- Tailwind v3 di-build oleh Next (tanpa CDN). Sistem desain: garis tipis, sudut kecil, satu aksen sogan;
  font Newsreader / IBM Plex Sans / IBM Plex Mono. Hindari kartu berbayang, pill, gradien, dan ikon dekoratif.
- Teks antarmuka Bahasa Indonesia; angka desimal pakai koma (`fmtId`).
- Setelah perubahan: `npm run lint` dan `npm run build`.
