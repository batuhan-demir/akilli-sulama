<p align="center"><img src="mobil/logo.svg" width="96" alt="Noria"></p>

# Noria: sulamanın asistanı

**Çiftçi faturası için kullanır; kazanan toprak, yeraltı suyu ve göller olur.** Noria çiftçiye sulamayı **hangi saatte**
ve **ne kadar** yapacağını söyler: elektrik faturasını düşürür, bitkiyi susuz bırakmaz, kök bölgesinin altına boşa sızan
suyu azaltır.

Noria bir tarım verimliliği uygulaması gibi görünür. Asıl işi, karasal ekosistemi tüketen bir alışkanlığı, çiftçinin en çok
önem verdiği şeyle, cebiyle değiştirmektir.

**Canlı deneyin:** https://noriaa.vercel.app (giriş kodu `123456`) · **Android:** [noria.apk](https://noriaa.vercel.app/noria.apk) (20 MB)

KODROTA Hackathon 2026 · Tema: Karasal Yaşam (SKA 15) · Takım Shannon ·
[Sunum (PDF)](<Akıllı Sulama Pompası – KodRota Hackathonu Sunumu.pdf>)

![Noria açılış sayfası](docs/web/web-1-acilis.png)

## Bir bakışta

| | |
|---|---|
| **%49** | Üç zamanlı tarifede gece sulayan çiftçinin enerji bedelindeki kazancı (295.814 → 152.298 TL, bir sezon, 75 kW pompa) |
| **20 → 0** | Akıllı sulamayla sezonda bitkinin susuz kaldığı gün sayısı |
| **%83** | Kök bölgesinin altına boşa sızan sudaki azalma (98 mm → 17 mm) |
| **69.744 saat** | Modelin arkasındaki gerçek EPİAŞ fiyat verisi, 2019–2026 |
| **73 test** | Dört katmanda otomatik test: analiz 34, sunucu 15, hesap kuralları 14, mobil 10 |

## Neden karasal yaşam

Karasal yaşamı tehdit eden şey yalnız kesilen orman değildir; ayağımızın altından çekilen sudur.

| Yerde ne oluyor | Rakam | Kaynak |
|---|---|---|
| Toprak çöküyor | Konya Kapalı Havzası'nda **739 obruk** | AFAD envanteri, Ağustos 2026 |
| Yeraltı suyu tükeniyor | Çumra–Karapınar'da yılda **1.075 hm³ çekim**, 619 hm³ yeniden dolum | Tarım ve Orman Bakanlığı SYGM |
| Göller küçülüyor | Burdur Gölü 50 yılda **alanının %45'ini** kaybetti | Prof. Dr. E. Koşun (DSİ ve uydu verisi) |
| Kararı kim veriyor | **796.391** tarımsal sulama abonesi, çoğu zaman alışkanlıkla | Enerji Bakanlığı, 2025 |

Bu hackathon'un yapıldığı Burdur'un gölü bir Ramsar alanıdır ve nesli tehlikedeki dikkuyruk ördeğin en önemli kışlaklarından
biridir. Göl küçüldükçe yalnız su değil, o suya bağlı yaşam alanı da kaybolur. Tarımsal su kullanımı bu kaybın etkenlerinden
biridir ve yeraltı suyunu çeken, elektrikli pompadır.

Çiftçiye "doğayı koru" demek pompayı durdurmaz. Fatura durdurur. Noria bu yüzden parayla başlar, suyla bitirir:

| SKA 15 hedefi | Noria'nın katkısı | Dayanak |
|---|---|---|
| **15.1** İç tatlı su ekosistemlerinin ve sulak alanların korunması | Pompa takvime göre değil, toprağın ihtiyacı kadar çalışır | Yağışlı sezonlarda kuyudan çekilen su %9,5 az |
| **15.3** Arazi bozulumunun durdurulması | Kök bölgesinin altına sızan su, gübreyi de yeraltına taşır; Noria bu sızmayı azaltır | Sızma 98 mm → 17 mm (%83 az) |
| **15.5** Doğal yaşam alanlarının bozulmasının azaltılması | Havzadaki her pompaya aynı öneri, donanım gerektirmeden telefona gider | Sensör ya da vana yatırımı gerekmez; plan telefona gelir |

