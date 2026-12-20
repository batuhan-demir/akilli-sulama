"""Akıllı Sulama Pompası: demo web paneli (Streamlit).

Çalıştırma (depo kökünden):
    streamlit run app/app.py
Veri: EPİAŞ PTF ve gerçek zamanlı üretim (data/epias), analiz çıktıları (cikti/).
"""

import sys
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
import plotly.graph_objects as go
import streamlit as st

sys.path.insert(0, str(Path(__file__).resolve().parent))

import farmer_message
import results
import tariff

KOK = Path(__file__).resolve().parents[1]
EPIAS = KOK / "data" / "epias"
GECE = [22, 23, 0, 1, 2, 3, 4, 5, 6, 7]
ALISKANLIK = {"Gece 22:00–08:00": GECE, "Gündüz 08:00–18:00": list(range(8, 18)), "Akşam 14:00–24:00": list(range(14, 24))}
UC_ZAMAN = {**{h: "Gece" for h in [22, 23, 0, 1, 2, 3, 4, 5]}, **{h: "Gündüz" for h in range(6, 17)},
            **{h: "Puant" for h in range(17, 22)}}
SEZON_BAS, SEZON_SON = 415, 930  # sulama sezonu: 15 Nisan - 30 Eylül (ay * 100 + gün)
ORNEK_GUN = date(2026, 7, 7)     # 2026 sezon toplamına yakın, sıradan bir yaz günü
GES_PERFORMANS = 0.75  # VARSAYIM: panel kWp başına tepe saat çıkışı oranı
YESIL, GRI, KIRMIZI = "#2f7d55", "#c9d1d3", "#b5543c"
MODLAR = ["① PTF'ye endeksli sözleşme", "② EPDK üç zamanlı tarife", "③ Kendi GES'im + havuz", "④ Kooperatif (çok pompa)"]
MAVI, TURUNCU = "#3b78a8", "#d98a2b"
GRAFIK_AYARI = {"displayModeBar": False}

st.set_page_config(page_title="Akıllı Sulama Pompası", page_icon="💧", layout="wide")
st.markdown("""
<style>
.block-container {padding-top: 1.6rem; max-width: 1250px;}
div[data-testid="stMetric"] {background: #f5f8f6; border: 1px solid #e1e8e3; border-radius: 10px; padding: 10px 14px;}
.plan-kutu {background: #eaf4ee; border-left: 5px solid #2f7d55; border-radius: 8px; padding: 14px 18px; font-size: 1.15rem;}
.uyari {color: #6b6b6b; font-size: 0.85rem;}
</style>""", unsafe_allow_html=True)


# ---------------------------------------------------------------- veri
@st.cache_data
def ptf() -> pd.Series:
    df = pd.concat([pd.read_parquet(p) for p in sorted((EPIAS / "mcp").glob("*.parquet"))])
    s = df.set_index(pd.to_datetime(df["date"].str[:19]))["price"].sort_index()
    return s[~s.index.duplicated()]


@st.cache_data
def gunes_profili() -> pd.DataFrame:
    """Ay x saat, tepe = 1 olacak şekilde normalize edilmiş lisanslı GES üretim profili (son tam yıl)."""
    yil = max(int(p.stem[:4]) for p in (EPIAS / "rt-gen").glob("*.parquet")) - 1
    df = pd.concat([pd.read_parquet(p) for p in sorted((EPIAS / "rt-gen").glob(f"{yil}-*.parquet"))])
    t = pd.to_datetime(df["date"].str[:19])
    prof = df.assign(ay=t.dt.month, saat=t.dt.hour).groupby(["ay", "saat"])["sun"].mean().unstack()
    return prof.div(prof.max(axis=1), axis=0).fillna(0)


def sezon_ici(d: date) -> bool:
    return SEZON_BAS <= d.month * 100 + d.day <= SEZON_SON


def son_tam_sezon(s: pd.Series) -> int:
    """Verisi 30 Eylül'e kadar tam olan son sulama sezonunun yılı."""
    son = s.index.max()
    return son.year if son.month * 100 + son.day >= SEZON_SON else son.year - 1


def sezon_gun_sayisi(s: pd.Series, yil: int) -> int:
    md = s.index.month * 100 + s.index.day
    return s[(s.index.year == yil) & (md >= SEZON_BAS) & (md <= SEZON_SON)].index.normalize().nunique()


def gun_fiyati(s: pd.Series, d: date) -> pd.Series:
    g = s[s.index.normalize() == pd.Timestamp(d)]
    g.index = g.index.hour
    return g


def araliklar(saatler) -> str:
    saatler = sorted(saatler)
    if not saatler:
        return "-"
    parca, bas, onceki = [], saatler[0], saatler[0]
    for h in saatler[1:] + [None]:
        if h is None or h != onceki + 1:
            parca.append(f"{bas:02d}:00–{(onceki + 1) % 24:02d}:00")
            if h is not None:
                bas = h
        if h is not None:
            onceki = h
    return " · ".join(parca)


def taban_saatleri(aliskanlik: list, saat: int) -> list:
    """Alışkanlık: pencerenin başından itibaren ardışık 'saat' kadar saat (10'dan uzunsa pencere devam eder)."""
    bas = aliskanlik[0]
    return [(bas + k) % 24 for k in range(saat)]


def tl(x: float) -> str:
    return f"{x:,.0f} TL".replace(",", ".")


def fiyat_grafigi(fiyat: pd.Series, secili, baslik: str, ek: pd.Series | None = None, ek_ad: str = "") -> go.Figure:
    renk = [YESIL if h in secili else GRI for h in fiyat.index]
    fig = go.Figure(go.Bar(x=[f"{h:02d}" for h in fiyat.index], y=fiyat.values, marker_color=renk,
                           hovertemplate="%{x}:00 → %{y:,.0f} TL/MWh<extra></extra>", name="PTF"))
    if ek is not None:
        fig.add_trace(go.Scatter(x=[f"{h:02d}" for h in ek.index], y=ek.values, yaxis="y2", name=ek_ad,
                                 line=dict(color="#e0a000", width=3)))
        fig.update_layout(yaxis2=dict(overlaying="y", side="right", title=ek_ad, showgrid=False))
    fig.update_layout(title=baslik, height=360, margin=dict(l=10, r=10, t=50, b=10), showlegend=ek is not None,
                      xaxis_title="Saat", yaxis_title="TL/MWh", plot_bgcolor="white", legend=dict(orientation="h", y=1.12))
    fig.update_yaxes(gridcolor="#eee")
    return fig


