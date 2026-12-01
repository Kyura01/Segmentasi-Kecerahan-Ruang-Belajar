"""
Salin ulang fungsi pengolahan citra dari notebook ke backend/pipeline.py.

  python sync_pipeline.py [path_notebook] [index_sel]

Default: ../collab/pcd_m4_Kel.Hmmmmm.ipynb, sel 5. Bagian visualisasi
(mulai '# --- Kode untuk menampilkan') dibuang.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
nb_path = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parent / 'collab' / 'pcd_m4_Kel.Hmmmmm.ipynb'
cell_idx = int(sys.argv[2]) if len(sys.argv) > 2 else 5

src = ''.join(json.loads(nb_path.read_text(encoding='utf-8'))['cells'][cell_idx]['source'])
cut = src.find('# --- Kode untuk menampilkan')
body = (src[:cut] if cut >= 0 else src).rstrip() + '\n'
for required in ('def segment_otsu', 'def extract_features', 'FEATURE_NAMES'):
    if required not in body:
        sys.exit(f'Sel {cell_idx} tidak berisi {required!r}; cek index sel.')

header = f'''"""
Pipeline pengolahan citra, disalin APA ADANYA dari {nb_path.relative_to(HERE.parent).as_posix()} (sel {cell_idx}).

JANGAN diubah tanpa melatih ulang model: model_a_pencahayaan.joblib dilatih dari fitur
yang dihasilkan kode persis ini. Jika notebook berubah, jalankan ulang backend/sync_pipeline.py.
"""
import cv2
import numpy as np

'''
(HERE / 'pipeline.py').write_text(header + body, encoding='utf-8')
print('pipeline.py diperbarui dari', nb_path.name)
