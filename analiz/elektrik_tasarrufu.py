"""Yalnız elektrik: pompayı ertesi günün en ucuz saatlerine kaydırmanın tasarrufu, 2019-2025 sulama sezonları.

Ertesi gün PTF'si bir gün önce (~14:00) ilan edildiği için "her gün en ucuz 10 saat" kuralı gerçekte uygulanabilir.
Su miktarı her senaryoda aynı (günde 10 saat pompa); yalnız saatler değişir.
"""

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd

from on_analiz import CIKTI, POMPA_KW, PTF_DIR, SAAT_GUN, SON_SEZON

GECE = [22, 23, 0, 1, 2, 3, 4, 5, 6, 7]
MWH_SAAT = POMPA_KW / 1000


def ptf() -> pd.Series:
    df = pd.concat([pd.read_parquet(p) for p in sorted(PTF_DIR.glob("*.parquet"))])
    s = df.set_index(pd.to_datetime(df["date"].str[:19]))["price"].sort_index()
    s = s[~s.index.duplicated()]
    s = s[s.index.year <= SON_SEZON]
    ay_gun = s.index.month * 100 + s.index.day
    return s[(ay_gun >= 415) & (ay_gun <= 930)]


def maliyetler(p: pd.Series) -> pd.DataFrame:
    gun = p.index.normalize()
    saat = p.index.hour
    return pd.DataFrame({
        "Gece 22-08": p[pd.Index(saat).isin(GECE)].groupby(gun[pd.Index(saat).isin(GECE)]).sum(),
        "Gündüz 08-18": p[(saat >= 8) & (saat < 18)].groupby(gun[(saat >= 8) & (saat < 18)]).sum(),
        "Akıllı (en ucuz 10 saat)": p.groupby(gun).apply(lambda x: x.nsmallest(SAAT_GUN).sum()),
    }) * MWH_SAAT  # TL/gün


def main() -> None:
    gunluk = maliyetler(ptf())
    yil = gunluk.groupby(gunluk.index.year).sum()
    yil["tasarruf_TL"] = yil["Gece 22-08"] - yil["Akıllı (en ucuz 10 saat)"]
    yil["tasarruf_%"] = 100 * yil["tasarruf_TL"] / yil["Gece 22-08"]
    yil["gunduz_tasarruf_%"] = 100 * (1 - yil["Gündüz 08-18"] / yil["Gece 22-08"])
    yil.round(1).to_csv(CIKTI / "elektrik_tasarrufu_yillik.csv")

    g25 = gunluk[gunluk.index.year == 2025]
    ay = g25.groupby(g25.index.month).sum()
    ay["tasarruf_TL"] = ay["Gece 22-08"] - ay["Akıllı (en ucuz 10 saat)"]
    ay["tasarruf_%"] = 100 * ay["tasarruf_TL"] / ay["Gece 22-08"]
    ay.round(1).to_csv(CIKTI / "elektrik_tasarrufu_aylik_2025.csv")

    kazanc_gun = 100 * (1 - g25["Akıllı (en ucuz 10 saat)"] / g25["Gece 22-08"])

    pd.set_option("display.width", 200)
    print(f"Pompa {POMPA_KW:.0f} kW x {SAAT_GUN} saat/gün, sezon 15.04-30.09\n")
    print("Yıllık (TL, nominal):\n", yil.round(0).to_string())
    print("\n2025 aylık:\n", ay.round(0).to_string())
    print(f"\n2025 günlük tasarruf %: medyan {kazanc_gun.median():.1f}, en düşük {kazanc_gun.min():.1f}, "
          f"en yüksek {kazanc_gun.max():.1f}; tasarrufun %10'u aşmadığı gün sayısı {(kazanc_gun < 10).sum()}/{len(kazanc_gun)}")

    fig, ax = plt.subplots(figsize=(7, 4))
    yil["tasarruf_%"].plot.bar(ax=ax, color="#3d7a5a")
    for i, v in enumerate(yil["tasarruf_%"]):
        ax.text(i, v + 0.5, f"%{v:.0f}", ha="center")
    ax.set_title("Pompayı en ucuz saatlere kaydırmanın tasarrufu\n(gece 22-08 pompalamaya göre, sulama sezonu)")
    ax.set_xlabel(""); ax.set_ylabel("%"); ax.tick_params(axis="x", rotation=0)
    fig.tight_layout(); fig.savefig(CIKTI / "elektrik_tasarrufu_yillik.png", dpi=130)


if __name__ == "__main__":
    main()
