/** Satu sumber kebenaran untuk arti tiap kelas pencahayaan. */

export const LUX_SCALE_MAX = 1000;

export const CLASS_INFO = {
  kurang: {
    key: 'kurang',
    text: 'Kurang',
    range: '< 250 lux',
    min: 0,
    max: 250,
    studyOk: 'Tidak',
    studyTone: 'bad',
    headline: 'Terlalu redup untuk belajar',
    summary:
      'Cahaya di meja berada di bawah batas SNI 6197 untuk ruang belajar (250–300 lux). Membaca dan menulis terlalu lama di kondisi ini membuat mata cepat lelah dan sulit fokus.',
    tips: [
      'Tambahkan lampu meja di sisi berlawanan dengan tangan menulis.',
      'Pindahkan meja lebih dekat ke jendela pada siang hari.',
      'Gunakan lampu putih (cool/neutral white) dengan daya lebih tinggi.',
    ],
  },
  cukup: {
    key: 'cukup',
    text: 'Cukup',
    range: '250–500 lux',
    min: 250,
    max: 500,
    studyOk: 'Ya',
    studyTone: 'good',
    headline: 'Nyaman untuk belajar',
    summary:
      'Tingkat cahaya memenuhi SNI 6197 untuk ruang belajar. Kondisi ini nyaman untuk membaca, menulis, dan mengerjakan tugas dalam waktu lama.',
    tips: [
      'Pertahankan posisi lampu agar bayangan tangan tidak jatuh ke kertas.',
      'Jika sering mengerjakan detail halus, lampu meja tambahan bisa membantu.',
    ],
  },
  berlebih: {
    key: 'berlebih',
    text: 'Berlebih',
    range: '> 500 lux',
    min: 500,
    max: Infinity,
    studyOk: 'Ya, waspada silau',
    studyTone: 'warn',
    headline: 'Sangat terang, waspadai silau',
    summary:
      'Cahaya sangat terang. Masih bisa dipakai membaca, tetapi pantulan dari kertas putih dan layar dapat menimbulkan silau dan membuat mata tegang. Batas 500 lux adalah keputusan penelitian ini, mengacu EN 12464-1 untuk tugas baca-tulis.',
    tips: [
      'Pasang tirai tipis atau diffuser untuk melembutkan cahaya langsung.',
      'Ubah sudut lampu agar tidak memantul langsung ke mata.',
      'Hindari meja menghadap langsung ke sinar matahari.',
    ],
  },
};

export const CLASS_ORDER = ['kurang', 'cukup', 'berlebih'];

/** false jika estimasi lux berada di luar rentang kelas hasil klasifikasi. */
export function luxConsistent(label, lux) {
  const c = CLASS_INFO[label];
  if (!c || lux == null) return true;
  return lux >= c.min && lux <= c.max;
}

export function formatLux(lux) {
  return lux == null ? '–' : Math.round(lux).toLocaleString('id-ID');
}