Üstelik en ucuz saatler güneş üretiminin en yüksek olduğu öğlen saatleridir: sulama oraya kaydıkça akşam zirvesindeki
talep de azalır.

## Noria ne yapıyor

| | Özellik | Çiftçi ne görüyor |
|---|---|---|
| 1 | **Günlük plan** | Yarın hangi saatlerde sulayacağı: günün en ucuz saatleri, saat saat fiyatıyla |
| 2 | **Tarife karşılaştırması** | Aynı suyun altı farklı tarife ve alışkanlıkta sezonda kaça mal olduğu, kendi pompasına göre |
| 3 | **Su ve toprak** | Toprakta ne kadar su kaldığı, bir sonraki sulamaya kaç gün olduğu (FAO-56 toprak su dengesi) |
| 4 | **Fiyat tahmini** | Kendi eğittiğimiz model, fiyatı henüz açıklanmamış günlerin ucuz saatlerini önceden söylüyor |
| 5 | **Havuz hesabı** | Suyu en ucuz 6 saatte biriktirmenin kazancı ve bunun için gereken pompa gücü |
| 6 | **Shann** | Soruları çiftçinin diliyle yanıtlayan yardımcı: "Pompayı 110 kW yapsam ne olur?" diye sorun, yeniden hesaplasın |

![Web paneli](docs/web/web-3-plan.png)

<p>
<img src="docs/mobil/1-acilis.png" width="24%" alt="Açılış">
<img src="docs/mobil/4-plan.png" width="24%" alt="Plan">
<img src="docs/mobil/6-sezon.png" width="24%" alt="Sezon">
<img src="docs/mobil/5-yardimci.png" width="24%" alt="Shann">
</p>

## Üç ekran, tek hesap motoru

- **Web paneli:** geniş ekranda kenar çubuklu panel, dar ekranda telefon görünümü. Çerçeve yok, kütüphane yok; hızlı açılır.
- **Android uygulaması:** Flutter ile yazıldı, bütün veriyi canlı API'den alır.
- **Analiz paneli:** veri bilimi tarafının Streamlit paneli; altı sekmede bütün analizler yeniden üretilebilir.

Plan ve tarife kuralları tek dosyada (`mobil/logic.js`); web de sunucu da aynı kodu çalıştırır. Bir ekranda gördüğünüz rakam
ötekinde de aynıdır.

## Sonuçlar

75 kW pompa, günde 10 saat, sulama sezonu 15 Nisan – 30 Eylül (126.750 kWh). Sunumdaki rakamlar 90 kW pompa içindir;
maliyet pompa gücüyle doğru orantılı olduğundan buradakilerin 1,2 katıdır (295.814 → 354.977 TL).

| Senaryo (2026 sezonu, enerji bedeli) | Maliyet | Tek zamanlıya göre |
|---|---|---|
| EPDK tek zamanlı tarife | 295.814 TL | |
| EPDK üç zamanlı, akşam sulama alışkanlığı | 383.030 TL | %29 pahalı |
| **EPDK üç zamanlı, önce gece** | **152.298 TL** | **%49 ucuz** |
| Saatlik fiyatlı (PTF) sözleşme, en ucuz saatler | 144.099 TL | %51 ucuz |
| PTF + havuz (en ucuz 6 saat) | 121.537 TL | %59 ucuz |

| Bileşen | Sonuç |
|---|---|
| PTF sözleşmesinde en ucuz 10 saat | Gece pompalamaya göre 2025'te %30,5, 2026'da %42,0 tasarruf |
| Akıllı sulama, bitki stresi | Sezonda 20 stres günü → 0 |
| Akıllı sulama, kök altına sızan su | 98 mm → 17 mm |
| Akıllı sulama, kuyudan çekilen su | Yağışlı sezonlarda %9,5 az |
| Fiyat tahmin modeli | Hiç görmediği 2026 sezonunda ulaşılabilir tasarrufun %92'si; seçtiği 10 saatin ortalama 8,2'si tuttu |

