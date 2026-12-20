"""Yıllık profil tahmini v2: trendi yakalayan modeller.

v1'in zayıflığı: LightGBM geçmişin ortalamasını öğreniyor, güneşle derinleşen öğlen düşüşünü her yıl az tahmin ediyor.
Bu sürümde denenenler (hepsi yalnız test yılından ÖNCEKİ veriyle):
  naif        : geçen yılın (ay, saat, hafta sonu) ortalama göreli profili
  lgbm        : v1 modeli
  trend       : geçen yıl profili + phi * (son 3 yılın yıllık eğimi). phi iç doğrulamayla seçilir:
                Y yılı için phi, Y-1'i (Y-1'den önceki veriyle) en iyi tahmin eden değerdir.
  lgbm_dogrusal: linear_tree=True ve sayısal 'yil' özelliği; ağaç yapraklarında doğrusal model, trendi dışa uzatabilir
  ortalama    : trend + lgbm_dogrusal ortalaması (önceden sabitlenmiş birleşim)
"""

import warnings

import lightgbm as lgb
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from yillik_tahmin import CIKTI, GECE, OZ, TEST_YILLARI, secim_maliyeti, veri

warnings.filterwarnings("ignore")
ANAHTAR = ["ay", "saat", "hsonu"]
PHI_IZGARA = [0.0, 0.25, 0.5, 0.75, 1.0, 1.5]


def profil(df: pd.DataFrame, yil: int) -> pd.Series:
    return df[df["yil"] == yil].groupby(ANAHTAR)["goreli"].mean()


def esle(seri: pd.Series, test: pd.DataFrame) -> pd.Series:
    return pd.Series(seri.reindex(pd.MultiIndex.from_frame(test[ANAHTAR])).values, index=test.index)


def trend_profili(df: pd.DataFrame, y: int, phi: float) -> pd.Series:
    """y yılı için: y-1 profili + phi * eğim (y-3..y-1 doğrusal eğim; az yıl varsa olanlarla)."""
    yillar = [k for k in range(y - 3, y) if (df["yil"] == k).any()]
    mat = pd.concat({k: profil(df, k) for k in yillar}, axis=1)
    son = mat[y - 1]
    if len(yillar) < 2:
        return son
    x = np.array(yillar, float)
    x = x - x.mean()
    egim = (mat.values * x).sum(axis=1) / (x ** 2).sum()
    return son + phi * pd.Series(egim, index=mat.index)


def phi_sec(df: pd.DataFrame, y: int) -> float:
    """Y-1 yılını, Y-1'den önceki veriyle en iyi tahmin eden phi (en az 2 geçmiş yıl gerekir)."""
    hedef = y - 1
    gecmis = df[df["yil"] < hedef]
    if gecmis["yil"].nunique() < 2:
        return 0.5  # önceden sabitlenmiş varsayılan
    test = df[(df["yil"] == hedef) & df["sezon"]]
    gece = test[test["saat"].isin(GECE)]["price"].sum()
    skor = {}
    for phi in PHI_IZGARA:
        m, _ = secim_maliyeti(test, esle(trend_profili(gecmis, hedef, phi), test))
        skor[phi] = 1 - m / gece
    return max(skor, key=skor.get)


def lgbm(egitim, test, dogrusal: bool) -> pd.Series:
    oz = OZ + (["yil"] if dogrusal else [])
    w = 2.0 ** (egitim["yil"] - egitim["yil"].max())
    params = dict(n_estimators=400, learning_rate=0.05, num_leaves=31, min_child_samples=50, verbose=-1)
    if dogrusal:
        params.update(linear_tree=True, linear_lambda=1.0)
    m = lgb.LGBMRegressor(**params)
    m.fit(egitim[oz], egitim["goreli"], sample_weight=w, categorical_feature=["hgun"])
    return pd.Series(m.predict(test[oz]), index=test.index)


def main() -> None:
    df = veri()
    satir, profiller = [], {}
    for y in TEST_YILLARI:
        egitim = df[df["yil"] < y]
        test = df[(df["yil"] == y) & df["sezon"]].copy()
        gece = test[test["saat"].isin(GECE)]["price"].sum()
        phi = phi_sec(df, y)

        skorlar = {
            "naif": esle(profil(egitim, y - 1), test),
            "lgbm": lgbm(egitim, test, False),
            "trend": esle(trend_profili(egitim, y, phi), test),
            "lgbm_dogrusal": lgbm(egitim, test, True),
        }
        skorlar["ortalama"] = (skorlar["trend"] + skorlar["lgbm_dogrusal"]) / 2
        skorlar["kahin"] = test["price"]

        r = {"test_yili": y, "phi": phi}
        for ad, s in skorlar.items():
            m, o = secim_maliyeti(test, s)
            r[f"tasarruf_{ad}"] = 100 * (1 - m / gece)
            if ad != "kahin":
                r[f"MAE_{ad}"] = (s - test["goreli"]).abs().mean()
        satir.append(r)
        profiller[y] = {ad: s.groupby(test["saat"]).mean() for ad, s in skorlar.items() if ad != "kahin"}
        profiller[y]["gercek"] = test.groupby("saat")["goreli"].mean()

    s = pd.DataFrame(satir).set_index("test_yili")
    s.round(3).to_csv(CIKTI / "yillik_tahmin_v2_sonuc.csv")
    tas = s[[c for c in s if c.startswith("tasarruf_")]]
    tas.columns = [c.replace("tasarruf_", "") for c in tas.columns]
    yakalama = tas.drop(columns="kahin").div(tas["kahin"], axis=0) * 100
    mae = s[[c for c in s if c.startswith("MAE_")]]
    pd.set_option("display.width", 200)
    print("Seçilen phi:", s["phi"].to_dict())
    print("\nTasarruf % (gece 22-08'e göre):\n", tas.round(1).to_string())
    print("\nKahin tasarrufunun yakalanan yüzdesi:\n", yakalama.round(0).to_string())
    print("\nOrtalama (5 yıl):\n", yakalama.mean().round(1).to_string())
    print("\nMAE (göreli fiyat):\n", mae.round(3).to_string())

    fig, axs = plt.subplots(1, len(profiller), figsize=(18, 3.6), sharey=True)
    for ax, (y, p) in zip(axs, profiller.items()):
        p["gercek"].plot(ax=ax, color="#222", lw=2, label="Gerçek")
        p["lgbm"].plot(ax=ax, color="#999", ls=":", label="v1 (LightGBM)")
        p["ortalama"].plot(ax=ax, color="#b5543c", ls="--", label="v2 (trend + doğrusal LGBM)")
        ax.axhline(1, color="#ddd", lw=0.8); ax.set_title(f"{y}"); ax.set_xlabel("Saat")
    axs[0].set_ylabel("Göreli fiyat"); axs[0].legend(fontsize=8)
    fig.tight_layout(); fig.savefig(CIKTI / "yillik_tahmin_v2_profiller.png", dpi=130)


if __name__ == "__main__":
    main()
