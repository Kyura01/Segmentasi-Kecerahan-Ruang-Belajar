"""
API klasifikasi kecukupan pencahayaan.

  GET  /health   -> status + info model
  POST /predict  -> multipart field `file` (JPG/PNG), balas ClassificationResult (lihat web/src/services/api.js)

Jalankan:  uvicorn app:app --reload --port 8000   (dari folder backend/)
"""
import os
import time
from pathlib import Path

import cv2
import joblib
import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

import pipeline

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = Path(os.getenv('MODEL_PATH', BASE_DIR.parent / 'model_a_pencahayaan.joblib'))
MAX_BYTES = int(os.getenv('MAX_UPLOAD_MB', '20')) * 1024 * 1024
CORS_ORIGINS = os.getenv('CORS_ORIGINS', 'http://localhost:5173,http://127.0.0.1:5173').split(',')

payload = joblib.load(MODEL_PATH)
model = payload['model']
FEATURE_NAMES = payload['feature_names']
CONFIG = payload.get('config', {'linearize': True, 'use_otsu': True})

if FEATURE_NAMES != pipeline.FEATURE_NAMES:
    raise RuntimeError(f'Fitur model {FEATURE_NAMES} != fitur pipeline {pipeline.FEATURE_NAMES}')

# Model estimasi lux (opsional; buat dengan train_lux.py)
LUX_MODEL_PATH = Path(os.getenv('LUX_MODEL_PATH', BASE_DIR.parent / 'model_lux.joblib'))
lux_payload = joblib.load(LUX_MODEL_PATH) if LUX_MODEL_PATH.exists() else None

app = FastAPI(title='Klasifikasi Pencahayaan Ruang Belajar')
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in CORS_ORIGINS if o.strip()],
    # opsional, mis. https://nama-app(-[a-z0-9-]+)?\.vercel\.app untuk URL preview Vercel
    allow_origin_regex=os.getenv('CORS_ORIGIN_REGEX') or None,
    allow_methods=['GET', 'POST'],
    allow_headers=['*'],
)


def decode_image(data: bytes, max_dim: int = 800) -> np.ndarray:
    """Setara pipeline.read_image(), tapi dari bytes upload (bukan path)."""
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError('File bukan citra yang valid')
    h, w = img.shape[:2]
    if max(h, w) > max_dim:
        scale = max_dim / max(h, w)
        img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    return img


def classify(img_bgr: np.ndarray) -> dict:
    feats, (x, y, w, h), source = pipeline.extract_features(
        img_bgr, linearize=CONFIG.get('linearize', True), use_otsu=CONFIG.get('use_otsu', True)
    )
    X = np.array([[feats[k] for k in FEATURE_NAMES]], dtype=np.float64)
    proba = model.predict_proba(X)[0]
    idx = int(np.argmax(proba))
    H, W = img_bgr.shape[:2]
    lux_estimate = lux_mae = None
    if lux_payload is not None:
        Xl = np.array([[feats[k] for k in lux_payload['feature_names']]], dtype=np.float64)
        lux_estimate = int(round(max(0.0, float(lux_payload['model'].predict(Xl)[0]))))
        lux_mae = int(round(lux_payload['cv_mae']))
    return {
        'lux_estimate': lux_estimate,
        'lux_mae': lux_mae,
        'label': str(model.classes_[idx]),
        'confidence': float(proba[idx]),
        'probabilities': {str(c): float(p) for c, p in zip(model.classes_, proba)},
        # relatif 0..1 agar bisa digambar di atas citra asli berukuran berapa pun
        'roi': {'x': x / W, 'y': y / H, 'w': w / W, 'h': h / H},
        'roi_source': source,
        'features': {k: float(feats[k]) for k in FEATURE_NAMES},
    }


@app.get('/health')
def health():
    return {
        'status': 'ok',
        'model': MODEL_PATH.name,
        'classes': [str(c) for c in model.classes_],
        'feature_names': FEATURE_NAMES,
        'config': CONFIG,
        'trained_on': payload.get('trained_on'),
        'lux_model': lux_payload is not None,
    }


@app.post('/predict')
async def predict(file: UploadFile = File(...)):
    t0 = time.perf_counter()
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, f'File melebihi {MAX_BYTES // (1024 * 1024)} MB')
    if not data:
        raise HTTPException(400, 'File kosong')
    try:
        img = decode_image(data)
    except ValueError as e:
        raise HTTPException(415, str(e))
    result = classify(img)
    result['duration_ms'] = round((time.perf_counter() - t0) * 1000)
    return result
