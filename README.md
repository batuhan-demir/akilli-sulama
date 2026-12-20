# Akıllı Sulama Pompası

Sulama pompasına **doğru saati** ve **doğru miktarı** söyleyen karar destek paneli.
Çiftçinin elektrik faturasını düşürür, bitkiyi susuz bırakmaz, kök bölgesinin altına boşa sızan suyu azaltır.

KODROTA Hackathon 2026 · tema: Karasal Yaşam (SKA 15)

![Günlük plan](docs/ekran/1-gunluk-plan.png)

## Sorun

| | Rakam | Kaynak |
|---|---|---|
| Konya Kapalı Havzası'nda obruk | 739 | AFAD envanteri, Ağustos 2026 |
| Çumra–Karapınar yeraltı suyu | yılda 1.075 hm³ çekim, 619 hm³ yeniden dolum | Tarım ve Orman Bakanlığı SYGM |
| Burdur Gölü, 50 yılda | alanın %45'i, yaklaşık 20 m seviye | Prof. Dr. E. Koşun (DSİ ve uydu verisi) |
| Tarımsal sulama abonesi | 796.391 (2025) | Enerji Bakanlığı soru önergesi yanıtı |

Yeraltı suyu elektrikli pompalarla çekiliyor. Pompanın ne zaman ve ne kadar çalışacağına çoğu zaman alışkanlık karar veriyor.

## Ne yapıyor

1. **Günlük plan:** ertesi günün saatlik elektrik fiyatı bir gün önceden açıklanır. Panel pompanın çalışacağı en ucuz saatleri seçer.
2. **Tarife karşılaştırması:** aynı suyun sezonda kaça mal olduğunu, bugün geçerli resmî tarifeyle ve saatlik fiyatlı sözleşmeyle yan yana gösterir.
3. **Su bataryası:** havuz ve daha güçlü pompayla bütün pompalamayı ucuz saatlere sığdırmanın kazancını hesaplar.
4. **Su ve toprak:** bitkinin günlük su ihtiyacını toprak su dengesiyle (FAO-56) hesaplar, pompayı ihtiyaç kadar çalıştırmayı önerir.
5. **Sezon öncesi tahmin:** geçmiş yılların fiyatlarından gelecek sezonun ucuz saatlerini tahmin eder.
6. **Çiftçi mesajı:** günlük planı kısa bir SMS metnine çevirir (Claude ya da hazır şablon).

## Sonuçlar

75 kW pompa, günde 10 saat, sulama sezonu 15 Nisan – 30 Eylül.

| Bileşen | Sonuç | Dayanak |
|---|---|---|
| Üç zamanlı tarifede önce gece çalışma | Tek zamanlı tarifeye göre enerji bedelinde **%49** (2026: 295.814 → 152.298 TL) | Resmî tarife, 4 Nisan 2026 |
| Havuzla bütün pompalamayı geceye sığdırma | Tek zamanlıya göre **%62** (113.425 TL) | Resmî tarife |
| Saatlik fiyatlı sözleşmede en ucuz 10 saat | Aynı sözleşmede gece pompalamaya göre 2025'te 109.840 TL (**%30,5**), 2026'da 104.473 TL (**%42,0**) | EPİAŞ fiyatları, 2019–2026 |
| Saatlik sözleşme, düzenlenmiş tarifeye karşı | 2026'da gece tarifesinden **%5 ucuz** (144.099 karşısında 152.298 TL); 2025'te **2,1 katı** (250.557 karşısında 118.539 TL) | EPİAŞ ve resmî tarife; 2025 tarifesi ikincil kaynaktan |
| Saatlik sözleşme + havuz (6 saat) | 2025'te %39,1, 2026'da %51,1 | EPİAŞ fiyatları |
| Akıllı sulama, bitki stresi | Sezonda 20 stres günü → 0 | Toprak su dengesi modeli, 2020–2026 |
| Akıllı sulama, kök altına sızan su | 98 mm → 17 mm (**%83 az**) | Toprak su dengesi modeli |
| Akıllı sulama, kuyudan çekilen su | Yağışlı sezonlarda **%9,5 az**; kuru sezonlarda fark yok; ortalama %3,5 az | Toprak su dengesi modeli |
| Sezon öncesi tahmin modeli | 2026'da ulaşılabilir tasarrufun %92'si (model %38,5, günlük plan %42,0) | Hiç görülmemiş sezonda sınandı |
| Aynı model, basit kurala göre | "Geçen yılın profili" kuralını yalnız 0,7 puan geçiyor | Aynı sınav |

Dağıtım bedeli eklenince (saate göre değişmez) faturadaki oranlar düşer: üç zamanlı gece %26, havuzla %33.

![Sezon analizi](docs/ekran/2-sezon-analizi.png)
![Su ve toprak](docs/ekran/4-su-ve-toprak.png)
![Sezon öncesi tahmin](docs/ekran/5-sezon-oncesi-tahmin.png)

## Çalıştırma

Python 3.12 ve üstü gerekir (3.14 ile denendi). Bütün veri depoda, internet gerekmez.

```bash
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt

streamlit run app/app.py           # panel: http://localhost:8501
pytest                             # 34 otomatik test
```

Analizleri yeniden üretmek için (çıktılar `cikti/` klasörüne yazılır):

```bash
python analiz/elektrik_tasarrufu.py
python analiz/su_tasarrufu.py
python analiz/yillik_tahmin_v2.py
python analiz/on_analiz.py         # yalnız bu betik Open-Meteo'dan veri çeker
```

Çiftçi mesajını yapay zekâyla yazdırmak isteğe bağlıdır: `ant auth login` ile oturum açın ya da `ANTHROPIC_API_KEY`
ortam değişkenini tanımlayın. Tanımlı değilse panel hazır şablonu kullanır.

