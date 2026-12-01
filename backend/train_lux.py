"""
Latih model estimasi lux (regresi linear dari fitur `mean` ROI linear) -> ../model_lux.joblib

  python train_lux.py

Membaca ../dataset/dataset.csv (id_foto, lux_rata, label) dan ../dataset/dataset pcd/<id>.jpg.
Fitur diekstrak dengan pipeline.extract_features, identik dengan notebook.
MAE dari cross-validation (5-fold x 5 ulangan) disimpan di payload dan dipakai UI sebagai "±".
"""
import csv
import sys
from pathlib import Path

import joblib
import numpy as np
import sklearn
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import KFold, cross_val_predict

import pipeline

ROOT = Path(__file__).resolve().parent.parent
DATASET = ROOT / 'dataset'
OUT = ROOT / 'model_lux.joblib'
FEATURES = ['mean']


def main():
    rows = list(csv.DictReader(open(DATASET / 'dataset.csv', encoding='utf-8')))
    X, y = [], []
    for r in rows:
        path = DATASET / 'dataset pcd' / f"{r['id_foto']}.jpg"
        feats, _, _ = pipeline.extract_features(pipeline.read_image(path))
        X.append([feats[k] for k in FEATURES])
        y.append(float(r['lux_rata']))
    X, y = np.array(X), np.array(y)

    errs = []
    for rep in range(5):
        pred = cross_val_predict(LinearRegression(), X, y, cv=KFold(5, shuffle=True, random_state=rep))
        errs.append(np.abs(np.clip(pred, 0, None) - y))
    errs = np.concatenate(errs)
    cv_mae = float(errs.mean())
    cv_med = float(np.median(errs))

    model = LinearRegression().fit(X, y)
    joblib.dump({
        'model': model,
        'feature_names': FEATURES,
        'cv_mae': cv_mae,
        'cv_median_abs_err': cv_med,
        'trained_on': len(y),
        'sklearn_version': sklearn.__version__,
    }, OUT)
    print(f'Data: {len(y)} citra, lux {y.min():.0f}-{y.max():.0f}')
    print(f'CV 5x5: MAE={cv_mae:.1f} lux, median |err|={cv_med:.1f} lux')
    print(f'lux = {model.coef_[0]:.1f} * mean + {model.intercept_:.1f}')
    print('Tersimpan:', OUT)


if __name__ == '__main__':
    sys.exit(main())