@st.cache_data
def sezon_tasarrufu(kw: float, saat: int, aliskanlik: tuple) -> tuple[pd.DataFrame, pd.DataFrame]:
    s = ptf()
    s = s[s.index.year <= son_tam_sezon(s)]
    md = s.index.month * 100 + s.index.day
    s = s[(md >= SEZON_BAS) & (md <= SEZON_SON)]
    gun = s.index.normalize()
    mask = np.isin(s.index.hour, taban_saatleri(list(aliskanlik), saat))
    taban = s[mask].groupby(gun[mask]).sum() * kw / 1000
    akilli = s.groupby(gun).apply(lambda x: x.nsmallest(saat).sum()) * kw / 1000
    d = pd.DataFrame({"Alışkanlık": taban, "Akıllı": akilli})
    yil = d.groupby(d.index.year).sum()
    yil["Tasarruf %"] = 100 * (1 - yil["Akıllı"] / yil["Alışkanlık"])
    ay = d.groupby([d.index.year, d.index.month]).sum()
    ay["Tasarruf %"] = 100 * (1 - ay["Akıllı"] / ay["Alışkanlık"])
    return yil, ay


@st.cache_data
def havuz_egrisi(gunluk_kwh: float, yil: int, aliskanlik: tuple, mevcut_saat: int) -> pd.DataFrame:
    s = ptf()
    s = s[s.index.year == yil]
    md = s.index.month * 100 + s.index.day
    s = s[(md >= SEZON_BAS) & (md <= SEZON_SON)]
    gun = s.index.normalize()
    mask = np.isin(s.index.hour, taban_saatleri(list(aliskanlik), mevcut_saat))
    taban = s[mask].groupby(gun[mask]).mean().sum() * gunluk_kwh / 1000
    satir = []
    for h in range(mevcut_saat, 1, -1):
        m = s.groupby(gun).apply(lambda x: x.nsmallest(h).mean()).sum() * gunluk_kwh / 1000
        satir.append({"Günlük çalışma (saat)": h, "Gereken pompa (kW)": gunluk_kwh / h, "Sezon maliyeti": m,
                      "Tasarruf %": 100 * (1 - m / taban)})
    return pd.DataFrame(satir)


# ---------------------------------------------------------------- kenar çubuğu
s_all = ptf()
son_gun = s_all.index.max().date()
son_sezon = son_tam_sezon(s_all)

with st.sidebar:
    st.header("⚙️ Çiftlik bilgileri")
    mod = st.radio("Tarife / kullanım modu", MODLAR)
    kw = st.number_input("Pompa gücü (kW)", 5.0, 500.0, 75.0, 5.0)
    saat = st.slider("Günlük pompalama ihtiyacı (saat)", 2, 20, 10)
    aliskanlik_ad = st.selectbox("Bugün pompayı ne zaman çalıştırıyorsunuz?", list(ALISKANLIK))
    if "plan_gunu" not in st.session_state:
        st.session_state.plan_gunu = son_gun if sezon_ici(son_gun) else ORNEK_GUN
    b1, b2 = st.columns(2)
    if b1.button("📅 Son gün", width="stretch", help="Depodaki son veri günü"):
        st.session_state.plan_gunu = son_gun
    if b2.button("☀️ Örnek gün", width="stretch", help="Sezon içinden sıradan bir yaz günü"):
        st.session_state.plan_gunu = ORNEK_GUN
    plan_gunu = st.date_input("Plan günü", min_value=date(2019, 1, 1), max_value=son_gun, key="plan_gunu",
                              help="Canlı kullanımda bu, EPİAŞ'ın fiyatını bugün açıkladığı 'yarın'dır.")
    st.caption(f"Veri: EPİAŞ PTF · depodaki son gün **{son_gun:%d.%m.%Y}** · son tam sezon **{son_sezon}**")

aliskanlik = ALISKANLIK[aliskanlik_ad]
fiyat = gun_fiyati(s_all, plan_gunu)

# ---------------------------------------------------------------- başlık
st.title("💧 Akıllı Sulama Pompası")
st.markdown("**Yarının elektrik fiyatı bugünden belli. Pompanı en ucuz saatlerde çalıştır, havuzunu su bataryası yap, "
            "toprağa ihtiyacı kadar su ver.**")

if len(fiyat) < 24:
    st.error("Bu gün için 24 saatlik fiyat bulunamadı. Başka bir gün seçin.")
    st.stop()

if not sezon_ici(plan_gunu):
    st.info("Seçilen gün sulama sezonunun (15 Nisan – 30 Eylül) dışında. Kışın güneş az olduğu için ucuz saatler geceye "
            "kayar ve tasarruf küçük kalır. Sezon içi bir gün için kenar çubuğundaki **Örnek gün** düğmesini kullanın.")

tab_plan, tab_sezon, tab_havuz, tab_su, tab_tahmin, tab_yontem = st.tabs(
    ["📅 Günlük plan", "📈 Sezon analizi", "🔋 Su bataryası (havuz)", "🌱 Su ve toprak", "🔮 Sezon öncesi tahmin",
     "ℹ️ Yöntem"])

