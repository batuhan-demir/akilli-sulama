# 08 – Obruk önleyici akıllı sulama

**Sorun:** Konya Ovası gibi yerlerde yeraltı suyu elektrikli pompalarla aşırı çekiliyor. Su seviyesi düşüyor ve
obruklar oluşuyor. Sulama elektriği de çiftçinin en büyük giderlerinden biri.

**Çözüm:** (1) Pompayı ertesi günün en ucuz PTF saatlerine kaydırmak, (2) toprak nemine göre, bitkinin gerçek
ihtiyacı kadar (FAO-56) su çekmek.

**Çalıştırma:** `../../epias_bitirme/.venv/Scripts/python <betik>.py` (çıktılar `cikti/` klasöründe)

**Veri:** EPİAŞ PTF (ana proje önbelleği), Open-Meteo arşivi (Konya, günlük ET0 ve yağış).

**Varsayımlar:** 75 kW pompa, günde 10 saat, şeker pancarı Kc 0,35/1,20/0,70, killi-tınlı toprak
(TK 0,32 / SN 0,17), yağmurlama verimi %75, pompa verimi %50, 100 m kuyu, alışkanlıkta "%20 fazla sulama".

**Dikkat:**
- Tasarruf yalnızca enerji (PTF) bedeli üzerinden. Dağıtım bedeli ve vergiler saate göre değişmez.
- PTF'ye endeksli sözleşme yoksa saat tasarrufu PTF kadar olmaz (EPDK üç zamanlı tarifesinde gece ucuzdur).
- Yağmurlama sulamada öğlen buharlaşma kaybı yüksektir. Havuzda depolama veya damla sulama gerekir.

## Dosyalar
- `on_analiz.py`: 2025 PTF saat profili, pompa maliyet senaryoları, Konya su ihtiyacı
- `yillik_tahmin.py`, `yillik_tahmin_v2.py`: genişleyen pencereyle yıllık göreli PTF profil tahmini (2021-2025)
- `su_tasarrufu.py`: FAO-56 toprak su dengesi; takvimle sulama ile akıllı sulamanın karşılaştırması (2020-2025)
- `app/app.py`: demo web paneli. Çalıştırma: `../../epias_bitirme/.venv/Scripts/python -m streamlit run app/app.py` → http://localhost:8501
