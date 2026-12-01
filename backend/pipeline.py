"""
Pipeline pengolahan citra, disalin APA ADANYA dari collab/pcd_m4_Kel.Hmmmmm.ipynb (sel 5).

JANGAN diubah tanpa melatih ulang model: model_a_pencahayaan.joblib dilatih dari fitur
yang dihasilkan kode persis ini. Jika notebook berubah, jalankan ulang backend/sync_pipeline.py.
"""
import cv2
import numpy as np

def read_image(path, max_dim=800):
    img = cv2.imread(str(path), cv2.IMREAD_COLOR)
    if img is None:
        raise FileNotFoundError(path)

    # Resize gambar jika terlalu besar ---
    h, w = img.shape[:2]
    if max(h, w) > max_dim:
        scale = max_dim / max(h, w)
        new_w, new_h = int(w * scale), int(h * scale)
        img = cv2.resize(img, (new_w, new_h), interpolation=cv2.INTER_AREA)

    return img

def to_gray_linear(img_bgr):
    g = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0
    return np.where(g <= 0.04045, g / 12.92, ((g + 0.055) / 1.055) ** 2.4)

def to_gray_encoded(img_bgr):
    return cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0

MIN_FRAC = 0.06
MAX_OFF = 0.6

def segment_otsu(img_bgr, work_dim=400, shrink=0.08, return_debug=False):
    H0, W0 = img_bgr.shape[:2]
    scale = work_dim / max(H0, W0)
    small = cv2.resize(img_bgr, (int(W0 * scale), int(H0 * scale)),
                       interpolation=cv2.INTER_AREA) if scale < 1 else img_bgr.copy()
    if scale >= 1:
        scale = 1.0
    H, W = small.shape[:2]
    img_area = H * W

    # --- 1. Ruang warna Lab ---
    small = cv2.GaussianBlur(small, (5, 5), 0)  # redam noise sensor (penting di foto gelap)
    lab = cv2.cvtColor(small, cv2.COLOR_BGR2LAB).astype(np.float32)
    L = lab[:, :, 0]
    chroma = np.sqrt((lab[:, :, 1] - 128) ** 2 + (lab[:, :, 2] - 128) ** 2)

    # --- 2. Normalisasi iluminasi (estimasi cahaya latar) ---
    ksz = int(0.6 * min(H, W)) | 1
    kernel_bg = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (ksz, ksz))
    bg = cv2.morphologyEx(L, cv2.MORPH_OPEN, kernel_bg)
    bg = cv2.GaussianBlur(bg, (0, 0), sigmaX=min(H, W) / 8)
    ratio = L / (bg + 5.0)                      # >1 berarti lebih terang dari latar
    ratio_u8 = cv2.normalize(ratio, None, 0, 255, cv2.NORM_MINMAX).astype(np.uint8)

    # Chroma dinormalisasi relatif ke kecerahan (di foto gelap chroma ikut mengecil)
    chroma_rel = chroma / (L + 10.0)
    chroma_u8 = cv2.normalize(chroma_rel, None, 0, 255, cv2.NORM_MINMAX).astype(np.uint8)

    # Skor "keputihan": terang relatif dan tidak berwarna
    white_score = cv2.addWeighted(ratio_u8, 0.6, 255 - chroma_u8, 0.4, 0)

    k5 = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5))

    def clean(mask):
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, k5)
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, k5, iterations=2)
        return mask

    masks = {}
    # --- Kandidat A: Otsu pada skor keputihan ---
    _, mA = cv2.threshold(white_score, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    masks['otsu_lab'] = clean(mA)

    # --- Kandidat B: Adaptive threshold pada rasio kecerahan ---
    block = int(0.5 * min(H, W)) | 1
    mB = cv2.adaptiveThreshold(ratio_u8, 255, cv2.ADAPTIVE_THRESH_MEAN_C,
                               cv2.THRESH_BINARY, block, -5)
    masks['adaptive'] = clean(mB)

    # --- Kandidat C: Canny pada L yang sudah di-CLAHE ---
    clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))
    L_eq = clahe.apply(cv2.normalize(L, None, 0, 255, cv2.NORM_MINMAX).astype(np.uint8))
    med = float(np.median(L_eq))
    edges = cv2.Canny(L_eq, int(max(0, 0.66 * med)), int(min(255, 1.33 * med)))
    edges = cv2.dilate(edges, k5, iterations=1)
    mC = np.zeros_like(edges)
    cnts_e, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for c in cnts_e:
        hull = cv2.convexHull(c)
        cv2.drawContours(mC, [hull], -1, 255, thickness=cv2.FILLED)
    masks['canny'] = cv2.erode(mC, k5, iterations=1)  # buang tebal garis hasil dilasi

    # --- Kandidat D: terang + tekstur halus (meja putih/abu yang bertekstur) ---
    # Simpangan baku lokal: kertas mulus, meja kayu/laminasi punya serat & noda.
    Lf = L / 255.0
    mu = cv2.blur(Lf, (9, 9))
    local_std = np.sqrt(np.maximum(cv2.blur(Lf * Lf, (9, 9)) - mu * mu, 0))
    tex_u8 = cv2.normalize(local_std, None, 0, 255, cv2.NORM_MINMAX).astype(np.uint8)
    smooth_score = cv2.addWeighted(ratio_u8, 0.5, 255 - tex_u8, 0.5, 0)
    _, mD = cv2.threshold(smooth_score, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    masks['smooth'] = clean(cv2.bitwise_and(mD, masks['otsu_lab']))

    # --- Kandidat E: Otsu dua tingkat ---
    # Jika meja juga terang, Otsu pertama menggabungkan meja + kertas.
    # Otsu kedua hanya pada piksel yang lolos tahap pertama memisahkan yang paling putih.
    sel = white_score[masks['otsu_lab'] > 0]
    if sel.size > 50:
        t2, _ = cv2.threshold(sel.reshape(-1, 1), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        masks['otsu_2lvl'] = clean(((white_score > t2) & (masks['otsu_lab'] > 0)).astype(np.uint8) * 255)

    # --- Kandidat F: mask terang dipotong oleh tepi ---
    # Jika kertas menyatu dengan meja terang, garis tepi (Canny) dipakai sebagai
    # "pisau" untuk memisahkan keduanya, lalu erosi memutus jembatan tipis.
    edges_fine = cv2.Canny(L_eq, int(max(0, 0.4 * med)), int(min(255, 0.9 * med)))
    edges_fine = cv2.dilate(edges_fine, k5, iterations=1)
    for name in ['otsu_lab', 'smooth']:
        cut = cv2.bitwise_and(masks[name], cv2.bitwise_not(edges_fine))
        cut = cv2.erode(cut, k5, iterations=2)
        masks[name + '_cut'] = cv2.dilate(cut, k5, iterations=2)

    # --- Kandidat G: pisah warna di dalam area terang ---
    # Meja putih/krem dan kertas sama-sama terang, tapi white balance kamera ponsel
    # membuat keduanya beda tipis di kanal a* atau b* (mis. kertas sedikit kebiruan,
    # meja kekuningan). Otsu pada a* dan b* HANYA di dalam area terang memisahkannya.
    bright = masks['otsu_lab'] > 0
    if bright.sum() > 100:
        for ch, nm in [(1, 'a'), (2, 'b')]:
            chan = cv2.normalize(lab[:, :, ch], None, 0, 255, cv2.NORM_MINMAX).astype(np.uint8)
            vals = chan[bright].reshape(-1, 1)
            if vals.max() - vals.min() < 4:      # tidak ada beda warna, lewati
                continue
            t, _ = cv2.threshold(vals, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
            hi = ((chan > t) & bright).astype(np.uint8) * 255
            lo = ((chan <= t) & bright).astype(np.uint8) * 255
            masks['split_' + nm + '_hi'] = clean(hi)
            masks['split_' + nm + '_lo'] = clean(lo)

    # --- Penilaian kandidat ---
    k_ring = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))
    best = None
    for src, mask in masks.items():
        cnts, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for c in cnts:
            area = cv2.contourArea(c)
            frac = area / img_area
            if not (MIN_FRAC <= frac <= 0.70):
                continue

            (cx, cy), (rw, rh), _ = cv2.minAreaRect(c)
            if rw < 1 or rh < 1:
                continue
            rectangularity = area / (rw * rh)          # 1.0 = persegi panjang sempurna
            aspect = max(rw, rh) / min(rw, rh)         # A4 = 1.41
            if rectangularity < 0.70 or aspect > 2.5:
                continue

            cmask = np.zeros((H, W), np.uint8)
            cv2.drawContours(cmask, [c], -1, 255, thickness=cv2.FILLED)
            inner = cv2.erode(cmask, k5, iterations=2)
            ring = cv2.subtract(cv2.dilate(cmask, k_ring), cmask)
            if inner.sum() == 0 or ring.sum() == 0:
                continue

            # Kontras: kertas harus lebih terang dari sekelilingnya (pakai rasio, invarian eksposur)
            contrast = ratio[inner > 0].mean() - ratio[ring > 0].mean()
            # Beda warna (a*, b*) terhadap cincin: berguna saat meja sama terangnya
            ab_in = lab[:, :, 1:][inner > 0].mean(axis=0)
            ab_ring = lab[:, :, 1:][ring > 0].mean(axis=0)
            color_diff = float(np.linalg.norm(ab_in - ab_ring)) / 40.0
            if contrast < -0.05:          # kertas tidak mungkin jauh lebih gelap dari sekitarnya
                continue
            distinct = max(contrast, 0.0) + 0.5 * color_diff
            if distinct <= 0.02:
                continue
            # Keseragaman: kertas teksturnya halus
            uniform = 1.0 / (1.0 + ratio[inner > 0].std() * 5)
            # Chroma rendah di dalam kertas
            neutral = 1.0 / (1.0 + chroma_rel[inner > 0].mean() * 4)
            # Rasio sisi mendekati kertas (1.0 sampai 1.6 paling ideal)
            aspect_score = 1.0 if aspect <= 1.6 else max(0.3, 1.0 - (aspect - 1.6))
            # Penalti jika menempel tepi citra (ciri "garis cahaya" / latar)
            x, y, w, h = cv2.boundingRect(c)
            touches = sum([x <= 2, y <= 2, x + w >= W - 2, y + h >= H - 2])
            border_pen = [1.0, 0.8, 0.3, 0.1, 0.05][touches]

            M = cv2.moments(c)
            ccx, ccy = (M['m10'] / M['m00'], M['m01'] / M['m00']) if M['m00'] else (W / 2, H / 2)
            off = max(abs(ccx - W / 2) / (W / 2), abs(ccy - H / 2) / (H / 2))
            if off > MAX_OFF:
                continue
            center_w = 1.0 - 0.6 * off
            score = (rectangularity ** 2) * distinct * uniform * neutral \
                    * aspect_score * border_pen * np.sqrt(frac) * center_w

            if best is None or score > best[0]:
                best = (score, c, src, cmask)

    if best is None:
        return (None, None) if return_debug else None

    score, c, src, cmask = best
    x, y, w, h = cv2.boundingRect(c)
    # Kertas miring -> bbox memuat sudut meja. Kecilkan lebih banyak jika fill rendah.
    fill = cv2.contourArea(c) / float(w * h)
    s = min(0.30, shrink + 0.5 * (1.0 - fill))
    dx, dy = int(round(w * s)), int(round(h * s))
    x, y, w, h = x + dx, y + dy, max(1, w - 2 * dx), max(1, h - 2 * dy)

    # Kembalikan ke skala citra input
    inv = 1.0 / scale
    box = (int(x * inv), int(y * inv), int(w * inv), int(h * inv))
    if return_debug:
        return box, {'source': src, 'score': float(score), 'fill': float(fill)}
    return box

def fixed_box(img_bgr, ratio=0.35):
    h, w = img_bgr.shape[:2]
    bw, bh = int(w * ratio), int(h * ratio)
    return (w - bw) // 2, (h - bh) // 2, bw, bh

FEATURE_NAMES = ['mean','median','std','p5','p95','entropy','prop_dark','prop_bright']

def extract_features(img_bgr, linearize=True, use_otsu=True):
    gray = to_gray_linear(img_bgr) if linearize else to_gray_encoded(img_bgr)
    box = segment_otsu(img_bgr) if use_otsu else None
    source = 'otsu' if box is not None else 'fixed'
    if box is None:
        box = fixed_box(img_bgr)
    x, y, w, h = box
    crop = gray[y:y+h, x:x+w].ravel()
    if crop.size == 0:
        crop = gray.ravel()
    hist, _ = np.histogram(crop, bins=64, range=(0, 1))
    prob = hist / (hist.sum() + 1e-9)
    entropy = float(-(prob * np.log2(prob + 1e-9)).sum())
    return {
        'mean': float(crop.mean()),
        'median': float(np.median(crop)),
        'std': float(crop.std()),
        'p5': float(np.percentile(crop, 5)),
        'p95': float(np.percentile(crop, 95)),
        'entropy': entropy,
        'prop_dark': float((crop < 0.25).mean()),
        'prop_bright': float((crop > 0.75).mean()),
    }, box, source