# ---------------------------------------------------------------- günlük plan
with tab_plan:
    taban_saat = taban_saatleri(aliskanlik, saat)
    taban_tl = fiyat.loc[taban_saat].sum() * kw / 1000
    ek_bilgi, ek_seri, ek_ad = None, None, ""

    if mod == MODLAR[0]:
        secili = fiyat.nsmallest(saat).index.tolist()
        akilli_tl = fiyat.loc[secili].sum() * kw / 1000

    elif mod == MODLAR[1]:
        st.markdown("**EPDK üç zamanlı tarife birim fiyatları** (TL/kWh, aktif enerji; faturanız farklıysa değiştirin)")
        c1, c2, c3 = st.columns(3)
        t_gece = c1.number_input("Gece (22–06)", key="t_gece", min_value=0.0, value=round(tariff.BAND_RATES["Gece"], 3), step=0.1, format="%.3f")
        t_gunduz = c2.number_input("Gündüz (06–17)", key="t_gunduz", min_value=0.0, value=round(tariff.BAND_RATES["Gündüz"], 3), step=0.1, format="%.3f")
        t_puant = c3.number_input("Puant (17–22)", key="t_puant", min_value=0.0, value=round(tariff.BAND_RATES["Puant"], 3), step=0.1, format="%.3f")
        st.caption(f"Varsayılan fiyatlar: {tariff.SOURCE}.")
        sira = {"Gece": 0, "Gündüz": 1, "Puant": 2}
        secili = sorted(range(24), key=lambda h: (sira[UC_ZAMAN[h]], (h - 22) % 24))[:saat]  # 22:00'den başlayan kesintisiz blok
        dilim_akilli = pd.Series([UC_ZAMAN[h] for h in secili]).value_counts()
        dilim_taban = pd.Series([UC_ZAMAN[h] for h in taban_saat]).value_counts()
        if None in (t_gece, t_gunduz, t_puant):
            akilli_tl = taban_tl = None
            ek_bilgi = ("Plan: önce gece, sonra gündüz; puanttan kaçın. Faturanızdaki birim fiyatları girince TL "
                        "tasarrufu hesaplanır. Bu tarifede fiyat dilim içinde sabittir: zaten gece sulayan çiftçinin "
                        "kazancı yoktur, kazanç puantta çalışan pompadadır.")
        else:
            birim = {"Gece": t_gece, "Gündüz": t_gunduz, "Puant": t_puant}
            akilli_tl = sum(birim[UC_ZAMAN[h]] for h in secili) * kw
            taban_tl = sum(birim[UC_ZAMAN[h]] for h in taban_saat) * kw
            if abs(taban_tl - akilli_tl) < 1:
                ek_bilgi = ("Bu alışkanlık üç zamanlı tarifede zaten en ucuz dilimleri kullanıyor. Daha fazlası için "
                            "havuzla tüm pompalamayı geceye sığdırmak ya da saatlik fiyatlı sözleşme gerekir "
                            "(Sezon analizi sekmesi).")
            else:
                ek_bilgi = (f"Puantta (17–22) çalışma {int(dilim_taban.get('Puant', 0))} saatten "
                            f"{int(dilim_akilli.get('Puant', 0))} saate iniyor.")

    elif mod == MODLAR[2]:
        kwp = st.number_input("GES kurulu gücü (kWp)", 0.0, 2000.0, 100.0, 10.0)
        prof = gunes_profili().loc[plan_gunu.month]
        gunes_kw = prof * kwp * GES_PERFORMANS
        sebeke_kw = (kw - gunes_kw.clip(upper=kw)).clip(lower=0)
        maliyet_saat = sebeke_kw * fiyat / 1000
        secili = maliyet_saat.nsmallest(saat).index.tolist()
        akilli_tl = maliyet_saat.loc[secili].sum()
        bedava = gunes_kw.loc[secili].clip(upper=kw).sum()
        ek_seri, ek_ad = gunes_kw, "GES üretimi (kW, tahmini)"
        ek_bilgi = (f"Pompanın günlük {kw * saat:,.0f} kWh ihtiyacının **{bedava:,.0f} kWh**'i kendi GES'inizden "
                    f"(%{100 * bedava / (kw * saat):.0f}). GES profili: EPİAŞ lisanslı güneş üretiminin bu aydaki ortalama "
                    f"şekli (yaklaşık).")

    else:
        c1, c2 = st.columns(2)
        n_pompa = c1.number_input("Kooperatifteki pompa sayısı", 1, 500, 20)
        m_ayni = c2.number_input("Aynı anda en fazla çalışabilecek pompa (trafo/şebeke sınırı)", 1, 500, 15)
        gerekli = n_pompa * saat
        if gerekli > 24 * m_ayni:
            st.error(f"{n_pompa} pompa × {saat} saat = {gerekli} pompa-saat; sınır {24 * m_ayni}. Sınırı artırın.")
            st.stop()
        def dagit(sira: list) -> np.ndarray:
            """Pompaları 'sira'daki saat önceliğiyle, saat başına en fazla m_ayni pompa olacak şekilde dağıt."""
            kapasite = {h: 0 for h in range(24)}
            a = np.zeros((n_pompa, 24), dtype=int)
            for p in range(n_pompa):
                for h in [h for h in sira if kapasite[h] < m_ayni][:saat]:
                    a[p, h] = 1
                    kapasite[h] += 1
            return a

        atama = dagit(fiyat.sort_values().index.tolist())
        taban_sira = taban_saatleri(aliskanlik, 24)
        taban_atama = dagit(taban_sira)  # alışkanlık saatleri önce, taşan pompalar sonraki saatlere (aynı trafo sınırı)
        yuk = pd.Series(atama.sum(axis=0), index=range(24))
        secili = [h for h in range(24) if yuk[h] > 0]
        akilli_tl = (yuk * fiyat).sum() * kw / 1000
        taban_tl = (pd.Series(taban_atama.sum(axis=0), index=range(24)) * fiyat).sum() * kw / 1000
        ek_seri, ek_ad = yuk, "Çalışan pompa sayısı"

    # --- özet kutuları
    k1, k2, k3, k4 = st.columns(4)
    if akilli_tl is not None:
        k1.metric("Akıllı plan maliyeti", tl(akilli_tl))
        k2.metric(f"Alışkanlık ({aliskanlik_ad.split()[0].lower()})", tl(taban_tl))
        k3.metric("Bugünkü tasarruf", tl(taban_tl - akilli_tl),
                  f"%{100 * (1 - akilli_tl / taban_tl):.1f}" if taban_tl else None)
    else:
        puant_taban, puant_akilli = int(dilim_taban.get("Puant", 0)), int(dilim_akilli.get("Puant", 0))
        gece_taban, gece_akilli = int(dilim_taban.get("Gece", 0)), int(dilim_akilli.get("Gece", 0))
        k1.metric("Puantta (pahalı) çalışma", f"{puant_akilli} saat", f"alışkanlıkta {puant_taban} saat", delta_color="off", delta_arrow="off")
        k2.metric("Gece (ucuz) diliminde", f"{gece_akilli} saat", f"alışkanlıkta {gece_taban} saat", delta_color="off", delta_arrow="off")
        k3.metric("Puanttan kaçırılan", f"{puant_taban - puant_akilli} saat",
                  "TL için birim fiyat girin", delta_color="off", delta_arrow="off")
    k4.metric("Günün en ucuz / pahalı saati", f"{fiyat.idxmin():02d}:00 / {fiyat.idxmax():02d}:00",
              f"{fiyat.min():,.0f} / {fiyat.max():,.0f} TL/MWh", delta_color="off", delta_arrow="off")

    if mod == MODLAR[3]:
        st.markdown(f'<div class="plan-kutu">📲 <b>{plan_gunu:%d.%m.%Y}</b> için {n_pompa} pompanın sırası hazır. '
                    f'Pompalar şu saatlerde çalışacak: <b>{araliklar(secili)}</b></div>', unsafe_allow_html=True)
    else:
        st.markdown(f'<div class="plan-kutu">📲 <b>{plan_gunu:%d.%m.%Y}</b> günü pompanızı şu saatlerde çalıştırın: '
                    f'<b>{araliklar(secili)}</b></div>', unsafe_allow_html=True)
    if ek_bilgi:
        st.info(ek_bilgi)

    plan = farmer_message.Plan(
        day=plan_gunu, hours_text=araliklar(secili), pump_kw=kw, pump_hours=saat,
        saving_tl=None if akilli_tl is None else taban_tl - akilli_tl,
        saving_pct=None if akilli_tl is None or not taban_tl else 100 * (1 - akilli_tl / taban_tl),
        cheapest_hour=int(fiyat.idxmin()), most_expensive_hour=int(fiyat.idxmax()), pump_count=n_pompa if mod == MODLAR[3] else 1)
    with st.expander("📲 Çiftçiye gidecek mesaj", expanded=True):
        mesaj_anahtari = (plan_gunu, mod, tuple(sorted(secili)), plan.saving_tl and round(plan.saving_tl), plan.pump_count)
        if st.session_state.get("mesaj_anahtari") != mesaj_anahtari:
            st.session_state.mesaj_anahtari = mesaj_anahtari
            st.session_state.mesaj = farmer_message.template_message(plan)
            st.session_state.mesaj_kaynagi = "Hazır şablon"
        if farmer_message.llm_available():
            if st.button("✨ Mesajı yapay zekâyla yaz"):
                metin, hata = farmer_message.llm_message(plan)
                if metin:
                    st.session_state.mesaj, st.session_state.mesaj_kaynagi = metin, f"Yapay zekâ ({farmer_message.MODEL})"
                else:
                    st.warning(f"Yapay zekâ mesajı alınamadı, şablon gösteriliyor. ({hata})")
        st.code(st.session_state.mesaj, language=None, wrap_lines=True)
        st.caption(f"Kaynak: {st.session_state.mesaj_kaynagi}. " + (
            "" if farmer_message.llm_available() else
            "ANTHROPIC_API_KEY ortam değişkeni tanımlanırsa mesaj yapay zekâyla, çiftçinin diliyle yazılır."))

    st.plotly_chart(fiyat_grafigi(fiyat, secili, "Saatlik elektrik fiyatı (PTF) · yeşil = pompa çalışıyor", ek_seri, ek_ad),
                    width="stretch", config=GRAFIK_AYARI)

    if mod == MODLAR[3]:
        hm = go.Figure(go.Heatmap(z=atama, x=[f"{h:02d}" for h in range(24)], y=[f"Pompa {i + 1}" for i in range(n_pompa)],
                                  colorscale=[[0, "#f1f3f2"], [1, YESIL]], showscale=False, xgap=1, ygap=1))
        hm.update_layout(title="Kooperatif pompa sırası", height=max(260, 18 * n_pompa), margin=dict(l=10, r=10, t=40, b=10))
        st.plotly_chart(hm, width="stretch", config=GRAFIK_AYARI)

    st.markdown('<p class="uyari">Tasarruf yalnızca enerji bedeli üzerinden; dağıtım bedeli ve vergiler saate göre '
                'değişmez. ① ve ③–④ modlarında PTF\'ye endeksli sözleşme varsayılır.</p>', unsafe_allow_html=True)

