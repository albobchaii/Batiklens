"""
Versi 3: + gambar NEGATIF (foto tanpa batik, label kosong) dan latar FOTO NYATA.
Versi 2: + kain close-up memenuhi frame, motif terpotong di tepi, latar tekstur kain.

Mengubah dataset klasifikasi batik (folder per motif) menjadi dataset
Object Detection sintetis format YOLOv8.

Setiap gambar 640x640 berisi 1-4 potongan motif batik yang ditempel di
latar acak (warna, gradasi, noise). Posisi tiap potongan dicatat sebagai
bounding box. Data dibagi train/valid/test berdasarkan GAMBAR SUMBER
(bukan gambar sintetis) supaya tidak ada kebocoran data antar split.

Pemakaian:
  python gen_v3.py "Batik Motif Dataset" batik_detection_v3 folder_foto_latar
"""
import os, sys, glob, random, yaml
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
BG_DIR = sys.argv[3] if len(sys.argv) > 3 else None
SEED = 42
CANVAS = 640
N_IMAGES = {"train": 2400, "valid": 450, "test": 450}
FULLFRAME_RATIO = 0.30   # 30% gambar berupa kain close-up memenuhi frame
NEG_RATIO = 0.20         # 20% gambar NEGATIF: tanpa batik, label kosong
PHOTO_BG_RATIO = 0.60    # 60% latar memakai foto nyata (jika folder latar diberikan)
SPLIT = (0.70, 0.15, 0.15)
random.seed(SEED); np.random.seed(SEED)

classes = sorted(d for d in os.listdir(SRC) if os.path.isdir(os.path.join(SRC, d)))
print("Kelas:", classes)

# 1) bagi gambar SUMBER per kelas (stratified) ke train/valid/test
pools = {s: {c: [] for c in classes} for s in N_IMAGES}
for c in classes:
    files = sorted(glob.glob(os.path.join(SRC, c, "*.jpg")))
    random.shuffle(files)
    n = len(files); a = int(n * SPLIT[0]); b = a + int(n * SPLIT[1])
    pools["train"][c], pools["valid"][c], pools["test"][c] = files[:a], files[a:b], files[b:]
    print(f"  {c:<12} sumber: train {a}, valid {b-a}, test {n-b}")

# foto latar dibagi per split juga, supaya foto yang sama tidak muncul di train dan test
bg_pools = {s: [] for s in N_IMAGES}
if BG_DIR:
    bgs = sorted(glob.glob(os.path.join(BG_DIR, "**", "*.jpg"), recursive=True))
    random.shuffle(bgs)
    n = len(bgs); a = int(n * SPLIT[0]); b = a + int(n * SPLIT[1])
    bg_pools["train"], bg_pools["valid"], bg_pools["test"] = bgs[:a], bgs[a:b], bgs[b:]
    print(f"Foto latar: {n} (train {a}, valid {b-a}, test {n-b})")

def photo_background(split):
    """Potongan acak dari foto nyata, diubah ke 640x640."""
    im = Image.open(random.choice(bg_pools[split])).convert("RGB")
    w, h = im.size; s = min(w, h)
    crop = random.randint(int(s * 0.6), s)
    x = random.randint(0, w - crop); y = random.randint(0, h - crop)
    im = im.crop((x, y, x + crop, y + crop)).resize((CANVAS, CANVAS), Image.BICUBIC)
    if random.random() < 0.5: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    return im

def any_background(split):
    if bg_pools[split] and random.random() < PHOTO_BG_RATIO:
        return photo_background(split)
    return fabric_background() if random.random() < 0.4 else background()

def background():
    """Latar acak: warna polos / gradasi, plus noise ringan."""
    c1 = np.random.randint(0, 256, 3); c2 = np.random.randint(0, 256, 3)
    if random.random() < 0.5:
        bg = np.ones((CANVAS, CANVAS, 3)) * c1
    else:
        t = np.linspace(0, 1, CANVAS)[:, None, None]
        if random.random() < 0.5: t = t.transpose(1, 0, 2)
        bg = np.broadcast_to(c1 * (1 - t) + c2 * t, (CANVAS, CANVAS, 3)).astype(float)
    bg = bg + np.random.normal(0, random.uniform(2, 7), bg.shape)
    return Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8))

def augment(im):
    if random.random() < 0.5: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    if random.random() < 0.3: im = im.transpose(Image.FLIP_TOP_BOTTOM)
    im = ImageEnhance.Brightness(im).enhance(random.uniform(0.7, 1.3))
    im = ImageEnhance.Contrast(im).enhance(random.uniform(0.8, 1.2))
    im = ImageEnhance.Color(im).enhance(random.uniform(0.8, 1.2))
    return im

def overlap(b, boxes, thr=0.05):
    x1, y1, x2, y2 = b
    for X1, Y1, X2, Y2 in boxes:
        iw = max(0, min(x2, X2) - max(x1, X1)); ih = max(0, min(y2, Y2) - max(y1, Y1))
        if iw * ih > thr * min((x2-x1)*(y2-y1), (X2-X1)*(Y2-Y1)): return True
    return False

