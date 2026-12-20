# Sulama (Flutter)

Pompa saat planı uygulaması. Hesap yapmaz; her şeyi `backend/` içindeki REST API'den alır.

```bash
flutter pub get
flutter analyze
flutter test
flutter build apk --release --dart-define=API_BASE=http://<yerel-ip>:3000   # yerel sunucuya bağlamak için
```

- `API_BASE` verilmezse `lib/config.dart` içindeki varsayılan adres kullanılır.
- Çalışan sunucuya karşı uçtan uca deneme: `dart run tool/live_check.dart http://127.0.0.1:3000` (0555 000 00 09 numaralı deneme kullanıcısını yazar)
- Ekran görüntüsü almak için: `SULAMA_SHOTS=/bir/klasor flutter test test/app_flow_test.dart`
- Simge: `dart run flutter_launcher_icons` (`assets/logo.png`, `assets/logo-foreground.png`).

Klasörler: `lib/api` (istemci, modeller), `lib/state` (oturum), `lib/screens`, `lib/widgets`, `lib/theme.dart`.
