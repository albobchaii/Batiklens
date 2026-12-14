"""Ekspor best.pt ke ONNX untuk web, lalu verifikasi hasilnya identik dengan PyTorch.

Alur di fungsi detect() sama dengan lib/detector.ts (letterbox 640 -> ONNX -> decode -> NMS per kelas),
sehingga skrip ini sekaligus menguji logika yang dipakai di browser.
Letterbox & NMS diadaptasi dari Ultralytics (ultralytics/data/augment.py LetterBox,
non_max_suppression di ultralytics/utils), lisensi AGPL-3.0.

Pemakaian:
  pip install ultralytics onnx onnxruntime onnxslim
  python training/export_onnx.py best.pt batik_detection_v3/test/images
Hasil: best.onnx di sebelah best.pt -> salin ke public/model/best.onnx
"""
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image
from ultralytics import YOLO

CONF, IOU, SZ = 0.25, 0.45, 640  # sama dengan lib/config.ts


def letterbox(im):
    w, h = im.size
    r = min(SZ / w, SZ / h)
    nw, nh = round(w * r), round(h * r)
    left, top = (SZ - nw) // 2, (SZ - nh) // 2
    canvas = Image.new("RGB", (SZ, SZ), (114, 114, 114))
    canvas.paste(im.resize((nw, nh), Image.BILINEAR), (left, top))
    x = np.asarray(canvas, dtype=np.float32).transpose(2, 0, 1)[None] / 255.0
    return x, r, left, top


def iou(a, b):
    x1 = np.maximum(a[0], b[:, 0]); y1 = np.maximum(a[1], b[:, 1])
    x2 = np.minimum(a[2], b[:, 2]); y2 = np.minimum(a[3], b[:, 3])
    inter = np.clip(x2 - x1, 0, None) * np.clip(y2 - y1, 0, None)
    area = lambda t: (t[..., 2] - t[..., 0]) * (t[..., 3] - t[..., 1])
    return inter / (area(a) + area(b) - inter + 1e-9)


def detect(sess, im):
    x, r, left, top = letterbox(im)
    out = sess.run(None, {sess.get_inputs()[0].name: x})[0][0]  # [4+nc, 8400]
    scores = out[4:]
    cls, conf = scores.argmax(0), scores.max(0)
    keep = conf >= CONF
    b, cls, conf = out[:4, keep].T, cls[keep], conf[keep]
    boxes = np.stack([b[:, 0] - b[:, 2] / 2, b[:, 1] - b[:, 3] / 2, b[:, 0] + b[:, 2] / 2, b[:, 1] + b[:, 3] / 2], 1)
    order, kept = conf.argsort()[::-1], []
    while len(order):
        i, rest = order[0], order[1:]
        kept.append(i)
        order = rest[(iou(boxes[i], boxes[rest]) <= IOU) | (cls[rest] != cls[i])]  # NMS per kelas
    W, H = im.size
    clip = lambda v, m: float(min(max(v, 0), m))
    return [(int(cls[i]), float(conf[i]), [clip((boxes[i][0] - left) / r, W), clip((boxes[i][1] - top) / r, H),
                                           clip((boxes[i][2] - left) / r, W), clip((boxes[i][3] - top) / r, H)])
            for i in kept]


def box_iou(a, b):
    w = max(0, min(a[2], b[2]) - max(a[0], b[0])); h = max(0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = w * h
    return inter / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter + 1e-9)


def main(pt_path, img_dir):
    model = YOLO(pt_path)
    onnx_path = model.export(format="onnx", imgsz=SZ, opset=17, simplify=True, dynamic=False, nms=False)
    print("Model:", model.names)
    sess = ort.InferenceSession(onnx_path)

    imgs = sorted(Path(img_dir).glob("*.jpg"))
    same, d_conf, d_box = 0, [], []
    for p in imgs:
        im = Image.open(p).convert("RGB")
        a = detect(sess, im)
        r = model.predict(im, conf=CONF, iou=IOU, imgsz=SZ, verbose=False)[0]
        b = [(int(c), float(s), bb.tolist()) for c, s, bb in zip(r.boxes.cls, r.boxes.conf, r.boxes.xyxy)]
        ok, used = len(a) == len(b), set()
        for ca, sa, ba in a:  # pasangkan kotak berdasarkan kelas + IoU
            cand = [(j, box_iou(ba, bb)) for j, (cb, _, bb) in enumerate(b) if cb == ca and j not in used]
            cand = [c for c in cand if c[1] > 0.9]
            if not cand:
                ok = False
                continue
            j = max(cand, key=lambda c: c[1])[0]
            used.add(j)
            d_conf.append(abs(sa - b[j][1])); d_box.append(max(abs(u - v) for u, v in zip(ba, b[j][2])))
        same += ok
    print(f"{same}/{len(imgs)} gambar identik | selisih confidence maks {max(d_conf, default=0):.4f} "
          f"| selisih kotak maks {max(d_box, default=0):.2f} px")
    print("ONNX:", onnx_path)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
