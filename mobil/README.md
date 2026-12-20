# Web arayüzü

Derleme gerektirmeyen düz dosyalar: `index.html`, `styles.css`, `app.js`, `logic.js`, `data.js`, `icons.js`.

## Vercel

- Root Directory: `mobil`. Diğer ayarlar `vercel.json` içinden gelir.
- `/api` ve `/health` istekleri `api/index.mjs` işlevine gider; işlev `../backend` içindeki Express uygulamasını çalıştırır.
- Ortam değişkenleri: `TOKEN_SECRET` (oturum anahtarlarını imzalar) ve isteğe bağlı `ANTHROPIC_API_KEY`
  (yoksa yardımcı hazır yanıtlarla çalışır).
- Vercel, yazarı proje sahibi olmayan commit'lerin yayınını engeller; yayın için son commit proje sahibinden olmalı.
