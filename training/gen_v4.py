"""
Versi 4: + mode PRODUK, yaitu batik pada benda sehari-hari (tas, baju, bantal, rok, selendang, dompet)
          dengan perspektif, lipatan, bayangan, dan bagian non-batik (tali tas, resleting, list).
Versi 3: + gambar NEGATIF (foto tanpa batik, label kosong) dan latar FOTO NYATA.
Versi 2: + kain close-up memenuhi frame, motif terpotong di tepi, latar tekstur kain.

Mengubah dataset klasifikasi batik (folder per motif) menjadi dataset Object Detection sintetis
format YOLO. Data dibagi train/valid/test berdasarkan GAMBAR SUMBER (dan foto latar) supaya tidak
ada kebocoran data antar split. Mode setiap gambar dicatat di <split>/modes.json.

Komposisi tiap split:
  20% negatif   : foto nyata / kain non-batik, label kosong (termasuk orang berbaju biasa)
  15% close-up  : satu kain memenuhi frame (sebagian diberi lipatan & bayangan)
  20% produk    : 1-2 benda bermotif batik di atas foto nyata
  20% dipakai   : baju batik dipakai orang. Badan atas orang di foto COCO (bahu sampai pinggul, termasuk
                  lengan) diberi motif batik; terang-gelap foto asli dipertahankan sehingga lipatan baju terlihat.
                  Area diambil dari mask segmentasi COCO dan titik kunci (keypoints) bahu, pinggul, dan pergelangan.
  25% kolase    : 1-4 potongan motif datar (seperti v3)

Foto latar dan foto orang dibagi ke train/valid/test berdasarkan hash nama file, sehingga satu foto COCO
hanya pernah muncul di satu split.

Pemakaian:
  python gen_v4.py "Batik Motif Dataset" batik_detection_v4 folder_foto_latar \
                   person_keypoints_val2017.json folder_val2017
  (dua argumen terakhir opsional; tanpa keduanya mode dipakai diganti produk)
"""
import os, sys, glob, json, math, random, hashlib, yaml
import numpy as np
import cv2
from PIL import Image, ImageEnhance, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
BG_DIR = sys.argv[3] if len(sys.argv) > 3 else None
KP_JSON = sys.argv[4] if len(sys.argv) > 4 else None
COCO_DIR = sys.argv[5] if len(sys.argv) > 5 else None
SEED = 42
CANVAS = 640
N_IMAGES = {"train": 2400, "valid": 450, "test": 450}
MODE_RATIO = {"negatif": 0.20, "closeup": 0.15, "produk": 0.20, "dipakai": 0.20, "kolase": 0.25}
PHOTO_BG_RATIO = 0.60    # latar foto nyata untuk mode kolase/close-up
SPLIT = (0.70, 0.15, 0.15)
PRODUCTS = ["tas", "baju", "bantal", "rok", "selendang", "dompet"]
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

def split_of(path):
    """Split tetap per nama file foto: foto yang sama selalu masuk split yang sama."""
    u = int(hashlib.md5(os.path.basename(path).encode()).hexdigest()[:8], 16) / 2**32
    return "train" if u < SPLIT[0] else "valid" if u < SPLIT[0] + SPLIT[1] else "test"

bg_pools = {s: [] for s in N_IMAGES}
if BG_DIR:
    for f in sorted(glob.glob(os.path.join(BG_DIR, "**", "*.jpg"), recursive=True)):
        bg_pools[split_of(f)].append(f)
    print("Foto latar:", {s: len(v) for s, v in bg_pools.items()})