![Sezon karşılaştırması](docs/web/web-5-sezon.png)

## Yapay zekâ nerede

**Kendi eğittiğimiz model.** Doğrusal yapraklı LightGBM, EPİAŞ'ın saatlik fiyatlarıyla eğitildi. Her saatin o günün ortalamasına
göre ne kadar ucuz olacağını tahmin eder. Genişleyen pencereyle, 2021'den 2026'ya altı ayrı sezonda, her seferinde yalnız
önceki yılların verisiyle sınandı.

**Shann.** Uygulamanın içindeki yardımcı rakam uydurmaz: plan, sezon ve "şöyle olsaydı" hesaplarını yedi araç üzerinden bizim
hesap motorumuzdan alır, bir dil modeliyle (Claude API) çiftçinin diline çevirir. Ayar değişikliği önerilerini düğme olarak
gösterir; kullanıcı basmadan hiçbir şey değişmez. Dil modeli yanıt vermezse aynı hesaplardan hazır yanıt döner.

![Shann](docs/web/web-4-yardimci.png)

## Teknik yapı

| Katman | Klasör | Teknoloji |
|---|---|---|
| Veri ve analiz | `analiz/`, `data/`, `cikti/` | Python, pandas, LightGBM, FAO-56 toprak su dengesi |
| Analiz paneli | `app/` | Streamlit |
| API | `backend/` | Node.js, Express 5; imzalı oturum, istek sınırı, girdi doğrulama |
| Web arayüzü | `mobil/` | Çerçevesiz HTML, CSS, JavaScript; Vercel'de yayında |
| Mobil uygulama | `flutter_app/` | Flutter (Android) |
| Sunum | depo kökü | 15 sayfalık sunum (PDF ve PPTX) |
| Marka | `marka/`, `mobil/maskot/` | Logo ve maskot Shann |

**Veri kaynakları:** EPİAŞ Şeffaflık Platformu (saatlik piyasa takas fiyatı), EPDK Kurul Kararı 14461 (Resmî Gazete 4 Nisan 2026,
sayı 33214), Open-Meteo (Konya referans buharlaşma ve yağış), FAO Sulama ve Drenaj Yayını 56.

## Çalıştırma

```bash
# Analiz paneli (Python 3.12+)
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
streamlit run app/app.py           # http://localhost:8501
pytest                             # 34 test

# API ve web arayüzü (Node 20+)
cd backend && npm install
npm start                          # http://localhost:3000
npm run lint && npm test           # 15 test

# Ortak hesap kuralları
cd mobil && npm install && npm test   # 14 test

# Flutter uygulaması
cd flutter_app && flutter test     # 10 test
```

Giriş gösterim amaçlıdır: SMS gönderilmez, doğrulama kodu her zaman `123456`. Yardımcı için `ANTHROPIC_API_KEY` tanımlanır;
tanımlı değilse hazır yanıtlarla çalışır.

## Sırada ne var

EPİAŞ'tan her gün otomatik veri, gerçek SMS doğrulaması, hava ve üretim tahminiyle beslenen model, akıllı röle bağlantısı ve
bir tarlada toprak nemi ölçümüyle doğrulama.

## Ekip: Shannon

| | |
|---|---|
| **Cihan Umut Çolak** | Veri, fiyat tahmin modeli, araştırma ve sunum |
| **Batuhan Demir** | Sunucu, hesap motoru ve mobil uygulama |
| **Yakup Efe Çelebi** | Güvenlik ve web arayüzü |

Ek görseller: analiz panelinin ekranları `docs/ekran/` klasöründe, ilk sürümün raporu `docs/proje-raporu.pdf` dosyasındadır.