# ---------------------------------------------------------------- sezon analizi
with tab_sezon:
    yil, ay = sezon_tasarrufu(kw, saat, tuple(aliskanlik))
    son = yil.index.max()

    if son == tariff.VALID_FROM.year:
        st.subheader(f"{son} sezonu: aynı su, hangi tarife ve saatle kaça mal olur?")
        st.caption(f"{kw:.0f} kW pompa, günde {saat} saat, 15 Nisan – 30 Eylül · düzenlenmiş tarife: {tariff.SOURCE} "
                   f"(sezon boyunca sabit varsayıldı) · saatlik sözleşme: gerçek EPİAŞ fiyatları, tedarikçi payı hariç")
        sezon_kwh = kw * saat * sezon_gun_sayisi(s_all, int(son))
        havuz_saat = 6 if saat > 6 else None
        havuz_tl = None
        if havuz_saat:
            he = havuz_egrisi(kw * saat, int(son), tuple(aliskanlik), saat).set_index("Günlük çalışma (saat)")
            havuz_tl = float(he.loc[havuz_saat, "Sezon maliyeti"])
        kars = tariff.season_comparison(sezon_kwh, saat, taban_saatleri(aliskanlik, saat), aliskanlik_ad.split()[0].lower() + " alışkanlığı",
                                        float(yil.loc[son, "Akıllı"]), havuz_tl, havuz_saat)
        dagitim_dahil = st.toggle("Dağıtım bedelini ekle (saate göre değişmez)", value=False)
        sutun = "toplam_tl" if dagitim_dahil else "enerji_tl"
        tek = float(kars.loc[tariff.KEY_SINGLE, sutun])
        kars["fark"] = 100 * (1 - kars[sutun] / tek)
        gece_duz, piyasa = kars.loc[tariff.KEY_NIGHT_FIRST], kars.loc[tariff.KEY_MARKET]
        m1, m2, m3 = st.columns(3)
        m1.metric("Üç zamanlı tarife, " + ("önce gece" if tariff.KEY_POND in kars.index else "tamamı gece"), tl(gece_duz[sutun]),
                  f"-%{gece_duz['fark']:.0f} tek zamanlıya göre", delta_color="inverse")
        if tariff.KEY_POND in kars.index:
            havuz_duz = kars.loc[tariff.KEY_POND]
            m2.metric("Havuzla tamamı gece", tl(havuz_duz[sutun]), f"-%{havuz_duz['fark']:.0f} tek zamanlıya göre", delta_color="inverse")
        else:
            m2.metric("Havuz gerekmiyor", f"{saat} saat", "pompalama gece dilimine sığıyor", delta_color="off", delta_arrow="off")
        m3.metric("Saatlik sözleşme, en ucuz saatler", tl(piyasa[sutun]), f"-%{piyasa['fark']:.0f} tek zamanlıya göre", delta_color="inverse")
        fk = go.Figure(go.Bar(
            y=kars["senaryo"], x=kars[sutun], orientation="h",
            marker_color=[MAVI if g == tariff.GROUP_REGULATED else YESIL for g in kars["grup"]],
            text=[tl(v) + ("" if k == tariff.KEY_SINGLE else f"  (-%{f:.0f})") for k, v, f in zip(kars.index, kars[sutun], kars["fark"])],
            textposition="outside", cliponaxis=False, hovertemplate="%{y}: %{x:,.0f} TL<extra></extra>"))
        fk.update_layout(height=70 + 52 * len(kars), plot_bgcolor="white", margin=dict(l=10, r=150, t=10, b=10),
                         xaxis=dict(title="Sezon maliyeti (TL)" + (", enerji + dağıtım" if dagitim_dahil else ", yalnız enerji bedeli"),
                                    gridcolor="#eee"), yaxis=dict(autorange="reversed"))
        st.plotly_chart(fk, width="stretch", config=GRAFIK_AYARI)
        onceki = tariff.PREVIOUS_SEASON
        onceki_duz = tariff.previous_season_night_first_tl(kw * saat * sezon_gun_sayisi(s_all, onceki), saat)
        onceki_piyasa = float(yil.loc[onceki, "Akıllı"])
        st.warning(f"**Saatlik sözleşme her yıl kazandırmıyor.** {son} sezonunda en ucuz saatlerle saatlik sözleşme, düzenlenmiş "
                   f"tarifede gece çalışmaktan %{100 * (1 - piyasa['enerji_tl'] / gece_duz['enerji_tl']):.0f} ucuzdu. "
                   f"{onceki} sezonunda ise {onceki_piyasa / onceki_duz:.1f} katına mal olurdu "
                   f"({tl(onceki_piyasa)} karşısında {tl(onceki_duz)}; {onceki} tarifesi ikincil kaynaktan). "
                   "Bugün için sağlam kazanç düzenlenmiş tarifenin içindedir: üç zamanlı tarife ve gece pompalama.")
        st.markdown('<p class="uyari">Mavi: bugün her çiftçinin seçebildiği düzenlenmiş tarife. Yeşil: saatlik piyasa fiyatına '
                    'endeksli sözleşme; tedarikçi payı ve diğer sözleşme kalemleri eklenince pahalılaşır. Vergiler hariç. '
                    'Gece tarifesi yalnız 8 saattir (22–06): daha uzun pompalama gündüz dilimine taşar, havuz bunu önler.</p>',
                    unsafe_allow_html=True)
        st.divider()

    st.subheader("Saatlik fiyatlı sözleşmede: geçmiş sezonlarda akıllı plan ne kazandırırdı?")
    st.caption(f"Sulama sezonu 15 Nisan – 30 Eylül · {kw:.0f} kW pompa, günde {saat} saat · "
               f"karşılaştırma: aynı sözleşmede {aliskanlik_ad} · gerçek EPİAŞ fiyatları")
    m1, m2, m3 = st.columns(3)
    m1.metric(f"{son} sezon tasarrufu", tl(yil.loc[son, "Alışkanlık"] - yil.loc[son, "Akıllı"]),
              f"%{yil.loc[son, 'Tasarruf %']:.1f}")
    m2.metric(f"{son} akıllı plan maliyeti", tl(yil.loc[son, "Akıllı"]))
    m3.metric(f"Tasarruf oranı, {yil.index.min()} → {son}",
              f"%{yil['Tasarruf %'].iloc[0]:.0f} → %{yil['Tasarruf %'].iloc[-1]:.0f}")

    c1, c2 = st.columns([1.1, 1])
    f1 = go.Figure(go.Bar(x=yil.index.astype(str), y=yil["Tasarruf %"], marker_color=YESIL,
                          text=[f"%{v:.0f}" for v in yil["Tasarruf %"]], textposition="outside"))
    f1.update_layout(title="Yıllara göre tasarruf oranı (güneş arttıkça büyüyor)", height=360, yaxis_title="%",
                     plot_bgcolor="white", margin=dict(l=10, r=10, t=50, b=10))
    c1.plotly_chart(f1, width="stretch", config=GRAFIK_AYARI)

    sec_yil = c2.selectbox("Aylık kırılım için yıl", list(yil.index[::-1]))
    a = ay.loc[sec_yil]
    aylar = {4: "Nisan", 5: "Mayıs", 6: "Haziran", 7: "Temmuz", 8: "Ağustos", 9: "Eylül"}
    f2 = go.Figure(go.Bar(x=[aylar[m] for m in a.index], y=a["Tasarruf %"], marker_color="#4a8f6c",
                          text=[f"%{v:.0f}" for v in a["Tasarruf %"]], textposition="outside"))
    f2.update_layout(title=f"{sec_yil}: aylara göre tasarruf", height=310, yaxis_title="%", plot_bgcolor="white",
                     margin=dict(l=10, r=10, t=50, b=10))
    c2.plotly_chart(f2, width="stretch", config=GRAFIK_AYARI)

    tablo = yil.copy()
    tablo.index.name = "Yıl"
    tablo["Tasarruf (TL)"] = tablo["Alışkanlık"] - tablo["Akıllı"]
    st.dataframe(tablo.style.format({"Alışkanlık": "{:,.0f} TL", "Akıllı": "{:,.0f} TL", "Tasarruf (TL)": "{:,.0f} TL",
                                     "Tasarruf %": "%{:.1f}"}), width="stretch")
    st.caption("TL tutarları o yılın fiyatlarıyladır (nominal); 2022 sıçraması enerji krizi ve enflasyondan.")

