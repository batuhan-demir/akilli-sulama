"""Obruk önleyici akıllı sulama: ön analiz (2025 sulama sezonu, Konya).

A) Elektrik: Pompayı her gün en ucuz saatlerde çalıştırmak, alışkanlık saatlerine göre ne kazandırır? (EPİAŞ PTF)
   PTF bir gün önceden (~14:00) ilan edildiği için "ertesi günün en ucuz saatlerini seç" kuralı gerçekte uygulanabilir.
B) Su: Bitkinin gerçek su ihtiyacı (FAO-56: ETc = Kc x ET0) ve yeraltından çekilen her m³'ün enerji maliyeti.

Tüm VARSAYIM'lar aşağıda parametre olarak duruyor; sonuçlar bunlara göre değişir.
"""

from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import requests

BURASI = Path(__file__).resolve().parent
KOK = BURASI.parent
PTF_DIR = KOK / "data" / "epias" / "mcp"
CIKTI = KOK / "cikti"
CIKTI.mkdir(exist_ok=True)

# --- VARSAYIMLAR
SEZON = ("2025-04-15", "2025-09-30")
POMPA_KW = 75.0          # tipik derin kuyu dalgıç pompası (VARSAYIM)
SAAT_GUN = 10            # günde çalışma saati (VARSAYIM)
KONYA = (37.87, 32.48)   # Konya Ovası merkez
# Şeker pancarı, FAO-56 tipik Kc değerleri ve evre uzunlukları (VARSAYIM; yerel verilerle doğrulanmalı)
KC = (0.35, 1.20, 0.70)
EVRE_GUN = (25, 35, 50, 50)
EKIM = "2025-04-15"
ETKILI_YAGIS = 0.8       # yağışın bitkiye yarayan oranı (kaba VARSAYIM)
POMPA_VERIM = 0.5        # tel-su verimi (VARSAYIM)
SON_SEZON = 2026         # verisi 30 Eylül'e kadar tam olan son sulama sezonu


def ptf() -> pd.Series:
    df = pd.concat([pd.read_parquet(p) for p in sorted(PTF_DIR.glob("2025-*.parquet"))])
    s = df.set_index(pd.to_datetime(df["date"].str[:19]))["price"].sort_index()
    s = s[~s.index.duplicated()]
    return s.loc[SEZON[0]:SEZON[1]]


def elektrik(p: pd.Series) -> pd.DataFrame:
    gun = p.groupby(p.index.date)
    mwh = POMPA_KW * SAAT_GUN / 1000  # günlük MWh
    saat = p.index.hour

    def sabit(saatler):
        q = p[np.isin(saat, saatler)]
        return q.groupby(q.index.date).mean() * mwh

    senaryo = {
        "Gece 22-08 (alışkanlık)": sabit([22, 23, 0, 1, 2, 3, 4, 5, 6, 7]),
        "Gündüz 08-18": sabit(range(8, 18)),
        "Akşam 14-24": sabit(range(14, 24)),
        "Akıllı: her gün en ucuz 10 saat": gun.apply(lambda x: x.nsmallest(SAAT_GUN).mean()) * mwh,
    }
    tablo = pd.DataFrame({k: [v.sum(), v.mean()] for k, v in senaryo.items()},
                         index=["sezon_TL", "gunluk_TL"]).T
    taban = tablo.loc["Gece 22-08 (alışkanlık)", "sezon_TL"]
    tablo["gece_gore_tasarruf_%"] = 100 * (1 - tablo["sezon_TL"] / taban)
    return tablo


def hava() -> pd.DataFrame:
    r = requests.get("https://archive-api.open-meteo.com/v1/archive", timeout=60, params={
        "latitude": KONYA[0], "longitude": KONYA[1], "start_date": SEZON[0], "end_date": SEZON[1],
        "daily": "et0_fao_evapotranspiration,precipitation_sum", "timezone": "Europe/Istanbul"})
    r.raise_for_status()
    d = pd.DataFrame(r.json()["daily"]).set_index("time")
    d.index = pd.to_datetime(d.index)
    return d.rename(columns={"et0_fao_evapotranspiration": "et0_mm", "precipitation_sum": "yagis_mm"})


