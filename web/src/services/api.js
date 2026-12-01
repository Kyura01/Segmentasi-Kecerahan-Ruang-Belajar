/**
 * Satu-satunya pintu ke "AI".
 *
 * Default: memanggil backend FastAPI (backend/app.py) di VITE_API_URL
 * (default http://localhost:8000) yang memuat model_a_pencahayaan.joblib.
 *
 * VITE_USE_MOCK=true -> mode demo tanpa backend: fitur dihitung di browser dari
 * kotak tengah (setara fixed_box) dan kelas ditentukan dengan ambang sederhana.
 *
 * @typedef {Object} ClassificationResult
 * @property {'kurang'|'cukup'|'berlebih'} label
 * @property {number} confidence            0..1
 * @property {{x:number,y:number,w:number,h:number}} roi  relatif 0..1 terhadap lebar/tinggi citra
 * @property {'otsu'|'fixed'} roi_source
 * @property {{mean:number,median:number,std:number,p5:number,p95:number,entropy:number,prop_dark:number,prop_bright:number}} features
 * @property {number} duration_ms
 */

export const CLASSES = ['kurang', 'cukup', 'berlebih'];
export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '');
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png'];

export function isAcceptedImage(file) {
  return ACCEPTED_TYPES.includes(file.type) || /\.(jpe?g|png)$/i.test(file.name);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('File bukan citra yang valid'));
    };
    img.src = url;
  });
}

function srgbToLinear(v) {
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function percentile(sorted, p) {
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.round((p / 100) * (sorted.length - 1))));
  return sorted[idx];
}

/** Ekstraksi 8 fitur seperti extract_features() di notebook, pada kotak tengah 50%. */
function extractFeatures(img, maxDim = 400) {
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const W = Math.max(1, Math.round(img.width * scale));
  const H = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, W, H);

  const roi = { x: 0.325, y: 0.325, w: 0.35, h: 0.35 }; // fixed_box(ratio=0.35)
  const x0 = Math.round(roi.x * W);
  const y0 = Math.round(roi.y * H);
  const bw = Math.max(1, Math.round(roi.w * W));
  const bh = Math.max(1, Math.round(roi.h * H));
  const { data } = ctx.getImageData(x0, y0, bw, bh);

  const vals = new Float32Array(data.length / 4);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    // Bobot grayscale OpenCV (BT.601), lalu linearisasi sRGB
    const g = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
    vals[j] = srgbToLinear(g);
  }

  const n = vals.length;
  let sum = 0;
  let dark = 0;
  let bright = 0;
  const hist = new Array(64).fill(0);
  for (const v of vals) {
    sum += v;
    if (v < 0.25) dark++;
    if (v > 0.75) bright++;
    hist[Math.min(63, Math.floor(v * 64))]++;
  }
  const mean = sum / n;
  let sq = 0;
  for (const v of vals) sq += (v - mean) ** 2;
  const sorted = Array.from(vals).sort((a, b) => a - b);
  let entropy = 0;
  for (const h of hist) {
    const p = h / n;
    if (p > 0) entropy -= p * Math.log2(p);
  }

  return {
    roi,
    features: {
      mean,
      median: percentile(sorted, 50),
      std: Math.sqrt(sq / n),
      p5: percentile(sorted, 5),
      p95: percentile(sorted, 95),
      entropy,
      prop_dark: dark / n,
      prop_bright: bright / n,
    },
  };
}

/** Aturan pengganti model sementara (ambang pada rerata linear). */
function mockDecide(features) {
  const LOW = 0.15;
  const HIGH = 0.45;
  const m = features.mean;
  const label = m < LOW ? 'kurang' : m <= HIGH ? 'cukup' : 'berlebih';
  const dist = Math.min(Math.abs(m - LOW), Math.abs(m - HIGH));
  const confidence = Math.min(0.99, 0.55 + dist * 3);
  return { label, confidence };
}

/**
 * Klasifikasikan satu citra.
 * @param {File} file
 * @returns {Promise<ClassificationResult>}
 */
export async function classifyImage(file) {
  if (!isAcceptedImage(file)) {
    throw new Error('Format tidak didukung (hanya JPG/PNG)');
  }
  return USE_MOCK ? classifyMock(file) : classifyRemote(file);
}

async function classifyRemote(file) {
  const form = new FormData();
  form.append('file', file);
  let res;
  try {
    res = await fetch(`${API_URL}/predict`, { method: 'POST', body: form });
  } catch {
    throw new Error(`Backend tidak dapat dihubungi (${API_URL}). Pastikan server berjalan.`);
  }
  if (!res.ok) {
    let msg = `Server error ${res.status}`;
    try {
      const body = await res.json();
      if (body?.detail) msg = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
    } catch {
      /* body bukan JSON */
    }
    throw new Error(msg);
  }
  return res.json();
}

/** Cek backend hidup; dipakai halaman Beranda. */
export async function checkHealth() {
  if (USE_MOCK) return { status: 'mock' };
  const res = await fetch(`${API_URL}/health`);
  if (!res.ok) throw new Error(`Server error ${res.status}`);
  return res.json();
}

async function classifyMock(file) {
  const t0 = performance.now();
  const img = await loadImage(file);
  const { roi, features } = extractFeatures(img);
  const { label, confidence } = mockDecide(features);
  await sleep(500 + Math.random() * 700); // simulasi waktu proses server
  return {
    label,
    confidence,
    // koefisien sama dengan model_lux.joblib (lux = 1005.1 * mean + 82.1)
    lux_estimate: Math.max(0, Math.round(1005.1 * features.mean + 82.1)),
    lux_mae: 83,
    roi,
    roi_source: 'fixed',
    features,
    duration_ms: Math.round(performance.now() - t0),
  };
}