# ---------------------------------------------------------------- havuz
with tab_havuz:
    st.subheader("🔋 Havuzu su bataryası yap: aynı suyu daha az ve daha ucuz saatte çek")
    st.markdown("Pompa ne kadar güçlüyse aynı su o kadar kısa sürede çekilir ve yalnız günün **en ucuz** saatleri "
                "kullanılır. Su havuzda bekler, tarla istediğiniz saatte sulanır.")
    gunluk_kwh = kw * saat
    c1, c2, c3 = st.columns(3)
    h_yil = c1.selectbox("Sezon", list(range(son_sezon, son_sezon - 4, -1)), key="hyil")
    kuyu = c2.number_input("Kuyu derinliği (m)", 10, 400, 100, 10)
    verim = c3.slider("Pompa verimi", 0.3, 0.8, 0.5, 0.05)
    egri = havuz_egrisi(gunluk_kwh, h_yil, tuple(aliskanlik), saat)
    secenek = list(range(saat, 1, -1))
    yeni_saat = st.select_slider("Havuzla günlük pompalama süresi (saat)", options=secenek,
                                 value=min(secenek, key=lambda h: abs(h - round(saat * 0.6))))
    sat = egri[egri["Günlük çalışma (saat)"] == yeni_saat].iloc[0]
    ref = egri[egri["Günlük çalışma (saat)"] == saat].iloc[0]

    debi = gunluk_kwh / saat * 1000 * verim / (1000 * 9.81 * kuyu) * 3600  # m³/saat (mevcut pompa)
    gunluk_m3 = debi * saat
    alan = gunluk_m3 / 2.0
    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Gereken pompa gücü", f"{sat['Gereken pompa (kW)']:.0f} kW", f"mevcut {kw:.0f} kW", delta_color="off", delta_arrow="off")
    m2.metric(f"Havuzla {h_yil} tasarrufu", f"%{sat['Tasarruf %']:.1f}", f"{sat['Tasarruf %'] - ref['Tasarruf %']:+.1f} puan ({saat} saate göre)")
    m3.metric("Ek kazanç (sezon)", tl(ref["Sezon maliyeti"] - sat["Sezon maliyeti"]))
    m4.metric("Bir günlük su için havuz", f"{gunluk_m3:,.0f} m³".replace(",", "."), f"≈ {np.sqrt(alan):.0f} × {np.sqrt(alan):.0f} × 2 m",
              delta_color="off", delta_arrow="off")

    f3 = go.Figure(go.Scatter(x=egri["Günlük çalışma (saat)"], y=egri["Tasarruf %"], mode="lines+markers+text",
                              text=[f"%{v:.0f}" for v in egri["Tasarruf %"]], textposition="top center",
                              line=dict(color=YESIL, width=3)))
    f3.add_vline(x=yeni_saat, line_dash="dash", line_color=KIRMIZI)
    f3.update_layout(title=f"{h_yil}: günlük pompalama süresi kısaldıkça tasarruf", height=380, plot_bgcolor="white",
                     xaxis=dict(title="Günlük pompalama (saat) · aynı su", autorange="reversed"), yaxis_title="Tasarruf %",
                     margin=dict(l=10, r=10, t=50, b=10))
    st.plotly_chart(f3, width="stretch", config=GRAFIK_AYARI)
    st.markdown('<p class="uyari">Kısıtlar: kuyunun daha yüksek debiyi kaldırması gerekir; güçlü pompa ve havuz yatırım '
                'ister; yüksek debide boru sürtünmesi m³ başına enerjiyi biraz artırır (hesaba dahil değil). '
                'Havuz boyutu ve debi fizik formülüyle kaba tahmindir.</p>', unsafe_allow_html=True)

