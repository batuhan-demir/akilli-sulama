"""Su tasarrufu: takvimle sulama ve toprak nemine göre akıllı sulama (FAO-56 günlük toprak su dengesi), Konya, şeker pancarı.

Takvim (alışkanlık): her 7 günde bir, o haftanın ÖNCEKİ yıllardaki ortalama net ihtiyacı kadar su (bu yılın havasına bakmaz).
Takvim + %20      : aynı, "garanti olsun" diye %20 fazla (yaygın davranış VARSAYIMI).
Akıllı            : kök bölgesindeki su eksiği kolay alınabilir suya (RAW) yaklaşınca eksik kadar su verilir.

Ölçülenler (hektar başına): kuyudan çekilen su, derine sızıp kaybolan su, bitkinin stres gördüğü gün, pompa enerjisi ve TL.
Değerlendirme yılları: 2020-2025 (takvim için en az bir önceki yıl gerekir).
"""

from pathlib import Path

import numpy as np
import pandas as pd
import requests

from on_analiz import CIKTI, EKIM, EVRE_GUN, KC, KONYA, POMPA_VERIM, PTF_DIR, SON_SEZON

BURASI = Path(__file__).resolve().parent
HAVA_CACHE = CIKTI / "konya_hava.csv"

# --- VARSAYIMLAR (Konya killi-tınlı toprak, şeker pancarı; yerel verilerle doğrulanmalı)
THETA_FC, THETA_WP = 0.32, 0.17   # tarla kapasitesi / solma noktası (m³/m³)
ZR = (0.3, 1.0)                   # kök derinliği: başlangıç -> tam gelişme (m)
P_FAO = 0.55                      # şeker pancarı kolay alınabilir su oranı (FAO-56)
TETIK = 0.9                       # akıllı: eksik RAW'ın %90'ına gelince sula
SULAMA_VERIM = 0.75               # yağmurlama; kuyudan çekilenin %75'i toprağa girer
KUYU_DERINLIK = 100               # m
YILLAR = range(2019, SON_SEZON + 1)
DEGER_YILLARI = range(2020, SON_SEZON + 1)


def hava() -> pd.DataFrame:
    if HAVA_CACHE.exists():
        return pd.read_csv(HAVA_CACHE, index_col=0, parse_dates=True)
    parca = []
    for y in YILLAR:
        r = requests.get("https://archive-api.open-meteo.com/v1/archive", timeout=60, params={
            "latitude": KONYA[0], "longitude": KONYA[1], "start_date": f"{y}-04-15", "end_date": f"{y}-09-30",
            "daily": "et0_fao_evapotranspiration,precipitation_sum", "timezone": "Europe/Istanbul"})
        r.raise_for_status()
        d = pd.DataFrame(r.json()["daily"]).set_index("time")
        parca.append(d)
    h = pd.concat(parca)
    h.index = pd.to_datetime(h.index)
    h.columns = ["et0", "yagis"]
    h.to_csv(HAVA_CACHE)
    return h


def sezon(h: pd.DataFrame, y: int) -> pd.DataFrame:
    s = h[h.index.year == y].copy()
    gun = (s.index - pd.Timestamp(f"{y}{EKIM[4:]}")).days.values
    a, b, c, d = np.cumsum(EVRE_GUN)
    s["kc"] = np.select(
        [gun < 0, gun < a, gun < b, gun < c, gun < d],
        [0, KC[0], KC[0] + (KC[1] - KC[0]) * (gun - a) / (b - a), KC[1], KC[1] + (KC[2] - KC[1]) * (gun - c) / (d - c)],
        default=0)
    s["zr"] = np.clip(ZR[0] + (ZR[1] - ZR[0]) * (gun - a) / (b - a), ZR[0], ZR[1])
    s["etc"] = s["kc"] * s["et0"]
    s["hafta"] = gun // 7
    return s


def simule(s: pd.DataFrame, plan: pd.Series | None, gunluk: list | None = None) -> dict:
    """plan: gün -> net sulama (mm). None ise akıllı tetikleme. gunluk verilirse her günün durumu eklenir."""
    dr = 0.0
    net_top = dp_top = stres = eta_top = 0.0
    for t, r in s.iterrows():
        taw = 1000 * (THETA_FC - THETA_WP) * r["zr"]
        raw = P_FAO * taw
        if plan is None:
            net = dr if dr >= TETIK * raw else 0.0
        else:
            net = plan.get(t, 0.0)
        ks = 1.0 if dr <= raw else max(0.0, (taw - dr) / ((1 - P_FAO) * taw))
        eta = ks * r["etc"]
        dr = dr - r["yagis"] - net + eta
        if dr < 0:
            dp_top += -dr
            dr = 0.0
        dr = min(dr, taw)
        stres += ks < 1.0
        if gunluk is not None:
            gunluk.append({"gun": t, "net_mm": net, "eksik_mm": dr, "esik_mm": TETIK * raw, "kapasite_mm": taw,
                           "yagis_mm": r["yagis"], "tuketim_mm": eta})
        net_top += net
        eta_top += eta
    return {"net_mm": net_top, "cekilen_m3_ha": 10 * net_top / SULAMA_VERIM, "derine_kayip_mm": dp_top,
            "stres_gun": int(stres), "bitki_tuketimi_mm": eta_top}