# orang di foto COCO yang badan atasnya bisa diberi motif (bahu & pinggul terlihat, cukup besar)
person_pools = {s: [] for s in N_IMAGES}
if KP_JSON and COCO_DIR:
    from pycocotools.coco import COCO
    coco = COCO(KP_JSON)
    for img_id in sorted(coco.getImgIds(catIds=[1])):
        info = coco.loadImgs(img_id)[0]
        anns = [a for a in coco.loadAnns(coco.getAnnIds(imgIds=img_id, catIds=[1], iscrowd=False))
                if a["num_keypoints"] >= 6 and a["area"] > 0.03 * info["width"] * info["height"]]
        good = [a for a in anns if min(a["keypoints"][5*3+2], a["keypoints"][6*3+2]) > 0
                and max(a["keypoints"][11*3+2], a["keypoints"][12*3+2]) > 0]
        if good:
            person_pools[split_of(info["file_name"])].append((os.path.join(COCO_DIR, info["file_name"]), info, good))
    print("Foto orang:", {s: len(v) for s, v in person_pools.items()})


# ---------------------------------------------------------------- latar (sama dengan v3)
def photo_background(split):
    im = Image.open(random.choice(bg_pools[split])).convert("RGB")
    w, h = im.size; s = min(w, h)
    crop = random.randint(int(s * 0.6), s)
    x = random.randint(0, w - crop); y = random.randint(0, h - crop)
    im = im.crop((x, y, x + crop, y + crop)).resize((CANVAS, CANVAS), Image.BICUBIC)
    if random.random() < 0.5: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    return im

def background():
    c1 = np.random.randint(0, 256, 3); c2 = np.random.randint(0, 256, 3)
    if random.random() < 0.5:
        bg = np.ones((CANVAS, CANVAS, 3)) * c1
    else:
        t = np.linspace(0, 1, CANVAS)[:, None, None]
        if random.random() < 0.5: t = t.transpose(1, 0, 2)
        bg = np.broadcast_to(c1 * (1 - t) + c2 * t, (CANVAS, CANVAS, 3)).astype(float)
    bg = bg + np.random.normal(0, random.uniform(2, 7), bg.shape)
    return Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8))

def fabric_background():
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
    bg = bg * np.where(m[..., None] == 1, random.uniform(0.75, 0.92), 1.0)
    return Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8))

def any_background(split, photo_ratio=PHOTO_BG_RATIO):
    if bg_pools[split] and random.random() < photo_ratio:
        return photo_background(split)
    return fabric_background() if random.random() < 0.4 else background()


# ---------------------------------------------------------------- utilitas motif
def augment(im):
    if random.random() < 0.5: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    if random.random() < 0.3: im = im.transpose(Image.FLIP_TOP_BOTTOM)
    im = ImageEnhance.Brightness(im).enhance(random.uniform(0.7, 1.3))
    im = ImageEnhance.Contrast(im).enhance(random.uniform(0.8, 1.2))
    im = ImageEnhance.Color(im).enhance(random.uniform(0.8, 1.2))
    return im

def pick_class(counts):
    """Kelas dengan jumlah objek paling sedikit, supaya distribusi seimbang."""
    return min(range(len(classes)), key=lambda j: counts[classes[j]] + random.random())

def texture(split, ci, w, h, scale=None):
    """Lembar kain batik berukuran w x h: satu motif diperbesar atau diulang (tile)."""
    patch = augment(Image.open(random.choice(pools[split][classes[ci]])).convert("RGB"))
    tile = int(max(w, h) * scale) if scale else int(max(w, h) * random.uniform(0.35, 1.1))
    tile = max(48, tile)
    patch = patch.resize((tile, tile), Image.BICUBIC)
    sheet = Image.new("RGB", (w + tile, h + tile))
    for i in range(0, sheet.width, tile):
        for j in range(0, sheet.height, tile):
            sheet.paste(patch, (i, j))
    ox, oy = random.randint(0, tile - 1), random.randint(0, tile - 1)
    return np.array(sheet.crop((ox, oy, ox + w, oy + h))).astype(np.float32)

def overlap(b, boxes, thr=0.05):
    x1, y1, x2, y2 = b
    for X1, Y1, X2, Y2 in boxes:
        iw = max(0, min(x2, X2) - max(x1, X1)); ih = max(0, min(y2, Y2) - max(y1, Y1))
        if iw * ih > thr * min((x2-x1)*(y2-y1), (X2-X1)*(Y2-Y1)): return True
    return False