# ---------------------------------------------------------------- su ve toprak
with tab_su:
    st.subheader("🌱 Doğru saat faturayı düşürür; doğru miktar suyu ve toprağı korur")
    st.markdown("Takvimle sulayan çiftçi havaya bakmaz. Uygulama toprağın su dengesini her gün hesaplar (FAO-56) ve "
                "pompayı **bitkinin ihtiyacı kadar** çalıştırmayı önerir.")
    su = results.load_water_balance()
    ort = results.water_scenario_means(su)
    cekilen = results.pumped_by_year(su)
    tk, ak = results.SCENARIO_CALENDAR, results.SCENARIO_SMART
    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Bitkinin susuz kaldığı gün", f"{ort.loc[ak, 'stres_gun']:.0f} gün",
              f"takvimde {ort.loc[tk, 'stres_gun']:.0f} gün", delta_color="off", delta_arrow="off")
    m2.metric("Kök altına sızıp giden su", f"{ort.loc[ak, 'derine_kayip_mm']:.0f} mm",
              f"-%{100 * (1 - ort.loc[ak, 'derine_kayip_mm'] / ort.loc[tk, 'derine_kayip_mm']):.0f} (takvimde "
              f"{ort.loc[tk, 'derine_kayip_mm']:.0f} mm)", delta_color="inverse")
    m3.metric("Yağışlı sezonda kuyudan çekilen su", f"-%{results.wet_year_saving_pct(cekilen):.1f}",
              "kuru sezonda fark yok", delta_color="off", delta_arrow="off")
    m4.metric("Tüm sezonların ortalaması", f"-%{100 * (1 - ort.loc[ak, 'cekilen_m3_ha'] / ort.loc[tk, 'cekilen_m3_ha']):.1f}",
              f"{ort.loc[ak, 'cekilen_m3_ha']:,.0f} m³/ha".replace(",", "."), delta_color="off", delta_arrow="off")

    f4 = go.Figure()
    for ad, renk in [(tk, GRI), (ak, YESIL)]:
        f4.add_trace(go.Bar(x=cekilen.index.astype(str), y=cekilen[ad], name=ad + " sulama", marker_color=renk,
                            hovertemplate="%{x} · " + ad + ": %{y:,.0f} m³/ha<extra></extra>"))
    f4.add_trace(go.Scatter(x=cekilen.index.astype(str), y=cekilen["yagis_mm"], name="Sezon yağışı (mm)", yaxis="y2",
                            mode="lines+markers", line=dict(color=MAVI, width=3)))
    f4.update_layout(title="Kuyudan çekilen su (hektar başına) · yağışlı yıllarda akıllı sulama daha az çeker",
                     height=420, barmode="group", plot_bgcolor="white", margin=dict(l=10, r=10, t=50, b=10),
                     yaxis=dict(title="m³/ha", range=[8000, 11500], gridcolor="#eee"),
                     yaxis2=dict(title="Yağış (mm)", overlaying="y", side="right", showgrid=False, range=[0, 260]),
                     legend=dict(orientation="h", y=-0.15))
    st.plotly_chart(f4, width="stretch", config=GRAFIK_AYARI)

    c1, c2 = st.columns(2)
    c1.success("**Ne kazandırır?**\n\n"
               f"- Bitki susuz kalmaz: takvimde sezonda ortalama {ort.loc[tk, 'stres_gun']:.0f} stres günü, akıllı sulamada "
               f"{ort.loc[ak, 'stres_gun']:.0f}.\n"
               f"- Kök bölgesinin altına sızan su %{100 * (1 - ort.loc[ak, 'derine_kayip_mm'] / ort.loc[tk, 'derine_kayip_mm']):.0f} "
               "azalır; bu su gübreyi de yeraltına taşır.\n"
               f"- Yağış alan sezonlarda kuyudan ortalama %{results.wet_year_saving_pct(cekilen):.1f} daha az su çekilir, "
               "çünkü sistem yağmuru hesaba katar.")
    c2.warning("**Ne iddia etmiyoruz?**\n\n"
               "- Kuru sezonda, zaten ihtiyacı kadar sulayan çiftçide çekilen su azalmaz.\n"
               "- Çiftçilerin ne kadar fazla suladığına dair Konya için ölçülmüş bir oran bulamadık; bu yüzden "
               "\"fazla sulayan çiftçi\" üzerinden tasarruf iddia etmiyoruz.\n"
               "- Saat kaydırmak tek başına su tasarrufu sağlamaz. Yeraltı suyunu koruyan şey çekilen miktarın "
               "ölçülmesi ve sınırlanmasıdır; uygulama bunun ölçüm ve planlama aracıdır.\n"
               f"- Derine sızan su akifere geri döndüğü için, modelde akiferden net eksilen su akıllı sulamada daha az "
               f"değildir ({results.net_aquifer_draw(su)[ak]:,.0f} m³/ha, takvimde {results.net_aquifer_draw(su)[tk]:,.0f}). "
               "Akıllı sulamada bitki susuz kalmadığı için daha çok su tüketir.".replace(",", "."))
    with st.expander("Neden önemli? Yeraltı suyu ve toprak üzerine kaynaklı rakamlar", expanded=True):
        n1, n2, n3 = st.columns(3)
        n1.metric("Konya Kapalı Havzası'nda obruk", "739", "AFAD envanteri, Ağustos 2026", delta_color="off", delta_arrow="off")
        n2.metric("Çumra–Karapınar'da yıllık çekim", "1.075 hm³", "yeniden dolum 619 hm³", delta_color="off", delta_arrow="off")
        n3.metric("Burdur Gölü, 50 yılda", "-%45 alan", "210 km² → 116 km², seviye -20 m", delta_color="off", delta_arrow="off")
        st.caption("Kaynaklar: AFAD obruk envanteri (basın, 11.8.2026) · Tarım ve Orman Bakanlığı SYGM, Konya Havzası Yeraltı Suyu "
                   "Tedbirler Programı Özeti · Prof. Dr. E. Koşun, Akdeniz Üniversitesi (DHA, 21.10.2025; DSİ ve uydu verisi). "
                   "Obruk oluşumunda yeraltı suyu çekimi etkenlerden biridir, tek neden değildir.")
    st.markdown('<p class="uyari">Model: FAO-56 günlük toprak su dengesi, 2020–' + str(int(cekilen.index.max())) +
                ' sezonları, Open-Meteo hava verisi (Konya). Varsayımlar: şeker pancarı Kc 0,35/1,20/0,70; '
                'killi-tınlı toprak; yağmurlama verimi %75. Tarla ölçümüyle doğrulanmadı.</p>', unsafe_allow_html=True)