def kc_serisi(idx: pd.DatetimeIndex) -> pd.Series:
    gun = (idx - pd.Timestamp(EKIM)).days
    a, b, c, d = np.cumsum(EVRE_GUN)
    kc = np.select(
        [gun < 0, gun < a, gun < b, gun < c, gun < d],
        [0, KC[0], KC[0] + (KC[1] - KC[0]) * (gun - a) / (b - a), KC[1], KC[1] + (KC[2] - KC[1]) * (gun - c) / (d - c)],
        default=0)
    return pd.Series(kc, idx)


def main() -> None:
    p = ptf()
    print(f"PTF: {p.index.min()} -> {p.index.max()}, {len(p)} saat")
    profil = p.groupby(p.index.hour).mean()
    print("\nSezon ortalama PTF, saate göre (TL/MWh):\n", profil.round(0).to_string())

    el = elektrik(p)
    el.round(1).to_csv(CIKTI / "elektrik_senaryolari.csv")
    print(f"\nPompa {POMPA_KW} kW x {SAAT_GUN} saat/gün, PTF ile enerji maliyeti:\n", el.round(1))

    h = hava()
    h["kc"] = kc_serisi(h.index)
    h["etc_mm"] = h["kc"] * h["et0_mm"]
    h["net_ihtiyac_mm"] = (h["etc_mm"] - ETKILI_YAGIS * h["yagis_mm"]).clip(lower=0)
    h.to_csv(CIKTI / "konya_su_ihtiyaci.csv")
    net_mm = h["net_ihtiyac_mm"].sum()
    m3_ha = net_mm * 10
    print(f"\nKonya 2025: ET0 toplam {h['et0_mm'].sum():.0f} mm, yağış {h['yagis_mm'].sum():.0f} mm")
    print(f"Şeker pancarı net sulama ihtiyacı: {net_mm:.0f} mm = {m3_ha:,.0f} m³/ha (sulama verimi kayıpları hariç)")

    ort_ptf = p.mean()
    satir = []
    for derinlik in (50, 100, 150, 200):
        kwh_m3 = 9.81 * derinlik / 3600 / POMPA_VERIM
        satir.append({"kuyu_derinligi_m": derinlik, "kWh_per_m3": kwh_m3,
                      "ihtiyac_kadar_kWh_ha": kwh_m3 * m3_ha,
                      "ihtiyac_kadar_TL_ha_PTF": kwh_m3 * m3_ha * ort_ptf / 1000,
                      "her_%10_fazla_sulama_m3_ha": 0.1 * m3_ha,
                      "her_%10_fazla_sulama_TL_ha": 0.1 * kwh_m3 * m3_ha * ort_ptf / 1000})
    su = pd.DataFrame(satir)
    su.round(2).to_csv(CIKTI / "derinlik_enerji.csv", index=False)
    print("\nKuyu derinliğine göre pompalama enerjisi (ortalama PTF ile):\n", su.round(2).to_string(index=False))

    fig, axs = plt.subplots(1, 2, figsize=(12, 4))
    profil.plot(ax=axs[0], marker="o"); axs[0].set_title("Sulama sezonu 2025: saate göre ortalama PTF")
    axs[0].set_xlabel("Saat"); axs[0].set_ylabel("TL/MWh")
    m = h.resample("W")[["etc_mm", "yagis_mm"]].sum()
    m.plot.bar(ax=axs[1], color=["#b5543c", "#4a7fb0"], width=0.8)
    axs[1].set_title("Konya: haftalık bitki su ihtiyacı (ETc) ve yağış"); axs[1].set_ylabel("mm")
    axs[1].set_xticklabels([d.strftime("%d.%m") for d in m.index], rotation=90, fontsize=7)
    fig.tight_layout(); fig.savefig(CIKTI / "on_analiz.png", dpi=130)


if __name__ == "__main__":
    main()