## Mobil uygulama, API ve yardımcı

**Canlı:** https://akilli-sulama-app.vercel.app (giriş kodu `123456`). Bilgisayarda web paneli, telefonda mobil görünüm açılır.

| Parça | Klasör | Ne yapar |
|---|---|---|
| API | `backend/` | Express 5. Telefonla giriş, günlük plan, sezon hesabı, model tahmini, yardımcı |
| Web arayüzü | `mobil/` | Aynı ekranlar tarayıcıda: geniş ekranda kenar çubuklu web paneli, dar ekranda telefon görünümü (`?frame=phone` telefon çerçevesini gösterir); API ile aynı adresten açılır |
| Flutter uygulaması | `flutter_app/` | Aynı ekranların Android uygulaması; her şeyi canlı API'den alır. `flutter analyze` temiz, 10 test |
| Ortak hesap | `mobil/logic.js` | Plan ve tarife kuralları; API ve web prototipi aynı dosyayı kullanır |

```bash
python analiz/export_mobile_data.py     # analizlerden API verisini üretir
cd backend && npm install
npm start                               # http://localhost:3000 (web prototipi de burada)
npm run lint && npm test
```

**Giriş gösterim amaçlıdır:** SMS gönderilmez, doğrulama kodu her zaman `123456`.

### Model nerede kullanılıyor

| Yer | Ne yapıyor | Ölçüm |
|---|---|---|
| Plan ekranı, "Sonraki günler" | PTF yalnız yarın için bellidir. LightGBM sonraki günlerin en ucuz saatlerini tahmin eder | 2026 sezonunda 10 saatin ortalama 8,2'si tuttu. Gece pompalamaya göre tasarruf: model %38,4; "bugünün ucuz saatlerini tekrarla" kuralı %33-35; fiyat bilinerek %42 |
| `GET /api/forecast` | Yayımlanan son fiyat gününden sonraki 7 gün için canlı tahmin | Gerçek fiyat henüz yok, ölçülemez |
| Sezon ekranı | Sezon başlamadan PTF sözleşmesinin beklenen kazancı | 2026: model %38,5, fiyat bilinerek %42,0, basit kural %37,8 |

### Yardımcı

Sağ alttaki düğme bir sohbet açar. Yardımcı (Claude) rakamları kendisi üretmez: plan, sezon, varsayım ve tahmin hesaplarını
araç olarak çağırır, sonucu çiftçinin diliyle anlatır. "Pompayı 110 kW yapsam?" gibi sorularda gerçekten yeniden hesaplar.
Ekran açma, gün açma ya da ayar değiştirme önerilerini düğme olarak gösterir; kullanıcı basmadan hiçbir şey değişmez.

- `ANTHROPIC_API_KEY` tanımlıysa yapay zekâ yanıt verir (denemelerde 2-8 saniye).
- Tanımlı değilse ya da çağrı başarısız olursa aynı hesaplardan hazır yanıt döner; cevabın altında hangisi olduğu yazar.
- Karşılama mesajı kişiye özeldir: çiftçinin kendi sezon rakamından en büyük kaybı söyler.

![Web paneli](docs/web/web-3-plan.png)
![Plan](docs/mobil/4-plan.png)
![Yardımcı](docs/mobil/5-yardimci.png)

## Veri hattı

| Adım | Bu projede |
|---|---|
| Veri | EPİAŞ Şeffaflık Platformu: saatlik piyasa takas fiyatı 2019–2026 (69.744 saat) ve kaynak bazında üretim; Open-Meteo: Konya günlük referans buharlaşma ve yağış; EPDK tarife tablosu |
| Temizlik | Tekrarlı saat denetimi, sezon filtresi, günlük ortalaması sıfır olan günlerin tahmin modelinden çıkarılması |
| Model | Doğrusal ağaçlı LightGBM, genişleyen pencere; FAO-56 toprak su dengesi simülasyonu |
| Yazılım | Streamlit paneli, altı sekme, dört tarife modu |
| LLM | Uygulama içi yardımcı: Claude, hesap motorunu araç olarak kullanır |

## Kaynaklar

- EPİAŞ Şeffaflık Platformu, piyasa takas fiyatı ve gerçek zamanlı üretim.
- EPDK Kurul Kararı 14461, Resmî Gazete 4 Nisan 2026, sayı 33214 (tarımsal faaliyetler, alçak gerilim tek terim).
- Open-Meteo arşiv verisi (referans buharlaşma, yağış).
- FAO Sulama ve Drenaj Yayını 56 (bitki su tüketimi yöntemi).
- AFAD obruk envanteri (basın, 11 Ağustos 2026).
- Tarım ve Orman Bakanlığı SYGM, Konya Havzası Yeraltı Suyu Tedbirler Programı Özeti.
- Burdur Gölü: Prof. Dr. E. Koşun, Akdeniz Üniversitesi (DHA, 21 Ekim 2025).

## Depo yapısı

```
app/        panel (app.py) ve yardımcı modüller: tarife, sonuç yükleyici, çiftçi mesajı
analiz/     analiz betikleri: elektrik tasarrufu, su dengesi, yıllık tahmin
cikti/      analiz çıktıları (CSV ve grafik)
data/       EPİAŞ verisi (aylık parquet)
docs/       ilk sürüm proje raporu ve ekran görüntüleri
tests/      otomatik testler
```

`docs/proje-raporu.pdf` ilk sürümün raporudur; güncel rakamlar bu sayfadadır.

## Ekip

Cihan (veri ve model), Batu (uygulama), Efe (güvenlik).