# ---------------------------------------------------------------- sezon öncesi tahmin
with tab_tahmin:
    st.subheader("🔮 Sezon başlamadan: gelecek sezonun ucuz saatleri tahmin edilebilir mi?")
    st.markdown("Günlük planda tahmine gerek yok. Ama tarife, havuz ve pompa yatırımı ya da kooperatif sırası gibi kararlar "
                "sezon başında verilir. Model, önceki yılların fiyatlarından **bir sonraki sezonun saat profilini** tahmin eder.")
    th = results.load_yearly_forecast()
    sy = int(th.index.max())
    model, naif, kahin = th.loc[sy, "tasarruf_lgbm_dogrusal"], th.loc[sy, "tasarruf_naif"], th.loc[sy, "tasarruf_kahin"]
    m1, m2, m3, m4 = st.columns(4)
    m1.metric(f"{sy}: bir yıl önceden tahminle", f"%{model:.1f}", "tasarruf (model)", delta_color="off", delta_arrow="off")
    m2.metric(f"{sy}: fiyat bilinerek (günlük plan)", f"%{kahin:.1f}", "ulaşılabilecek en iyi", delta_color="off", delta_arrow="off")
    m3.metric("Yakalanan pay", f"%{100 * model / kahin:.0f}", f"{int(th.index.min())}'de %{100 * th['tasarruf_lgbm_dogrusal'].iloc[0] / th['tasarruf_kahin'].iloc[0]:.0f}", delta_color="off", delta_arrow="off")
    m4.metric("Basit kurala fark", f"{model - naif:+.1f} puan", "\"geçen yılın profili\"ne göre", delta_color="off", delta_arrow="off")

    f5 = go.Figure()
    for sutun, ad, renk in [("tasarruf_naif", "Geçen yılın profili (basit kural)", GRI),
                            ("tasarruf_lgbm_dogrusal", "Model (doğrusal ağaçlı LightGBM)", TURUNCU),
                            ("tasarruf_kahin", "Günlük plan (fiyat biliniyor)", YESIL)]:
        f5.add_trace(go.Bar(x=th.index.astype(str), y=th[sutun], name=ad, marker_color=renk,
                            text=[f"%{v:.0f}" for v in th[sutun]], textposition="outside"))
    f5.update_layout(title="Gece pompalamaya göre sezon tasarrufu · her yıl yalnız önceki yılların verisiyle tahmin edildi",
                     height=420, barmode="group", plot_bgcolor="white", yaxis_title="%", margin=dict(l=10, r=10, t=50, b=10),
                     legend=dict(orientation="h", y=-0.15))
    f5.update_yaxes(gridcolor="#eee")
    st.plotly_chart(f5, width="stretch", config=GRAFIK_AYARI)
    st.markdown(f'<p class="uyari">{sy}, model seçildikten sonra eklenen ve hiç görülmemiş ilk sezondur (gerçek sınav yılı). '
                f'Model basit kuralı {model - naif:+.1f} puanla geçti: fark küçük, bu yüzden model günlük planda değil yalnız '
                f'sezon öncesi kararlarda kullanılıyor. Eğitim: genişleyen pencere, test yılından veri yok.</p>',
                unsafe_allow_html=True)