# ---------------------------------------------------------------- lipatan & bayangan
def folds(rgb, mask, strength=1.0):
    """Lipatan kain: geser piksel dengan gelombang sinus, lalu beri bayangan sesuai kemiringan lipatan."""
    h, w = mask.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    ang = random.uniform(0, math.pi)
    u = xx * math.cos(ang) + yy * math.sin(ang)          # arah tegak lurus lipatan
    disp = np.zeros_like(u); slope = np.zeros_like(u)
    for _ in range(random.randint(1, 3)):
        lam = random.uniform(0.15, 0.45) * max(h, w)
        amp = random.uniform(0.003, 0.010) * max(h, w) * strength
        ph = random.uniform(0, 2 * math.pi)
        disp += amp * np.sin(2 * math.pi * u / lam + ph)
        slope += (amp * 2 * math.pi / lam) * np.cos(2 * math.pi * u / lam + ph)
    mx = xx + disp * math.cos(ang); my = yy + disp * math.sin(ang)
    rgb = cv2.remap(rgb, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    mask = cv2.remap(mask, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    shade = 1.0 + np.clip(slope, -1, 1) * random.uniform(0.25, 0.45) * strength
    return rgb * shade[..., None], mask

def lighting(rgb, mask):
    """Cahaya tidak rata + tepi benda lebih gelap supaya tampak bervolume."""
    h, w = mask.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    ang = random.uniform(0, 2 * math.pi)
    g = (xx / w - 0.5) * math.cos(ang) + (yy / h - 0.5) * math.sin(ang)
    light = random.uniform(0.85, 1.1) + g * random.uniform(0.2, 0.5)
    dist = cv2.distanceTransform((mask > 0.5).astype(np.uint8), cv2.DIST_L2, 5)
    edge = 0.7 + 0.3 * np.clip(dist / (0.06 * max(h, w) + 1), 0, 1)
    return rgb * (light * edge)[..., None]


# ---------------------------------------------------------------- bentuk benda
def solid_color():
    base = random.choice([(40, 30, 25), (90, 60, 35), (20, 20, 20), (150, 110, 70),
                          (60, 40, 30), (200, 180, 150), (30, 35, 60)])
    return np.array(base, np.float32) * random.uniform(0.8, 1.2)

def product_shape(kind, S):
    """Mengembalikan (mask_batik, layer_extra_rgb, mask_extra) pada kanvas S x S.
    mask_batik = area kain bermotif (yang diberi kotak); extra = bagian non-batik (tali, resleting, list)."""
    m = np.zeros((S, S), np.uint8); e = np.zeros((S, S), np.uint8)
    col = solid_color()
    s = S
    if kind == "tas":
        x1, y1, x2, y2 = int(.15*s), int(.33*s), int(.85*s), int(.95*s)
        cv2.rectangle(m, (x1, y1), (x2, y2), 255, -1)
        r = int(.06*s)
        for cx, cy in [(x1+r, y2-r), (x2-r, y2-r)]:   # sudut bawah membulat
            m[cy:y2+1, cx-r if cx < s//2 else cx: cx if cx < s//2 else cx+r+1] = 0
            cv2.circle(m, (cx, cy), r, 255, -1)
        t = int(random.uniform(.025, .045) * s)
        for cx in [int(.33*s), int(.67*s)]:
            cv2.ellipse(e, (cx, y1), (int(.11*s), int(.25*s)), 0, 180, 360, 255, t)
        if random.random() < .6:                      # list atas warna polos
            cv2.rectangle(e, (x1, y1), (x2, y1 + int(.05*s)), 255, -1)
    elif kind == "baju":
        pts = np.array([[.32,.12],[.42,.10],[.5,.16],[.58,.10],[.68,.12],[.95,.30],[.84,.44],
                        [.76,.38],[.76,.95],[.24,.95],[.24,.38],[.16,.44],[.05,.30]]) * s
        cv2.fillPoly(m, [pts.astype(np.int32)], 255)
        cv2.ellipse(m, (s//2, int(.11*s)), (int(.09*s), int(.06*s)), 0, 0, 360, 0, -1)
        if random.random() < .5:                      # kerah polos
            cv2.ellipse(e, (s//2, int(.11*s)), (int(.10*s), int(.07*s)), 0, 0, 180, 255, int(.025*s))
    elif kind == "bantal":
        n = 60; pts = []
        for k in range(4 * n):                        # sisi sedikit cekung seperti bantal terisi
            side, t = divmod(k, n); t /= n
            bow = .035 * math.sin(math.pi * t)
            p = [(.12+.76*t, .14+bow), (.88-bow, .12+.76*t), (.88-.76*t, .86-bow), (.12+bow, .88-.76*t)][side]
            pts.append(p)
        cv2.fillPoly(m, [(np.array(pts) * s).astype(np.int32)], 255)
        if random.random() < .5:
            cv2.polylines(e, [(np.array(pts) * s).astype(np.int32)], True, 255, int(.018*s))
    elif kind == "rok":
        xs = np.linspace(.12, .88, 40); hem = .92 + .025 * np.sin(xs * 40)
        pts = [(.32, .12), (.68, .12)] + [(x, y) for x, y in zip(xs[::-1], hem[::-1])]
        cv2.fillPoly(m, [(np.array(pts) * s).astype(np.int32)], 255)
        cv2.rectangle(e, (int(.31*s), int(.08*s)), (int(.69*s), int(.14*s)), 255, -1)  # ban pinggang
    elif kind == "selendang":
        t = np.linspace(0, 1, 50); wv = random.uniform(.13, .2)    # kain panjang yang sedikit melengkung
        cx = .2 + .65 * t; cy = .5 + random.uniform(-.08, .08) * np.sin(t * math.pi + random.uniform(0, 1))
        top = np.stack([cx, cy - wv], 1); bot = np.stack([cx, cy + wv], 1)[::-1]
        cv2.fillPoly(m, [(np.concatenate([top, bot]) * s).astype(np.int32)], 255)
        if random.random() < .5:                      # rumbai di ujung
            for yv in np.linspace(cy[0]-wv, cy[0]+wv, 9):
                cv2.line(e, (int(.2*s), int(yv*s)), (int(.12*s), int(yv*s)), 255, max(2, s//120))
    else:  # dompet
        x1, y1, x2, y2 = int(.15*s), int(.28*s), int(.85*s), int(.78*s)
        cv2.rectangle(m, (x1, y1), (x2, y2), 255, -1)
        cv2.line(e, (x1, y1 + int(.03*s)), (x2, y1 + int(.03*s)), 255, int(.025*s))  # resleting
        cv2.circle(e, (x2 - int(.06*s), y1 + int(.03*s)), int(.025*s), 255, -1)
    m[e > 0] = 0
    return m.astype(np.float32) / 255, col, e.astype(np.float32) / 255

def render_product(split, ci, S):
    """Benda bermotif batik (RGBA float) berukuran S x S beserta mask area batik."""
    kind = random.choice(PRODUCTS)
    mb, col, me = product_shape(kind, S)
    tex = texture(split, ci, S, S, scale=random.uniform(.22, .6))
    tex, mb = folds(tex, mb, strength=random.uniform(.5, 1.2))
    rgb = tex * mb[..., None] + col * me[..., None]
    alpha = np.clip(mb + me, 0, 1)
    rgb = lighting(rgb, alpha)
    return np.clip(rgb, 0, 255), alpha, mb

def warp(rgb, alpha, mb, S):
    """Rotasi + perspektif acak."""
    c = np.float32([[0, 0], [S, 0], [S, S], [0, S]])
    ang = math.radians(random.uniform(-25, 25)); ca, sa = math.cos(ang), math.sin(ang)
    d = (c - S / 2) @ np.float32([[ca, sa], [-sa, ca]]) + S / 2
    d += np.random.uniform(-.12, .12, d.shape).astype(np.float32) * S
    H = cv2.getPerspectiveTransform(c, d.astype(np.float32))
    x0, y0 = d.min(0); x1, y1 = d.max(0)
    T = np.float64([[1, 0, -x0], [0, 1, -y0], [0, 0, 1]]) @ H
    W2, H2 = int(math.ceil(x1 - x0)), int(math.ceil(y1 - y0))
    f = lambda a: cv2.warpPerspective(a, T, (W2, H2), flags=cv2.INTER_LINEAR, borderValue=0)
    return f(rgb), f(alpha), f(mb)

def paste_layer(canvas, rgb, alpha, mb, x, y):
    """Tempel layer di (x, y) dengan bayangan jatuh; kembalikan kotak area batik yang terlihat."""
    h, w = alpha.shape
    X1, Y1, X2, Y2 = max(0, x), max(0, y), min(CANVAS, x + w), min(CANVAS, y + h)
    if X2 <= X1 or Y2 <= Y1: return None
    sl = (slice(Y1 - y, Y2 - y), slice(X1 - x, X2 - x))
    a = cv2.GaussianBlur(alpha, (3, 3), 0)[sl][..., None]
    # bayangan
    off = int(random.uniform(.01, .03) * max(w, h))
    sh = np.zeros((CANVAS, CANVAS), np.float32)
    sx, sy = x + off, y + off
    SX1, SY1, SX2, SY2 = max(0, sx), max(0, sy), min(CANVAS, sx + w), min(CANVAS, sy + h)
    if SX2 > SX1 and SY2 > SY1:
        sh[SY1:SY2, SX1:SX2] = alpha[SY1 - sy:SY2 - sy, SX1 - sx:SX2 - sx]
        sh = cv2.GaussianBlur(sh, (0, 0), max(2, off))
        canvas *= (1 - random.uniform(.3, .5) * sh)[..., None]
    region = canvas[Y1:Y2, X1:X2]
    canvas[Y1:Y2, X1:X2] = region * (1 - a) + rgb[sl] * a
    vis = mb[sl] > 0.5
    if vis.sum() < 0.6 * (mb > 0.5).sum(): return None       # terlalu banyak terpotong tepi
    ys, xs = np.nonzero(vis)
    return (X1 + xs.min(), Y1 + ys.min(), X1 + xs.max() + 1, Y1 + ys.max() + 1)


# ---------------------------------------------------------------- mode gambar
def make_negatif(split, counts):
    canvas = photo_background(split) if bg_pools[split] and random.random() < 0.8 else fabric_background()
    return canvas, [], []

def make_closeup(split, counts):
    ci = pick_class(counts)
    cover = random.uniform(0.75, 1.0)
    w = h = int(CANVAS * cover)
    tex = texture(split, ci, w, h)
    m = np.ones((h, w), np.float32)
    if random.random() < 0.5:                        # kain dipakai/terlipat
        tex, _ = folds(tex, m, strength=random.uniform(.4, 1.0))
        tex = lighting(tex, m)
    x0 = random.randint(0, CANVAS - w); y0 = random.randint(0, CANVAS - h)
    canvas = np.array(any_background(split)).astype(np.float32)
    canvas[y0:y0 + h, x0:x0 + w] = np.clip(tex, 0, 255)
    counts[classes[ci]] += 1
    return Image.fromarray(canvas.astype(np.uint8)), [(x0, y0, x0 + w, y0 + h)], [ci]

def make_produk(split, counts):
    canvas = np.array(any_background(split, photo_ratio=0.8)).astype(np.float32)
    boxes, labels = [], []
    k = 1 if random.random() < 0.7 else 2
    for _ in range(k):
        ci = pick_class(counts)
        S = int(CANVAS * (random.uniform(.45, .9) if k == 1 else random.uniform(.35, .55)))
        for _try in range(20):
            rgb, alpha, mb = warp(*render_product(split, ci, S), S)
            h, w = alpha.shape
            x = random.randint(-int(.15 * w), CANVAS - int(.85 * w))
            y = random.randint(-int(.15 * h), CANVAS - int(.85 * h))
            trial = canvas.copy()
            b = paste_layer(trial, rgb, alpha, mb, x, y)
            if b is None or overlap(b, boxes): continue
            if (b[2] - b[0]) * (b[3] - b[1]) < 0.02 * CANVAS * CANVAS: continue
            canvas = trial; boxes.append(b); labels.append(ci); counts[classes[ci]] += 1
            break
    return Image.fromarray(np.clip(canvas, 0, 255).astype(np.uint8)), boxes, labels

def make_kolase(split, counts):
    canvas = any_background(split)
    boxes, labels = [], []
    k = random.choices([1, 2, 3, 4], weights=[3, 3, 2, 2])[0]
    for _ in range(k):
        ci = pick_class(counts)
        src = random.choice(pools[split][classes[ci]])
        size = random.randint(150, 420) if k == 1 else random.randint(110, 300)
        w = size; h = int(size * random.uniform(0.75, 1.33))
        patch = augment(Image.open(src).convert("RGB")).resize((w, h), Image.BICUBIC)
        for _try in range(30):
            mx, my = int(w * 0.3), int(h * 0.3)
            x = random.randint(-mx, CANVAS - w + mx); y = random.randint(-my, CANVAS - h + my)
            bx = (max(0, x), max(0, y), min(CANVAS, x + w), min(CANVAS, y + h))
            if not overlap(bx, boxes):
                canvas.paste(patch, (x, y)); boxes.append(bx)
                labels.append(ci); counts[classes[ci]] += 1
                break
    return canvas, boxes, labels

def upper_body(ann, H, W):
    """Mask badan atas: mask orang dibatasi sumbu bahu->pinggul, tanpa kepala dan telapak tangan."""
    m = np.ascontiguousarray(coco.annToMask(ann), dtype=np.float32)
    k = np.array(ann["keypoints"], np.float32).reshape(-1, 3)
    sh = k[[5, 6], :2][k[[5, 6], 2] > 0].mean(0)
    hp = k[[11, 12], :2][k[[11, 12], 2] > 0].mean(0)
    axis = hp - sh; L = float(np.linalg.norm(axis))
    if L < 20: return None, 0
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    t = ((xx - sh[0]) * axis[0] + (yy - sh[1]) * axis[1]) / (L * L)
    m = np.ascontiguousarray(m * ((t > random.uniform(-0.12, -0.05)) & (t < random.uniform(1.0, 1.2))), dtype=np.float32)
    for j in (9, 10):                                   # pergelangan -> buang telapak tangan
        if k[j, 2] > 0:
            cv2.circle(m, (int(k[j, 0]), int(k[j, 1])), int(0.13 * L), 0, -1)
    return m, L

def make_dipakai(split, counts):
    if not person_pools[split]:
        return make_produk(split, counts) + ("produk",)
    path, info, anns = random.choice(person_pools[split])
    im = np.array(Image.open(path).convert("RGB")).astype(np.float32)
    orig = im.copy(); H, W = im.shape[:2]
    random.shuffle(anns)
    region = np.zeros((H, W), np.float32); boxes_full, labels = [], []
    for ann in anns[:random.choice([1, 1, 2])]:
        m, L = upper_body(ann, H, W)
        if m is None or m.sum() < 0.01 * H * W: continue
        ci = pick_class(counts)
        tex = texture(split, ci, W, H, scale=random.uniform(.25, .6) * L / max(W, H))
        tex, _ = folds(tex, np.ones((H, W), np.float32), strength=random.uniform(.2, .6))
        lum = im.mean(2); med = np.median(lum[m > 0.5]) + 1
        shade = np.clip(lum / med, 0.35, 1.5) ** random.uniform(0.6, 0.9)   # terang-gelap foto asli
        a = cv2.GaussianBlur(m, (5, 5), 0)[..., None]
        im = im * (1 - a) + np.clip(tex * shade[..., None], 0, 255) * a
        labels.append(ci); counts[classes[ci]] += 1
        region = np.where(m > 0.5, len(labels), region)   # id per orang, bukan per kelas
    if not labels:
        return make_produk(split, counts) + ("produk",)
    # potong persegi yang memuat semua badan bermotif, lalu ubah ke 640x640
    ys, xs = np.nonzero(region > 0)
    s = min(H, W)
    x0 = int(np.clip((xs.min() + xs.max()) / 2 - s / 2, 0, W - s)); y0 = int(np.clip((ys.min() + ys.max()) / 2 - s / 2, 0, H - s))
    sc = CANVAS / s
    win = region[y0:y0 + s, x0:x0 + s]
    for idx, ci in enumerate(labels, 1):
        full, vis = (region == idx).sum(), (win == idx).sum()
        if vis * sc * sc < 0.01 * CANVAS * CANVAS or vis < 0.6 * full:
            # orang ini sebagian besar terpotong: kembalikan piksel aslinya supaya tidak ada batik tanpa label
            px = cv2.dilate((region == idx).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
            im[px] = orig[px]; region[region == idx] = 0; counts[classes[ci]] -= 1
    im = cv2.resize(im[y0:y0 + s, x0:x0 + s], (CANVAS, CANVAS), interpolation=cv2.INTER_AREA)
    reg = cv2.resize(region[y0:y0 + s, x0:x0 + s], (CANVAS, CANVAS), interpolation=cv2.INTER_NEAREST)
    boxes, keep = [], []
    for idx, ci in enumerate(labels, 1):
        yy, xx = np.nonzero(reg == idx)
        if len(xx) == 0: continue
        boxes.append((int(xx.min()), int(yy.min()), int(xx.max()) + 1, int(yy.max()) + 1)); keep.append(ci)
    if not keep:
        return make_produk(split, counts) + ("produk",)
    return Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)), boxes, keep, "dipakai"

MAKERS = {"negatif": make_negatif, "closeup": make_closeup, "produk": make_produk,
          "dipakai": make_dipakai, "kolase": make_kolase}

for split, n_img in N_IMAGES.items():
    os.makedirs(f"{OUT}/{split}/images", exist_ok=True)
    os.makedirs(f"{OUT}/{split}/labels", exist_ok=True)
    counts = {c: 0 for c in classes}
    modes = {}
    # jumlah per mode tepat sesuai rasio, urutan diacak
    plan = [m for m, r in MODE_RATIO.items() for _ in range(round(r * n_img))]
    plan = (plan + ["kolase"] * n_img)[:n_img]
    random.shuffle(plan)
    for i, mode in enumerate(plan):
        out = MAKERS[mode](split, counts)
        canvas, boxes, labels = out[:3]
        if len(out) == 4: mode = out[3]   # dipakai bisa jatuh ke produk
        if random.random() < 0.15: canvas = canvas.filter(ImageFilter.GaussianBlur(random.uniform(0.5, 1.2)))
        name = f"{split}_{i:05d}"
        modes[name] = mode
        canvas.save(f"{OUT}/{split}/images/{name}.jpg", quality=75)
        with open(f"{OUT}/{split}/labels/{name}.txt", "w") as f:
            for (x1, y1, x2, y2), ci in zip(boxes, labels):
                f.write(f"{ci} {(x1+x2)/2/CANVAS:.6f} {(y1+y2)/2/CANVAS:.6f} "
                        f"{(x2-x1)/CANVAS:.6f} {(y2-y1)/CANVAS:.6f}\n")
    json.dump(modes, open(f"{OUT}/{split}/modes.json", "w"), indent=0)
    per_mode = {m: sum(v == m for v in modes.values()) for m in MODE_RATIO}
    print(f"{split}: {n_img} gambar {per_mode}, objek per kelas {counts}")

yaml.safe_dump({"path": ".", "train": "train/images", "val": "valid/images", "test": "test/images",
                "nc": len(classes), "names": classes}, open(f"{OUT}/data.yaml", "w"), sort_keys=False)
print("Selesai ->", OUT)