def fabric_background():
    """Latar tekstur kain polos/garis/kotak (bukan batik) supaya model tidak bergantung pada latar polos."""
    bg = np.array(background()).astype(float)
    kind = random.choice(["stripes", "checks", "weave"])
    yy, xx = np.mgrid[0:CANVAS, 0:CANVAS]
    period = random.randint(8, 40)
    if kind == "stripes":
        m = ((xx + yy * random.choice([0, 1])) // period) % 2
    elif kind == "checks":
        m = ((xx // period) + (yy // period)) % 2
    else:
        m = (np.sin(xx / period * 3) * np.sin(yy / period * 3) > 0).astype(int)
    shade = random.uniform(0.75, 0.92)
    bg = bg * np.where(m[..., None] == 1, shade, 1.0)
    return Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8))

def fullframe(split, counts):
    """Satu kain menutupi (hampir) seluruh gambar, boleh terpotong di tepi -> meniru foto close-up."""
    ci = min(range(len(classes)), key=lambda j: counts[classes[j]] + random.random())
    src = random.choice(pools[split][classes[ci]])
    patch = augment(Image.open(src).convert("RGB"))
    if random.random() < 0.5:   # perbesar: motif terlihat besar seperti difoto dekat
        patch = patch.resize((random.randint(640, 900),) * 2, Image.BICUBIC)
    else:                       # ulang (tile) supaya motif tampak kecil-kecil seperti satu lembar kain
        t = random.randint(2, 4); tile = patch.resize((CANVAS // t + 1,) * 2, Image.BICUBIC)
        patch = Image.new("RGB", (CANVAS + tile.width, CANVAS + tile.height))
        for i in range(0, patch.width, tile.width):
            for j in range(0, patch.height, tile.height):
                patch.paste(tile, (i, j))
    cover = random.uniform(0.75, 1.0)            # seberapa luas kain menutupi gambar
    w = h = int(CANVAS * cover)
    x0 = random.randint(0, CANVAS - w); y0 = random.randint(0, CANVAS - h)
    canvas = any_background(split)
    ox = random.randint(0, max(0, patch.width - w)); oy = random.randint(0, max(0, patch.height - h))
    canvas.paste(patch.crop((ox, oy, ox + w, oy + h)), (x0, y0))
    counts[classes[ci]] += 1
    return canvas, [(x0, y0, x0 + w, y0 + h)], [ci]

for split, n_img in N_IMAGES.items():
    os.makedirs(f"{OUT}/{split}/images", exist_ok=True)
    os.makedirs(f"{OUT}/{split}/labels", exist_ok=True)
    counts = {c: 0 for c in classes}
    for i in range(n_img):
        r = random.random()
        if r < NEG_RATIO:
            # gambar negatif: foto nyata / kain non-batik saja, TANPA label
            canvas = photo_background(split) if bg_pools[split] and random.random() < 0.8 else fabric_background()
            boxes, labels, k = [], [], 0
        elif r < NEG_RATIO + FULLFRAME_RATIO:
            canvas, boxes, labels = fullframe(split, counts)
            k = 0
        else:
            canvas = any_background(split)
            boxes, labels = [], []
            k = random.choices([1, 2, 3, 4], weights=[3, 3, 2, 2])[0]
        for _ in range(k):  # mode kolase: 1-4 potongan, boleh terpotong di tepi
            ci = min(range(len(classes)), key=lambda j: counts[classes[j]] + random.random())  # jaga keseimbangan kelas
            src = random.choice(pools[split][classes[ci]])
            size = random.randint(150, 420) if k == 1 else random.randint(110, 300)
            w = size; h = int(size * random.uniform(0.75, 1.33))
            patch = augment(Image.open(src).convert("RGB")).resize((w, h), Image.BICUBIC)
            for _try in range(30):
                mx, my = int(w * 0.3), int(h * 0.3)   # boleh keluar tepi maks 30%
                x = random.randint(-mx, CANVAS - w + mx); y = random.randint(-my, CANVAS - h + my)
                bx = (max(0, x), max(0, y), min(CANVAS, x + w), min(CANVAS, y + h))
                if not overlap(bx, boxes):
                    canvas.paste(patch, (x, y)); boxes.append(bx)
                    labels.append(ci); counts[classes[ci]] += 1
                    break
        if random.random() < 0.15: canvas = canvas.filter(ImageFilter.GaussianBlur(random.uniform(0.5, 1.2)))
        name = f"{split}_{i:05d}"
        canvas.save(f"{OUT}/{split}/images/{name}.jpg", quality=75)
        with open(f"{OUT}/{split}/labels/{name}.txt", "w") as f:
            for (x1, y1, x2, y2), ci in zip(boxes, labels):
                f.write(f"{ci} {(x1+x2)/2/CANVAS:.6f} {(y1+y2)/2/CANVAS:.6f} "
                        f"{(x2-x1)/CANVAS:.6f} {(y2-y1)/CANVAS:.6f}\n")
    print(f"{split}: {n_img} gambar, objek per kelas {counts}")

yaml.safe_dump({"path": ".", "train": "train/images", "val": "valid/images", "test": "test/images",
                "nc": len(classes), "names": classes}, open(f"{OUT}/data.yaml", "w"), sort_keys=False)
print("Selesai ->", OUT)