# ---------------------------------------------------------------- yöntem
with tab_yontem:
    st.subheader("Nasıl çalışıyor?")
    y_ref, _ = sezon_tasarrufu(75.0, 10, tuple(GECE))
    h_ref = havuz_egrisi(750.0, son_sezon, tuple(GECE), 10).set_index("Günlük çalışma (saat)")["Tasarruf %"]
    st.markdown(f"""
1. **EPİAŞ yarının 24 saatlik elektrik fiyatını (PTF) bugün öğleden sonra açıklar.** Tahmine gerek yoktur.
2. Uygulama pompanın günlük çalışma ihtiyacını alır ve seçilen moda göre **en ucuz saatleri** seçer:
   - **① PTF sözleşmesi:** günün en ucuz *N* saati.
   - **② Üç zamanlı tarife:** önce gece, sonra gündüz; puanttan kaçınılır.
   - **③ GES + havuz:** önce kendi güneşiniz (bedava), kalan ihtiyaç en ucuz şebeke saatlerinden.
   - **④ Kooperatif:** tüm pompalar trafo sınırını aşmadan en ucuz saatlere sırayla dağıtılır.
3. Maliyet = seçilen saatlerin PTF'si × pompa gücü. Alışkanlıkla karşılaştırılır.

4. **Su ve toprak:** FAO-56 toprak su dengesiyle bitkinin günlük ihtiyacı hesaplanır; pompa ihtiyaç kadar çalıştırılır.
5. **Çiftçi mesajı:** günlük plan kısa bir mesaja çevrilir (yapay zekâ ya da hazır şablon).

**Bulgular (gerçek EPİAŞ verisi, 75 kW, günde 10 saat, gece pompalamaya göre):** tasarruf 2021'de
%{y_ref.loc[2021, 'Tasarruf %']:.0f}, 2025'te %{y_ref.loc[2025, 'Tasarruf %']:.1f}, {son_sezon}'da
%{y_ref.loc[son_sezon, 'Tasarruf %']:.1f}. Havuzla 6 saate inildiğinde {son_sezon}'da %{h_ref.loc[6]:.1f}.
{son_sezon} baharında fiyatlar olağandışı düşüktü (sıfır fiyatlı saatler); oran bu yüzden yüksek.

**Varsayımlar ve sınırlar**
- Tasarruf yalnızca enerji bedeli (PTF) üzerinden; dağıtım bedeli ve vergiler saate göre değişmez.
- ① ③ ④ modları PTF'ye endeksli sözleşme (serbest tüketici) varsayar.
- GES profili, EPİAŞ lisanslı güneş üretiminin aylık ortalama şeklinden (performans oranı {GES_PERFORMANS}).
- Pompa saat saat açılıp kapanabilir; seçilen saatlerin ardışık olması gerekmez.
- ① ③ ④ modlarındaki tasarruf, saatlik fiyata endeksli sözleşmedeki bir çiftçi içindir ve aynı sözleşmedeki
  alışkanlığa göre ölçülür. Bugünkü düzenlenmiş tarifeyle karşılaştırma **Sezon analizi** sekmesinin başındadır.
- Düzenlenmiş tarife fiyatları: {tariff.SOURCE}. Sezon boyunca sabit varsayıldı.
- Su ve toprak sonuçları model çıktısıdır, tarla ölçümüyle doğrulanmadı.

Veri: EPİAŞ Şeffaflık Platformu (PTF, gerçek zamanlı üretim), 2019 – {son_gun:%m.%Y}.
""")
