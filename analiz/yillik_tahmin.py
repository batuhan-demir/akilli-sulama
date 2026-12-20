"""Genişleyen pencereyle yıllık geriye dönük test: geçmiş yıllarla bir sonraki yılın saatlik PTF profilini tahmin et.

Hedef: göreli fiyat = saatlik PTF / o günün ortalama PTF'si (enflasyondan bağımsız; saat seçimi için yeterli).
Eğitim: 2019..Y-1  ->  Test: Y   (Y = 2021..2025). Test yılından hiçbir bilgi eğitime girmez.
Değerlendirme (sulama sezonu 15 Nisan - 30 Eylül): tahmine göre her gün en ucuz 10 saat seçilir, gerçek PTF ile ödenir.

Karşılaştırılanlar:
  Gece 22-08         : alışkanlık (taban çizgisi, tahmin yok)
  Geçen yıl profili  : son eğitim yılının (ay, saat, hafta sonu) ortalama göreli profili (naif tahmin)
  LightGBM           : saat, ay, haftanın günü, tatil; yakın yıllara daha çok ağırlık
  Kusursuz (kahin)   : gerçek fiyatlarla seçim. Ertesi gün PTF'si bir gün önce ilan edildiği için
                       gerçek uygulamada ulaşılabilir; yıllık tahmin ise uzun vadeli plan içindir.
"""

from pathlib import Path

import holidays
import lightgbm as lgb
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

BURASI = Path(__file__).resolve().parent
KOK = BURASI.parent
PTF_DIR = KOK / "data" / "epias" / "mcp"
CIKTI = KOK / "cikti"
CIKTI.mkdir(exist_ok=True)
SAAT_GUN = 10
GECE = [22, 23, 0, 1, 2, 3, 4, 5, 6, 7]
SON_SEZON = 2026
TEST_YILLARI = range(2021, SON_SEZON + 1)


def veri() -> pd.DataFrame:
    df = pd.concat([pd.read_parquet(p) for p in sorted(PTF_DIR.glob("*.parquet"))])
    df["zaman"] = pd.to_datetime(df["date"].str[:19])
    df = df.drop_duplicates("zaman").set_index("zaman").sort_index()[["price"]]
    df = df[df.index.year <= SON_SEZON]
    df["gun"] = df.index.normalize()
    gunluk = df.groupby("gun")["price"].transform("mean")
    df = df[gunluk > 0]
    df["goreli"] = df["price"] / gunluk[gunluk > 0]
    tr = holidays.Turkey(years=range(2019, SON_SEZON + 1))
    df["yil"] = df.index.year
    df["ay"] = df.index.month
    df["saat"] = df.index.hour
    df["hgun"] = df.index.dayofweek
    df["hsonu"] = (df["hgun"] >= 5).astype(int)
    df["tatil"] = [int(d.date() in tr) for d in df.index]
    df["sezon"] = ((df.index >= df.index.year.map(lambda y: pd.Timestamp(f"{y}-04-15")))
                   & (df.index < df.index.year.map(lambda y: pd.Timestamp(f"{y}-10-01"))))
    return df


OZ = ["saat", "ay", "hgun", "tatil"]


def secim_maliyeti(test: pd.DataFrame, skor: pd.Series) -> tuple[float, float]:
    """Her gün skoru en düşük 10 saati seç; (gerçek maliyet toplamı, kahin saatleriyle örtüşme oranı)."""
    t = test.assign(skor=skor.values)
    secili = t.groupby("gun", group_keys=False).apply(lambda g: g.nsmallest(SAAT_GUN, "skor"))
    kahin = t.groupby("gun", group_keys=False).apply(lambda g: g.nsmallest(SAAT_GUN, "price"))
    ortusme = len(secili.index.intersection(kahin.index)) / len(kahin)
    return secili["price"].sum(), ortusme


def main() -> None:
    df = veri()
    satirlar, profiller = [], {}
    for y in TEST_YILLARI:
        egitim = df[df["yil"] < y]
        test = df[(df["yil"] == y) & df["sezon"]].copy()

        gece = test[test["saat"].isin(GECE)]["price"].sum()

        son = egitim[egitim["yil"] == y - 1]
        prof = son.groupby(["ay", "saat", "hsonu"])["goreli"].mean()
        naif_skor = pd.Series(prof.reindex(pd.MultiIndex.from_frame(test[["ay", "saat", "hsonu"]])).values, index=test.index)

        w = 2.0 ** (egitim["yil"] - (y - 1))  # son yıl 1, bir önceki 0.5, ...
        model = lgb.LGBMRegressor(n_estimators=400, learning_rate=0.05, num_leaves=31, min_child_samples=50, verbose=-1)
        model.fit(egitim[OZ], egitim["goreli"], sample_weight=w, categorical_feature=["hgun"])
        lgb_skor = pd.Series(model.predict(test[OZ]), index=test.index)

        naif_m, naif_o = secim_maliyeti(test, naif_skor)
        lgb_m, lgb_o = secim_maliyeti(test, lgb_skor)
        kahin_m, _ = secim_maliyeti(test, test["price"])

        satirlar.append({
            "test_yili": y, "egitim": f"2019-{y - 1}",
            "MAE_naif": (naif_skor - test["goreli"]).abs().mean(),
            "MAE_lgbm": (lgb_skor - test["goreli"]).abs().mean(),
            "tasarruf_%_naif": 100 * (1 - naif_m / gece),
            "tasarruf_%_lgbm": 100 * (1 - lgb_m / gece),
            "tasarruf_%_kahin": 100 * (1 - kahin_m / gece),
            "kahin_saat_ortusme_%_lgbm": 100 * lgb_o,
            "kahin_saat_ortusme_%_naif": 100 * naif_o,
        })
        profiller[y] = (test.groupby("saat")["goreli"].mean(), lgb_skor.groupby(test["saat"]).mean())

    sonuc = pd.DataFrame(satirlar).set_index("test_yili")
    sonuc.round(3).to_csv(CIKTI / "yillik_tahmin_sonuc.csv")
    pd.set_option("display.width", 200)
    print("Sulama sezonu (15.04-30.09), günde 10 saat pompa. Tasarruf = 'gece 22-08' alışkanlığına göre.\n")
    print(sonuc.round(3).to_string())

    fig, axs = plt.subplots(1, len(profiller), figsize=(18, 3.5), sharey=True)
    for ax, (y, (gercek, tahmin)) in zip(axs, profiller.items()):
        gercek.plot(ax=ax, label="Gerçek", color="#333")
        tahmin.plot(ax=ax, label="Tahmin (LightGBM)", color="#b5543c", ls="--")
        ax.axhline(1, color="#bbb", lw=0.8); ax.set_title(f"{y} (eğitim 2019-{y - 1})"); ax.set_xlabel("Saat")
    axs[0].set_ylabel("Göreli fiyat (gün ort. = 1)"); axs[0].legend()
    fig.tight_layout(); fig.savefig(CIKTI / "yillik_tahmin_profiller.png", dpi=130)


if __name__ == "__main__":
    main()