def takvim_plani(h: pd.DataFrame, y: int, pay: float, s: pd.DataFrame) -> pd.Series:
    """Önceki yılların hafta bazında ortalama net ihtiyacı (ETc - yağış, >=0), haftanın ilk günü verilir."""
    onceki = pd.concat([sezon(h, k) for k in range(2019, y)])
    ihtiyac = (onceki.groupby([onceki.index.year, "hafta"]).apply(lambda g: max(g["etc"].sum() - g["yagis"].sum(), 0))
               .groupby(level=1).mean())
    ilk_gunler = s[s["kc"] > 0].groupby("hafta").head(1)
    return pd.Series({t: (1 + pay) * ihtiyac.get(w, 0.0) for t, w in zip(ilk_gunler.index, ilk_gunler["hafta"])})


def sezon_ptf(y: int) -> float:
    df = pd.concat([pd.read_parquet(p) for p in sorted(PTF_DIR.glob(f"{y}-*.parquet"))])
    t = pd.to_datetime(df["date"].str[:19])
    return df.loc[(t >= f"{y}-04-15") & (t < f"{y}-10-01"), "price"].mean()


def main() -> None:
    h = hava()
    kwh_m3 = 9.81 * KUYU_DERINLIK / 3600 / POMPA_VERIM
    satir = []
    for y in DEGER_YILLARI:
        s = sezon(h, y)
        ptf = sezon_ptf(y)
        senaryo = {
            "Takvim": simule(s, takvim_plani(h, y, 0.0, s)),
            "Takvim +%20": simule(s, takvim_plani(h, y, 0.2, s)),
            "Akıllı": simule(s, None),
        }
        for ad, r in senaryo.items():
            satir.append({"yil": y, "senaryo": ad, **r, "yagis_mm": s["yagis"].sum(), "et0_mm": s["et0"].sum(),
                          "enerji_kWh_ha": r["cekilen_m3_ha"] * kwh_m3,
                          "enerji_TL_ha": r["cekilen_m3_ha"] * kwh_m3 * ptf / 1000})
    df = pd.DataFrame(satir)
    df.round(1).to_csv(CIKTI / "su_tasarrufu_detay.csv", index=False)

    piv = df.pivot(index="yil", columns="senaryo", values="cekilen_m3_ha")
    ozet = pd.DataFrame({
        "yagis_mm": df.groupby("yil")["yagis_mm"].first(),
        "cekilen_takvim": piv["Takvim"], "cekilen_takvim20": piv["Takvim +%20"], "cekilen_akilli": piv["Akıllı"],
    })
    ozet["tasarruf_m3_ha_vs_takvim"] = ozet["cekilen_takvim"] - ozet["cekilen_akilli"]
    ozet["tasarruf_%_vs_takvim"] = 100 * ozet["tasarruf_m3_ha_vs_takvim"] / ozet["cekilen_takvim"]
    ozet["tasarruf_%_vs_takvim20"] = 100 * (1 - ozet["cekilen_akilli"] / ozet["cekilen_takvim20"])
    st = df.pivot(index="yil", columns="senaryo", values="stres_gun").add_prefix("stres_gun_")
    dp = df.pivot(index="yil", columns="senaryo", values="derine_kayip_mm").add_prefix("kayip_mm_")
    ozet = ozet.join(st).join(dp)
    ozet.round(1).to_csv(CIKTI / "su_tasarrufu_ozet.csv")

    pd.set_option("display.width", 220)
    print(f"Pompa enerjisi: {kwh_m3:.3f} kWh/m³ ({KUYU_DERINLIK} m kuyu)\n")
    print(ozet.round(1).to_string())
    ort = df.groupby("senaryo")[["cekilen_m3_ha", "derine_kayip_mm", "stres_gun", "enerji_kWh_ha", "enerji_TL_ha"]].mean()
    print("\n2020-2025 ortalaması (hektar başına):\n", ort.round(0).to_string())


if __name__ == "__main__":
    main()
