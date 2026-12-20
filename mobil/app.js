"use strict";

(function startApp() {
  const data = window.APP_DATA;
  const icons = window.APP_ICONS;
  const logic = window.AppLogic;
  const root = document.getElementById("app");

  const STORAGE_KEY = "sulama.v2";
  const DEFAULT_DAY = "2026-07-17";
  // Gösterim sürümü: SMS gönderilmez, bu kod her zaman geçerlidir.
  const DEMO_CODE = "123456";
  const PUMP_KW_CHOICES = [37, 55, 75, 90, 110];
  const PHONE_DIGITS = 11;
  const APK_PATH = "noria.apk";
  const APK_SIZE = "20 MB";
  const PUMP_HOUR_CHOICES = [6, 8, 10, 12];
  const QUESTION_COUNT = 4;
  const FORECAST_DAYS = 5;
  const AXIS_START = 12;
  const BAND_NAMES = { night: "gece", day: "gündüz", peak: "puant" };
  const HABIT_NAMES = { night: "gece", day: "gündüz", evening: "akşam" };
  const TARIFF_NAMES = {
    single: "EPDK tek zamanlı",
    three: "EPDK üç zamanlı",
    ptf: "PTF'ye endeksli sözleşme",
  };
  const THEMES = [
    ["system", "Sistem"],
    ["light", "Açık"],
    ["dark", "Koyu"],
  ];

  const state = {
    screen: "welcome",
    step: 0,
    dayIndex: Math.max(
      0,
      data.soil.findIndex((day) => day.date === DEFAULT_DAY),
    ),
    sheet: null,
    toast: null,
    error: null,
    theme: "dark",
    user: { phone: "", name: "", signedIn: false, token: "" },
    draft: { phone: "", code: "", name: "", question: "" },
    farm: { pumpKw: 75, pumpHours: 10, tariffType: "single", tariffKnown: true, habit: "night" },
    // Yardımcı yalnız sayfa API sunucusundan açıldığında çalışır.
    apiOnline: false,
    chat: { turns: [], suggestions: [], waiting: false, loaded: false },
  };

  // ---------------------------------------------------------------- durum
  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");

      if (saved) {
        Object.assign(state.farm, saved.farm);
        Object.assign(state.user, saved.user);
        state.theme = saved.theme || "dark";
        state.screen = saved.onboarded && state.user.signedIn ? "plan" : "welcome";
        state.draft.name = state.user.name;
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }

    const params = new URLSearchParams(location.search);

    // Ekran görüntüsü ve sunum için adresten durum verilebilir: ?screen=plan&tariff=ptf&habit=night&name=Ahmet
    if (params.has("screen")) {
      state.screen = params.get("screen");
    }

    if (params.has("step")) {
      state.step = Number(params.get("step"));
    }

    if (params.has("theme")) {
      state.theme = params.get("theme");
    }

    // Geniş ekranda sayfa web paneli olarak açılır; ?frame=phone telefon çerçevesini geri getirir.
    if (params.get("frame") === "phone") {
      document.documentElement.dataset.frame = "phone";
    }

    if (params.has("tariff")) {
      state.farm.tariffType = params.get("tariff");
    }

    if (params.has("habit")) {
      state.farm.habit = params.get("habit");
    }

    if (params.has("hours")) {
      state.farm.pumpHours = Number(params.get("hours"));
    }

    if (params.has("name")) {
      state.user.name = params.get("name");
      state.draft.name = state.user.name;
    }

    if (params.has("phone")) {
      state.draft.phone = params.get("phone");
      state.user.phone = logic.normalizePhone(state.draft.phone) || "";
    }

    if (params.has("day")) {
      const index = data.soil.findIndex((day) => day.date === params.get("day"));

      state.dayIndex = index >= 0 ? index : state.dayIndex;
    }
  }

  function saveState() {
    const onboarded = state.screen === "plan" || state.screen === "season";

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ farm: state.farm, user: state.user, theme: state.theme, onboarded }),
    );
  }

  function applyTheme() {
    document.documentElement.dataset.theme = state.theme;
  }

  // ---------------------------------------------------------------- sunucu
  async function api(method, path, body) {
    const response = await fetch(path, {
      method,
      headers: {
        "content-type": "application/json",
        ...(state.user.token ? { authorization: `Bearer ${state.user.token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload.error ? payload.error.message : "İstek başarısız");
    }

    return payload;
  }

  function publicFarm() {
    const { pumpKw, pumpHours, tariffType, habit } = state.farm;

    return { pumpKw, pumpHours, tariffType, habit };
  }

  async function syncProfile() {
    if (!state.apiOnline) {
      return;
    }

    try {
      if (!state.user.token) {
        const session = await api("POST", "/api/auth/verify", { phone: state.user.phone, code: DEMO_CODE });

        state.user.token = session.token;
      }

      const saved = await api("PUT", "/api/me", { name: state.user.name, farm: publicFarm() });

      state.user.token = saved.token || state.user.token;
      saveState();
    } catch {
      state.user.token = "";
    }
  }

  // ---------------------------------------------------------------- hesap
  function currentDay() {
    return data.soil[state.dayIndex];
  }

  function dailyPlan() {
    const { farm } = state;
    const prices = data.prices[currentDay().date];
    const hours = logic.planHours(farm.tariffType, farm.pumpHours, prices);
    const nowHours = logic.habitHours(farm.habit, farm.pumpHours);
    const planCost = logic.dailyCost(farm.tariffType, hours, farm.pumpKw, data.tariff, prices);
    const nowCost = logic.dailyCost(farm.tariffType, nowHours, farm.pumpKw, data.tariff, prices);
    const threeRateCost = logic.dailyCost(
      "three",
      logic.cheapestHours(farm.pumpHours),
      farm.pumpKw,
      data.tariff,
    );

    return { hours, nowHours, planCost, nowCost, threeRateCost, prices, saving: nowCost - planCost };
  }

  function decimal(value) {
    return value.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function whole(value) {
    return Math.round(value).toLocaleString("tr-TR");
  }

  function percent(value) {
    return `%${value.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`;
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
  }

  // ---------------------------------------------------------------- parçalar
  function nowrapRanges(hours) {
    return logic
      .hourRanges(hours)
      .map((range) => `<span class="nowrap">${logic.clock(range.start)}-${logic.clock(range.end)}</span>`)
      .join(" ve ");
  }

  function icon(name) {
    return `<svg class="icon" viewBox="0 0 256 256" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
  }

  function hourLabel(hour, tariffType, prices) {
    if (tariffType === "ptf") {
      return `${logic.clock(hour)}, PTF ${whole(prices[hour])} TL/MWh`;
    }

    const band = tariffType === "single" ? "tek zamanlı" : BAND_NAMES[logic.bandOf(hour)];

    return `${logic.clock(hour)}, ${band}, ${decimal(logic.hourlyRates(tariffType, data.tariff)[hour])} TL/kWh`;
  }

  function hourStrip(selectedHours, tariffType, prices, reveal) {
    const selected = new Set(selectedHours);
    const rates = logic.hourlyRates(tariffType, data.tariff, prices);
    const highest = Math.max(...rates) || 1;
    const order = Array.from({ length: 24 }, (_, index) => (AXIS_START + index) % 24);
    let revealIndex = 0;

    const bars = order
      .map((hour) => {
        const isOn = selected.has(hour);
        const label = `${hourLabel(hour, tariffType, prices)}${isOn ? ", sulama saati" : ""}`;
        const delay = isOn ? revealIndex++ : 0;

        return `<button class="bar${isOn ? " on" : ""}" style="--h:${Math.round((rates[hour] / highest) * 100)}%;--i:${delay}"
          data-action="readout" data-label="${label}" aria-label="${label}"></button>`;
      })
      .join("");

    const rows = order
      .map(
        (hour) =>
          `<li>${hourLabel(hour, tariffType, prices)}${selected.has(hour) ? ", sulama saati" : ""}</li>`,
      )
      .join("");

    return `<div class="chart">
      <div class="hours${reveal ? " reveal" : ""}" role="group" aria-label="Saatlik elektrik fiyatı ve sulama saatleri">${bars}</div>
      <div class="hours-axis" aria-hidden="true"><span>12:00</span><span>18:00</span><span>00:00</span><span>06:00</span></div>
      <p class="hours-readout" id="readout">Renkli sütunlar sulama saatleri. Sütuna dokunun.</p>
      <ul class="sr-only">${rows}</ul></div>`;
  }

  function assistantButton() {
    return state.apiOnline && state.user.token
      ? `<button class="fab" data-action="openAssistant" aria-label="Shann'a sor"><img class="fab-face" src="maskot/shann-merhaba.webp" alt="" /><span class="fab-text">Shann'a sor</span></button>`
      : "";
  }

  function tabs() {
    const items = [
      ["plan", "calendar-check", "Plan"],
      ["season", "chart-bar", "Sezon"],
    ];

    return `${assistantButton()}<nav class="tabs" aria-label="Ana gezinme"><p class="brand nav-brand"><img class="brand-mark" src="logo.svg" alt="" /> Noria</p>${items
      .map(
        ([screen, iconName, label]) =>
          `<button class="tab" data-action="go" data-screen="${screen}" ${state.screen === screen ? 'aria-current="page"' : ""}>${icon(iconName)}${label}</button>`,
      )
      .join(
        "",
      )}<p class="nav-user">${escapeHtml(state.user.name || "Misafir")}<br /><small>${TARIFF_NAMES[state.farm.tariffType]}</small></p></nav>`;
  }

  function errorLine() {
    return state.error ? `<p class="error" role="alert">${state.error}</p>` : "";
  }

  // ---------------------------------------------------------------- açılış ve giriş
  function welcomeScreen() {
    const prices = data.prices[DEFAULT_DAY];
    const hours = logic.planHours("ptf", 10, prices);

    return `
      <main class="screen welcome">
        <p class="brand"><img class="brand-mark" src="logo.svg" alt="" /> Noria</p>
        <h1>Ne zaman sulayacağınızı biz söyleyelim.</h1>
        <p class="lead">EPİAŞ yarının saatlik elektrik fiyatını (PTF) bugünden açıklar. En ucuz saatleri seçer, size tek mesajla bildiririz.</p>
        <div class="shann-row"><img class="shann breathing" src="maskot/shann-merhaba.webp" alt="" /><p class="shann-says">Merhaba, ben Shann. Sulamanın en ucuz saatlerini ben bulurum.</p></div>
        <section class="card">
          ${hourStrip(hours, "ptf", prices, true)}
          <p class="demo-line">Yarın sulama: ${logic.rangesText(hours)}</p>
          <p class="note">${logic.formatDay(DEFAULT_DAY)} PTF'si, en ucuz 10 saat.</p>
        </section>
        <div class="spacer"></div>
        <button class="button" data-action="start">Başlayalım</button>
        <a class="button text apk-link" href="${APK_PATH}" download>${icon("android-logo")} Android uygulamasını indir</a>
      </main>`;
  }

  function phoneScreen() {
    return `
      <main class="screen sign-in">
        <p class="brand"><img class="brand-mark" src="logo.svg" alt="" /> Noria</p>
        <h1>Telefon numaranızla girin.</h1>
        <p class="lead">Günlük plan mesajını bu numaraya göndeririz.</p>
        <label class="field">
          <span class="field-label">Cep telefonu</span>
          <input class="input" id="phone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="14" placeholder="05XX XXX XX XX"
            data-draft="phone" value="${escapeHtml(state.draft.phone)}" />
          <span class="note">Yalnız doğrulama ve plan mesajı için kullanılır.</span>
        </label>
        ${errorLine()}
        <div class="spacer"></div>
        <div class="footer-actions">
          <button class="button quiet" data-action="backToWelcome">Geri</button>
          <button class="button" data-action="sendCode">Kod gönder</button>
        </div>
      </main>`;
  }

  function codeScreen() {
    return `
      <main class="screen sign-in">
        <p class="brand"><img class="brand-mark" src="logo.svg" alt="" /> Noria</p>
        <h1>Size gelen kodu yazın.</h1>
        <p class="lead">${logic.formatPhone(state.user.phone)} numarasına 6 haneli kod gönderdik.</p>
        <label class="field">
          <span class="field-label">Doğrulama kodu</span>
          <input class="input code" id="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6"
            data-draft="code" value="${escapeHtml(state.draft.code)}" />
          <span class="note">Gösterim sürümü: SMS gönderilmez, kod her zaman ${DEMO_CODE}.</span>
        </label>
        ${errorLine()}
        <div class="spacer"></div>
        <div class="footer-actions">
          <button class="button quiet" data-action="backToPhone">Geri</button>
          <button class="button" data-action="verifyCode">Doğrula</button>
        </div>
      </main>`;
  }

  // ---------------------------------------------------------------- sorular
  function chipRow(choices, current, field, unit) {
    return `<div class="chips">${choices
      .map(
        (value) =>
          `<button class="chip" data-action="set" data-field="${field}" data-value="${value}" aria-pressed="${value === current}" aria-label="${value} ${unit}">${value}</button>`,
      )
      .join("")}</div>`;
  }

  function optionCard(field, value, title, detail, current) {
    return `<button class="option" data-action="set" data-field="${field}" data-value="${value}" aria-pressed="${value === current}">
      <strong>${title}</strong><span>${detail}</span></button>`;
  }

  function tariffReply() {
    const { tariffType } = state.farm;

    if (tariffType === "ptf") {
      return "PTF her saat değişir. EPİAŞ yarının fiyatını bir gün önceden açıklar; planı o fiyattan çıkarırız.";
    }

    if (tariffType === "three") {
      return `EPDK tarifesinde gece ${decimal(data.tariff.night)} TL, puantta ${decimal(data.tariff.peak)} TL. Saat seçimi faturanızı değiştirir.`;
    }

    return `Tek zamanlıda her saat ${decimal(data.tariff.single)} TL. Üç zamanlıda gece ${decimal(data.tariff.night)} TL.`;
  }

  function questionStep() {
    const { farm } = state;

    if (state.step === 0) {
      return `
        <h1>Size nasıl hitap edelim?</h1>
        <label class="field">
          <span class="field-label">Adınız</span>
          <input class="input" id="name" type="text" autocomplete="given-name" maxlength="24" data-draft="name"
            value="${escapeHtml(state.draft.name)}" />
        </label>
        ${errorLine()}`;
    }

    if (state.step === 1) {
      return `
        <h1>Pompanız kaç kilovat?</h1>
        ${chipRow(PUMP_KW_CHOICES, farm.pumpKw, "pumpKw", "kilovat")}
        <p class="field-label">Günde kaç saat çalışıyor?</p>
        ${chipRow(PUMP_HOUR_CHOICES, farm.pumpHours, "pumpHours", "saat")}
        <p class="reply">${farm.pumpKw} kW pompa ${farm.pumpHours} saatte ${whole(farm.pumpKw * farm.pumpHours)} kWh elektrik harcar.</p>`;
    }

    if (state.step === 2) {
      const choice = farm.tariffKnown ? farm.tariffType : "unknown";

      return `
        <h1>Hangi tarifedesiniz?</h1>
        ${optionCard("tariff", "single", "EPDK tek zamanlı", "Günün her saati aynı fiyat", choice)}
        ${optionCard("tariff", "three", "EPDK üç zamanlı", "Gündüz, puant ve gece ayrı fiyat", choice)}
        ${optionCard("tariff", "ptf", "PTF'ye endeksli sözleşme", "EPİAŞ saatlik piyasa fiyatı", choice)}
        ${optionCard("tariff", "unknown", "Bilmiyorum", "Tek zamanlı sayarız, sonra değiştirirsiniz", choice)}
        <p class="reply">${tariffReply()}</p>`;
    }

    return `
      <h1>Şimdi ne zaman suluyorsunuz?</h1>
      ${optionCard("habit", "night", "Gece", "22:00'den sonra", farm.habit)}
      ${optionCard("habit", "day", "Gündüz", "08:00'den sonra", farm.habit)}
      ${optionCard("habit", "evening", "Akşam", "14:00'ten sonra", farm.habit)}
      <p class="reply">Bu saatlerde günlük elektrik ${logic.formatLira(dailyPlan().nowCost)} tutuyor.</p>`;
  }

  function questionsScreen() {
    const progress = Array.from(
      { length: QUESTION_COUNT },
      (_, index) => `<i class="${index <= state.step ? "done" : ""}"></i>`,
    ).join("");

    return `
      <main class="screen questions">
        <div class="progress" role="img" aria-label="Soru ${state.step + 1}, toplam ${QUESTION_COUNT}">${progress}</div>
        <p class="note">Soru ${state.step + 1} / ${QUESTION_COUNT}</p>
        ${questionStep()}
        <div class="spacer"></div>
        <div class="footer-actions">
          <button class="button quiet" data-action="back" ${state.step === 0 ? "disabled" : ""}>Geri</button>
          <button class="button" data-action="next">${state.step === QUESTION_COUNT - 1 ? "Planımı göster" : "Devam"}</button>
        </div>
      </main>`;
  }

  // ---------------------------------------------------------------- plan
  function heroBlock(plan) {
    const { farm } = state;

    if (farm.tariffType === "single") {
      return `
        <section class="hero">
          <p class="statement">Tek zamanlı tarifede saat fark etmiyor.</p>
          <p>Günlük elektrik ${logic.formatLira(plan.planCost)}. EPDK üç zamanlı tarifede aynı su 22:00'den başlayarak ${logic.formatLira(plan.threeRateCost)} tutar.</p>
          <button class="button" data-action="go" data-screen="season">Sezon hesabını gör</button>
        </section>`;
    }

    let detail = `${farm.pumpHours} saat, tamamı gece diliminde.`;

    if (farm.tariffType === "ptf") {
      detail = `EPİAŞ'ın açıkladığı PTF'ye göre günün en ucuz ${farm.pumpHours} saati.`;
    } else if (farm.pumpHours > logic.BAND_HOURS.night) {
      detail = `${farm.pumpHours} saat. Önce gece dilimi, kalan ${farm.pumpHours - logic.BAND_HOURS.night} saat sabah.`;
    }

    return `
      <section class="hero">
        <p class="statement">${nowrapRanges(plan.hours)} arasında sulayın.</p>
        <p>${detail}</p>
      </section>`;
  }

  function moneyCard(plan) {
    const { farm } = state;

    if (farm.tariffType === "single") {
      return "";
    }

    const second =
      plan.saving >= 1
        ? `<div><strong>${logic.formatLira(plan.saving)}</strong><span>${HABIT_NAMES[farm.habit]} saatlerinize göre az</span></div>`
        : `<div><strong>Hazırsınız</strong><span>zaten en ucuz saatlerdesiniz</span></div>`;

    return `
      <section class="card">
        <div class="money">
          <div><strong>${logic.formatLira(plan.planCost)}</strong><span>bu planla günlük elektrik</span></div>
          ${second}
        </div>
      </section>`;
  }

  function forecastCard() {
    const { farm } = state;

    if (farm.tariffType !== "ptf") {
      return "";
    }

    const rows = data.soil
      .slice(state.dayIndex + 1, state.dayIndex + 1 + FORECAST_DAYS)
      .filter((day) => data.forecastRanking[day.date])
      .map((day) => {
        const predicted = data.forecastRanking[day.date].slice(0, farm.pumpHours);
        const actual = logic.cheapestMarketHours(data.prices[day.date], farm.pumpHours);

        return `<li><span class="forecast-day">${logic.formatDayShort(day.date)}</span>
          <span class="forecast-hours">${logic.rangesText(predicted)}</span>
          <span class="forecast-hit">${logic.overlapCount(predicted, actual)}/${farm.pumpHours}</span></li>`;
      })
      .join("");

    if (!rows) {
      return "";
    }

    return `
      <section class="card">
        <p class="card-title">${icon("chart-line-up")} Sonraki günler: model tahmini</p>
        <p class="note">Yarından sonrası için PTF henüz açıklanmadı. LightGBM modeli, önceki yılların fiyatlarından en ucuz saatleri tahmin eder.</p>
        <ul class="forecast">${rows}</ul>
        <p class="note">Sağdaki sayı, geçmiş veride tahminin tuttuğu saat. Sezon ortalaması ${farm.pumpHours} saatte ${logic.meanForecastOverlap(data.forecastRanking, data.prices, farm.pumpHours).toLocaleString("tr-TR", { maximumFractionDigits: 1 })}.</p>
      </section>`;
  }

  function soilCard(day) {
    const remaining = Math.max(0, Math.min(100, Math.round((1 - day.deficitMm / day.thresholdMm) * 100)));
    let status = "Toprakta su yeterli";
    let detail = "Bu sezon için başka sulama görünmüyor.";

    if (day.irrigate) {
      status = "Bugün sulama günü";
      detail = `Toprağa ${Math.round(day.irrigationMm)} mm su gerekiyor.`;
    } else if (day.daysToNext !== null) {
      detail = `Sıradaki sulama ${day.daysToNext} gün sonra.`;
    }

    const rain = day.rainMm >= 1 ? ` Bugünkü ${Math.round(day.rainMm)} mm yağış hesaba katıldı.` : "";
    const meter = day.irrigate
      ? ""
      : `<div class="meter" role="img" aria-label="Sulama eşiğine kalan pay yüzde ${remaining}"><i style="--w:${remaining}%"></i></div>
         <p class="note">Sulama eşiğine kalan pay: %${remaining}</p>`;

    return `
      <section class="card">
        <p class="card-title">${icon("drop")} Tarla</p>
        <p class="soil-status">${status}</p>
        <p>${detail}${rain}</p>
        ${meter}
        <p class="note">Örnek parsel. Konya, şeker pancarı; FAO-56 toprak su dengesi modelinin tahmini.</p>
      </section>`;
  }

  function messageCard(plan, day) {
    const text = logic.farmerMessage({
      isoDate: day.date,
      hours: plan.hours,
      savingTl: state.farm.tariffType === "single" ? 0 : plan.saving,
      irrigate: day.irrigate,
    });

    return `
      <section class="card">
        <p class="card-title">${icon("moon-stars")} Size gidecek mesaj</p>
        <p class="message" id="message">${text}</p>
        <button class="button quiet" data-action="copy">${icon("copy")} Mesajı kopyala</button>
        <p class="note">Hazır şablon. Sorularınız için sağ alttaki düğmeden Shann'a yazın.</p>
      </section>`;
  }

  function planScreen() {
    const plan = dailyPlan();
    const day = currentDay();
    const greeting = state.user.name ? `Merhaba, ${escapeHtml(state.user.name)}` : "Merhaba";

    return `
      <main class="screen plan">
        <div class="greeting-row">
          <div><h1 class="greeting">${greeting}</h1><p class="note">${TARIFF_NAMES[state.farm.tariffType]}, ${state.farm.pumpKw} kW</p></div>
          <button class="icon-button" data-action="sheet" data-sheet="settings" aria-label="Ayarlar">${icon("sliders-horizontal")}</button>
        </div>
        <div class="day-row">
          <button class="icon-button" data-action="day" data-step="-1" aria-label="Önceki gün" ${state.dayIndex === 0 ? "disabled" : ""}>${icon("caret-left")}</button>
          <div class="day-label"><strong>${logic.formatDay(day.date)}</strong><span>gösterim günü</span></div>
          <button class="icon-button" data-action="day" data-step="1" aria-label="Sonraki gün" ${state.dayIndex === data.soil.length - 1 ? "disabled" : ""}>${icon("caret-right")}</button>
        </div>
        <div class="col">
          ${heroBlock(plan)}
          ${moneyCard(plan)}
          <section class="card">${hourStrip(plan.hours, state.farm.tariffType, plan.prices, false)}</section>
        </div>
        <div class="col">
          ${forecastCard()}
          ${soilCard(day)}
          ${messageCard(plan, day)}
        </div>
      </main>
      ${tabs()}`;
  }

  // ---------------------------------------------------------------- sezon
  function seasonTakeaway(options, currentKey) {
    const current = options.find((option) => option.key === currentKey);
    const sameGroup = options.filter(
      (option) => option.group === current.group && !option.key.toLowerCase().includes("pond"),
    );
    const bestInGroup = sameGroup.reduce((a, b) => (b.cost < a.cost ? b : a));

    if (current.cost - bestInGroup.cost <= 1) {
      return "Tarifenizde zaten en ucuz saatlerdesiniz.";
    }

    if (current.group === "ptf") {
      return `PTF sözleşmenizde en ucuz saatlere geçerseniz sezonda ${logic.formatLira(current.cost - bestInGroup.cost)} az ödersiniz.`;
    }

    const nightFirst = options.find((option) => option.key === "nightFirst");

    return `EPDK üç zamanlı tarifede gece sularsanız sezonda ${logic.formatLira(current.cost - nightFirst.cost)} az ödersiniz.`;
  }

  function seasonScreen() {
    const { farm } = state;
    const { options, currentKey } = logic.seasonOptions(farm, data.tariff, data.seasonDays, data.prices);
    const highest = Math.max(...options.map((option) => option.cost));
    const best = options.reduce((a, b) => (b.cost < a.cost ? b : a));
    const pondText = logic.pondNote(options, farm);
    const previous = data.previousSeason;
    const backtest = data.forecastBacktest;

    const rows = options
      .map((option) => {
        const flags = [
          option.key === currentKey ? "Şimdi buradasınız" : "",
          option.key === best.key ? "En ucuz" : "",
        ]
          .filter(Boolean)
          .join(", ");

        return `
          <div class="option-row${option.key === best.key ? " best" : ""}">
            <div class="option-head"><span>${option.label}</span><strong>${logic.formatLira(option.cost)}</strong></div>
            <div class="option-bar" style="--w:${Math.round((option.cost / highest) * 100)}%"></div>
            ${flags ? `<span class="flag">${flags}</span>` : ""}
          </div>`;
      })
      .join("");

    const pondNote = pondText ? `<p>${pondText}</p>` : "";

    return `
      <main class="screen season">
        <h1>Aynı su, sezonda kaça mal olur?</h1>
        <p class="note">${farm.pumpKw} kW pompa, günde ${farm.pumpHours} saat, ${data.seasonDays} gün. ${data.season} sezonu, yalnız enerji bedeli, vergiler hariç.</p>
        <div class="col">
        <section class="card options">${rows}</section>
        <div class="shann-row"><img class="shann" src="maskot/shann-isaret.webp" alt="" /><p class="takeaway">${seasonTakeaway(options, currentKey)}</p></div>
        ${pondNote}
        </div>
        <div class="col">
        <section class="card">
          <p class="card-title">${icon("info")} PTF sözleşmesi her yıl kazandırmıyor</p>
          <p>${previous.year} sezonunda en ucuz saatlerle PTF ${logic.formatLira(previous.marketSmartTl)}, EPDK gece tarifesi ${logic.formatLira(previous.regulatedNightTl)} tuttu (75 kW, 10 saat). Tedarikçi payı bu hesapta yok.</p>
        </section>
        <section class="card">
          <p class="card-title">${icon("chart-line-up")} Sezon öncesi tahmin modeli</p>
          <div class="money three">
            <div><strong>${percent(backtest.model)}</strong><span>model, bir yıl önceden</span></div>
            <div><strong>${percent(backtest.knownPrice)}</strong><span>fiyat bilinerek</span></div>
            <div><strong>${percent(backtest.lastYearRule)}</strong><span>geçen yılın profili</span></div>
          </div>
          <p class="note">PTF sözleşmesinde gece sulamaya göre ${data.season} tasarrufu. Model (LightGBM) yalnız önceki yılların verisiyle eğitildi; basit kuralı az farkla geçiyor.</p>
        </section>
        <button class="link-row" data-action="sheet" data-sheet="coop">${icon("users-three")}<span><strong>Kooperatif sırası</strong><small>Çok pompayı trafo sınırına göre sıraya koyar</small></span>${icon("caret-right")}</button>
        <button class="link-row" data-action="sheet" data-sheet="method">${icon("info")}<span><strong>Nasıl hesapladık</strong><small>Kaynaklar ve sınırlar</small></span>${icon("caret-right")}</button>
      </div>
      </main>
      ${tabs()}`;
  }

  // ---------------------------------------------------------------- bilgisayar görünümü
  const wideScreen = window.matchMedia("(min-width: 960px)");

  function isDesk() {
    return wideScreen.matches && document.documentElement.dataset.frame !== "phone";
  }

  function deskShell(content) {
    const links = [
      ["plan", "Günlük plan"],
      ["season", "Sezon hesabı"],
    ]
      .map(
        ([screen, label]) =>
          `<button class="desk-link" data-action="go" data-screen="${screen}" ${state.screen === screen ? 'aria-current="page"' : ""}>${label}</button>`,
      )
      .join("");

    return `
      <div class="desk">
        <header class="desk-bar">
          <p class="brand"><img class="brand-mark" src="logo.svg" alt="" /> Noria</p>
          <nav class="desk-nav" aria-label="Ana gezinme">${links}</nav>
          <div class="desk-user">
            <span><strong>${escapeHtml(state.user.name || "Misafir")}</strong>${TARIFF_NAMES[state.farm.tariffType]}, ${state.farm.pumpKw} kW</span>
            <button class="icon-button" data-action="sheet" data-sheet="settings" aria-label="Ayarlar">${icon("sliders-horizontal")}</button>
          </div>
        </header>
        <main class="desk-main">${content}</main>
        ${assistantButton()}
      </div>`;
  }

  function deskWelcome() {
    const prices = data.prices[DEFAULT_DAY];
    const farm = { pumpKw: 75, pumpHours: 10, habit: "evening", tariffType: "single" };
    const hours = logic.planHours("ptf", farm.pumpHours, prices);
    const planCost = logic.dailyCost("ptf", hours, farm.pumpKw, data.tariff, prices);
    const eveningCost = logic.dailyCost(
      "ptf",
      logic.habitHours("evening", farm.pumpHours),
      farm.pumpKw,
      data.tariff,
      prices,
    );
    const { options } = logic.seasonOptions(farm, data.tariff, data.seasonDays, data.prices);
    const cost = Object.fromEntries(options.map((option) => [option.key, option.cost]));
    const overlap = logic.meanForecastOverlap(data.forecastRanking, data.prices, farm.pumpHours);

    return `
      <div class="land">
        <header class="land-bar">
          <p class="brand"><img class="brand-mark" src="logo.svg" alt="" /> Noria</p>
          <button class="button quiet small" data-action="start">Giriş yap</button>
        </header>
        <section class="land-hero">
          <div class="land-copy">
            <h1>Sulamanın <em>asistanı.</em></h1>
            <p class="lead">Noria elektriğin en ucuz saatlerini ve tarlanın su ihtiyacını hesaplar; ne zaman sulayacağınızı tek mesajla söyler.</p>
            <div class="land-actions">
              <button class="button" data-action="start">Başlayalım</button>
              <button class="button quiet" data-action="sheet" data-sheet="method">Nasıl hesapladık</button>
            </div>
            <a class="apk-link" href="${APK_PATH}" download>${icon("android-logo")} Android uygulamasını indir <small>APK, ${APK_SIZE}</small></a>
          </div>
          <div class="land-visual">
            <div class="land-shann"><img class="breathing shann" src="maskot/shann-merhaba.webp" alt="" /><p class="bubble-says">Merhaba, ben Shann.</p></div>
            <div class="land-card">
              <p class="note">${logic.formatDay(DEFAULT_DAY)}, EPİAŞ'ın açıkladığı PTF</p>
              <p class="statement"><em>${nowrapRanges(hours)}</em> arasında sulayın.</p>
              ${hourStrip(hours, "ptf", prices, true)}
            </div>
          </div>
        </section>
        <section class="land-facts figures">
          ${figure(`${logic.formatDay(DEFAULT_DAY)}: akşam ${logic.formatLira(eveningCost)} yerine`, logic.formatLira(planCost), true)}
          ${figure(`Sezonda EPDK tek zamanlı ${logic.formatLira(cost.single)} yerine üç zamanlı gece`, logic.formatLira(cost.nightFirst))}
          ${figure("Modelin tuttuğu ucuz saat, 2026 sezonu ortalaması", `10 saatte ${overlap.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`)}
        </section>
      </div>`;
  }

  function deskAuth(inner) {
    const lines = {
      phone: ["merhaba", "Önce sizi tanıyalım."],
      code: ["isaret", `Gösterim kodu ${DEMO_CODE}.`],
      questions: [
        ["merhaba", "Size nasıl hitap edeyim?"],
        ["dusunuyor", "Pompanızı tanıyayım."],
        ["dusunuyor", "Hesap tarifenize göre değişir."],
        ["sevincli", "Son soru, sonra planınız hazır."],
      ][state.step] || ["merhaba", ""],
    };
    const [pose, line] = lines[state.screen];

    return `
      <div class="auth">
        <aside class="auth-side">
          <p class="brand"><img class="brand-mark" src="logo.svg" alt="" /> Noria</p>
          <div class="auth-pitch">
            <h2>Sulamanın <em>asistanı.</em></h2>
            <p>Elektriğin en ucuz saatlerini ve tarlanın su ihtiyacını hesaplar; ne zaman sulayacağınızı söyler.</p>
          </div>
          <div class="auth-shann"><img class="shann breathing" src="maskot/shann-${pose}.webp" alt="" /><p class="bubble-says">${line}</p></div>
        </aside>
        <div class="auth-main">${inner}</div>
      </div>`;
  }

  function figure(label, value, strong) {
    return `<div class="figure${strong ? " strong" : ""}"><span>${label}</span><strong>${value}</strong></div>`;
  }

  function deskChart(plan) {
    const { farm } = state;
    const order = Array.from({ length: 24 }, (_, index) => (AXIS_START + index) % 24);
    const rates = logic.hourlyRates(farm.tariffType, data.tariff, plan.prices);
    const highest = Math.max(...rates) || 1;
    const planned = new Set(plan.hours);
    const current = new Set(plan.nowHours);
    const unit = farm.tariffType === "ptf" ? "TL/MWh" : "TL/kWh";
    const scale = (share) =>
      farm.tariffType === "ptf" ? whole(highest * share * 1000) : decimal(highest * share);
    const bars = order
      .map((hour) => {
        const label = `${hourLabel(hour, farm.tariffType, plan.prices)}${planned.has(hour) ? ", sulama saati" : ""}`;

        return `<button class="dbar${planned.has(hour) ? " on" : ""}" style="--h:${Math.round((rates[hour] / highest) * 100)}%"
          data-action="readout" data-label="${label}" aria-label="${label}"></button>`;
      })
      .join("");
    const cells = (selected, className) =>
      order.map((hour) => `<i class="${selected.has(hour) ? className : ""}"></i>`).join("");
    const hourMarks = order
      .map((hour, index) => `<span>${index % 2 === 0 ? String(hour).padStart(2, "0") : ""}</span>`)
      .join("");

    return `
      <section class="desk-block">
        <h2 class="desk-title">Saatlik fiyat ve sulama saatleri <small>${unit}</small></h2>
        <div class="dchart" role="group" aria-label="Saatlik elektrik fiyatı ve sulama saatleri">
          <div class="dchart-y" aria-hidden="true"><span>${scale(1)}</span><span>${scale(0.5)}</span><span>0</span></div>
          <div class="dchart-bars">${bars}</div>
          <span class="dchart-label">Saat</span><div class="dchart-row marks" aria-hidden="true">${hourMarks}</div>
          <span class="dchart-label">Plan</span><div class="dchart-row" aria-hidden="true">${cells(planned, "on")}</div>
          <span class="dchart-label">Şimdi</span><div class="dchart-row" aria-hidden="true">${cells(current, "now")}</div>
        </div>
        <p class="hours-readout" id="readout">Renkli sütunlar ve "Plan" satırı önerilen sulama saatleri; "Şimdi" satırı bugünkü alışkanlığınız. Sütuna tıklayın.</p>
      </section>`;
  }

  function deskWeek() {
    const { farm } = state;
    const rows = data.soil
      .slice(state.dayIndex, state.dayIndex + 6)
      .map((day, offset) => {
        const prices = data.prices[day.date];
        const actual = logic.planHours(farm.tariffType, farm.pumpHours, prices);
        let source = "EPDK tarifesi";
        let hours = actual;
        let hit = "kesin";

        if (farm.tariffType === "ptf") {
          source = offset === 0 ? "EPİAŞ, açıklanan PTF" : "Model tahmini";

          if (offset > 0 && data.forecastRanking[day.date]) {
            hours = data.forecastRanking[day.date].slice(0, farm.pumpHours);
            hit = `${logic.overlapCount(hours, actual)}/${farm.pumpHours}`;
          }
        }

        let field = "Su yeterli";

        if (day.irrigate) {
          field = "Sulama günü";
        } else if (day.daysToNext !== null) {
          field = `${day.daysToNext} gün sonra`;
        }

        return `<tr class="${offset === 0 ? "current" : ""}" data-action="gotoDay" data-index="${state.dayIndex + offset}">
          <th scope="row">${logic.formatDayShort(day.date)}</th><td>${source}</td><td class="num">${logic.rangesText(hours)}</td>
          <td class="num">${hit}</td><td>${field}</td></tr>`;
      })
      .join("");

    return `
      <section class="desk-block">
        <h2 class="desk-title">Önümüzdeki günler</h2>
        <table class="dtable">
          <thead><tr><th>Gün</th><th>Fiyat kaynağı</th><th>Sulama saatleri</th><th>İsabet</th><th>Tarla</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <p class="note">${
          farm.tariffType === "ptf"
            ? `Yarından sonrası için PTF açıklanmadığından saatleri LightGBM modeli tahmin eder. İsabet, geçmiş veride tutan saat sayısıdır; sezon ortalaması ${farm.pumpHours} saatte ${logic.meanForecastOverlap(data.forecastRanking, data.prices, farm.pumpHours).toLocaleString("tr-TR", { maximumFractionDigits: 1 })}.`
            : "EPDK tarifesinde saat dilimleri her gün aynıdır. Satıra tıklayınca o gün açılır."
        }</p>
      </section>`;
  }

  function deskPlan() {
    const plan = dailyPlan();
    const day = currentDay();
    const { farm } = state;
    const single = farm.tariffType === "single";
    const statement = single
      ? "Tek zamanlı tarifede saat fark etmiyor."
      : `<em>${nowrapRanges(plan.hours)}</em> arasında sulayın.`;
    const figures = single
      ? [
          figure("Günlük elektrik", logic.formatLira(plan.planCost)),
          figure("EPDK üç zamanlıda aynı su", logic.formatLira(plan.threeRateCost), true),
          figure("Günlük fark", logic.formatLira(plan.planCost - plan.threeRateCost)),
          figure("Günlük tüketim", `${whole(farm.pumpKw * farm.pumpHours)} kWh`),
        ]
      : [
          figure("Bu planla günlük elektrik", logic.formatLira(plan.planCost), true),
          figure(`Şimdiki (${HABIT_NAMES[farm.habit]}) saatlerinizle`, logic.formatLira(plan.nowCost)),
          figure("Günlük fark", plan.saving >= 1 ? logic.formatLira(plan.saving) : "Fark yok"),
          figure("Günlük tüketim", `${whole(farm.pumpKw * farm.pumpHours)} kWh`),
        ];
    const remaining = Math.max(0, Math.min(100, Math.round((1 - day.deficitMm / day.thresholdMm) * 100)));
    let fieldDetail = "Bu sezon için başka sulama görünmüyor.";

    if (day.irrigate) {
      fieldDetail = `Toprağa ${Math.round(day.irrigationMm)} mm su gerekiyor.`;
    } else if (day.daysToNext !== null) {
      fieldDetail = `Sıradaki sulama ${day.daysToNext} gün sonra. Sulama eşiğine kalan pay %${remaining}.`;
    }

    const message = logic.farmerMessage({
      isoDate: day.date,
      hours: plan.hours,
      savingTl: single ? 0 : plan.saving,
      irrigate: day.irrigate,
    });

    return deskShell(`
      <div class="desk-head">
        <div class="desk-date">
          <button class="icon-button" data-action="day" data-step="-1" aria-label="Önceki gün" ${state.dayIndex === 0 ? "disabled" : ""}>${icon("caret-left")}</button>
          <h1>${logic.formatDay(day.date)}</h1>
          <button class="icon-button" data-action="day" data-step="1" aria-label="Sonraki gün" ${state.dayIndex === data.soil.length - 1 ? "disabled" : ""}>${icon("caret-right")}</button>
          <span class="note">gösterim günü, ${data.season} sezonu</span>
        </div>
        <p class="desk-statement">${statement}</p>
      </div>
      <div class="figures">${figures.join("")}</div>
      <div class="desk-grid">
        <div class="desk-col">
          ${deskChart(plan)}
          ${deskWeek()}
        </div>
        <aside class="desk-col">
          <section class="desk-block">
            <h2 class="desk-title">Tarla <small>örnek parsel</small></h2>
            <p class="desk-status">${day.irrigate ? "Bugün sulama günü" : "Toprakta su yeterli"}</p>
            <p>${fieldDetail}${day.rainMm >= 1 ? ` Bugünkü ${Math.round(day.rainMm)} mm yağış hesaba katıldı.` : ""}</p>
            <p class="note">Konya, şeker pancarı; FAO-56 toprak su dengesi modelinin tahmini.</p>
          </section>
          <section class="desk-block">
            <h2 class="desk-title">Çiftçiye gidecek mesaj</h2>
            <p class="message" id="message">${message}</p>
            <button class="button quiet small" data-action="copy">${icon("copy")} Mesajı kopyala</button>
          </section>
        </aside>
      </div>`);
  }

  function deskSeason() {
    const { farm } = state;
    const { options, currentKey } = logic.seasonOptions(farm, data.tariff, data.seasonDays, data.prices);
    const single = options.find((option) => option.key === "single");
    const highest = Math.max(...options.map((option) => option.cost));
    const best = options.reduce((a, b) => (b.cost < a.cost ? b : a));
    const pondText = logic.pondNote(options, farm);
    const previous = data.previousSeason;
    const backtest = data.forecastBacktest;
    const groupTitle = { epdk: "EPDK düzenlenmiş tarife", ptf: "PTF'ye endeksli sözleşme" };
    let lastGroup = "";
    const rows = options
      .map((option) => {
        const header =
          option.group !== lastGroup
            ? `<tr class="group"><th colspan="4" scope="colgroup">${groupTitle[option.group]}</th></tr>`
            : "";
        const flags = [
          option.key === currentKey ? "şimdi buradasınız" : "",
          option.key === best.key ? "en ucuz" : "",
        ]
          .filter(Boolean)
          .join(", ");
        const difference = option.cost - single.cost;

        lastGroup = option.group;

        return `${header}<tr class="${option.key === best.key ? "best" : ""}${option.key === currentKey ? " current" : ""}">
          <th scope="row">${option.label.replace(/^(EPDK|PTF sözleşmesi)( ve)?,? ?/, "").replace(/^./, (c) => c.toLocaleUpperCase("tr-TR")) || option.label}${flags ? `<small>${flags}</small>` : ""}</th>
          <td class="num">${logic.formatLira(option.cost)}</td>
          <td class="num">${Math.abs(difference) < 1 ? "–" : `${difference > 0 ? "+" : "-"}${logic.formatLira(Math.abs(difference))}`}</td>
          <td class="barcell"><i style="--w:${Math.round((option.cost / highest) * 100)}%"></i></td></tr>`;
      })
      .join("");

    return deskShell(`
      <div class="desk-head">
        <h1>Aynı su, sezonda kaça mal olur?</h1>
        <p class="note">${farm.pumpKw} kW pompa, günde ${farm.pumpHours} saat, ${data.seasonDays} gün. ${data.season} sezonu, yalnız enerji bedeli, vergiler hariç.</p>
      </div>
      <div class="desk-grid">
        <div class="desk-col">
          <section class="desk-block">
            <table class="dtable season">
              <thead><tr><th>Seçenek</th><th>Sezon maliyeti</th><th>Tek zamanlıya göre</th><th></th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </section>
          <section class="desk-block">
            <h2 class="desk-title">Sezon öncesi tahmin modeli <small>LightGBM, ${data.season} sınaması</small></h2>
            <div class="figures compact">
              ${figure("Model, bir yıl önceden", percent(backtest.model), true)}
              ${figure("Fiyat bilinerek", percent(backtest.knownPrice))}
              ${figure("Geçen yılın profili", percent(backtest.lastYearRule))}
            </div>
            <p class="note">PTF sözleşmesinde gece sulamaya göre sezon tasarrufu. Model yalnız önceki yılların verisiyle eğitildi; basit kuralı az farkla geçiyor.</p>
          </section>
        </div>
        <aside class="desk-col">
          <section class="desk-block">
            <div class="shann-row"><img class="shann" src="maskot/shann-isaret.webp" alt="" /><p class="takeaway">${seasonTakeaway(options, currentKey)}</p></div>
            ${pondText ? `<p>${pondText}</p>` : ""}
          </section>
          <section class="desk-block">
            <h2 class="desk-title">PTF sözleşmesi her yıl kazandırmıyor</h2>
            <p>${previous.year} sezonunda en ucuz saatlerle PTF ${logic.formatLira(previous.marketSmartTl)}, EPDK gece tarifesi ${logic.formatLira(previous.regulatedNightTl)} tuttu (75 kW, 10 saat). Tedarikçi payı bu hesapta yok.</p>
          </section>
          <section class="desk-block links">
            <button class="desk-link" data-action="sheet" data-sheet="coop">Kooperatif sırası</button>
            <button class="desk-link" data-action="sheet" data-sheet="method">Nasıl hesapladık</button>
          </section>
        </aside>
      </div>`);
  }

  // ---------------------------------------------------------------- sayfalar
  function assistantBody() {
    const { chat } = state;
    const turns = chat.turns
      .map((turn) => {
        const action = turn.action
          ? `<button class="button quiet small" data-action="applySuggestion" data-turn="${turn.id}">${escapeHtml(turn.action.label)}</button>`
          : "";
        const source = turn.engine
          ? `<span class="note">${turn.engine === "claude" ? "Yapay zekâ yanıtı" : "Hazır yanıt"}</span>`
          : "";

        return `<div class="bubble ${turn.role}"><p>${escapeHtml(turn.text)}</p>${action}${source}</div>`;
      })
      .join("");
    const chips = chat.suggestions
      .map(
        (text) =>
          `<button class="chip ask" data-action="ask" data-text="${escapeHtml(text)}">${escapeHtml(text)}</button>`,
      )
      .join("");

    return `
      <div class="shann-head"><img class="shann small" src="maskot/shann-merhaba.webp" alt="" /><h2>Shann</h2></div>
      <div class="chat" id="chat">${turns}${chat.waiting ? '<div class="shann-head"><img class="shann small" src="maskot/shann-dusunuyor.webp" alt="" /><p class="note">Yazıyor...</p></div>' : ""}</div>
      <div class="ask-row">${chips}</div>
      <div class="composer">
        <input class="input" id="question" type="text" maxlength="500" placeholder="Sorunuzu yazın" data-draft="question"
          aria-label="Sorunuz" value="${escapeHtml(state.draft.question)}" />
        <button class="icon-button send" data-action="send" aria-label="Gönder">${icon("paper-plane-right")}</button>
      </div>`;
  }

  function sheetBody() {
    if (state.sheet === "assistant") {
      return assistantBody();
    }

    if (state.sheet === "settings") {
      const { farm, user } = state;
      const themeButtons = THEMES.map(
        ([value, label]) =>
          `<button class="chip" data-action="theme" data-value="${value}" aria-pressed="${state.theme === value}">${label}</button>`,
      ).join("");

      return `
        <h2>Ayarlar</h2>
        <p>${escapeHtml(user.name || "Misafir")}${user.phone ? `, ${logic.formatPhone(user.phone)}` : ""}</p>
        <p>${farm.pumpKw} kW pompa, günde ${farm.pumpHours} saat. ${TARIFF_NAMES[farm.tariffType]}, ${HABIT_NAMES[farm.habit]} çalışıyor.</p>
        <button class="button quiet" data-action="restart">Soruları yeniden yanıtla</button>
        <p class="field-label">Görünüm</p>
        <div class="segmented">${themeButtons}</div>
        <button class="button text" data-action="signOut">Çıkış yap</button>`;
    }

    if (state.sheet === "coop") {
      return `
        <h2>Kooperatif sırası</h2>
        <p>Aynı trafoya bağlı pompalar aynı anda çalışamaz. Sıra, her pompanın en ucuz saatlerden payını almasını sağlar.</p>
        <p class="note">Bu bölüm telefonda henüz tasarlanmadı. Hesap, projenin web panelindeki kooperatif modunda çalışıyor.</p>`;
    }

    return `
      <h2>Nasıl hesapladık</h2>
      <ul>
        <li>EPDK tarifesi: ${data.tariff.source}.</li>
        <li>PTF: EPİAŞ Şeffaflık Platformu, gün öncesi piyasası saatlik fiyatı, ${data.season} sulama sezonu (${data.seasonDays} gün, 15 Nisan - 30 Eylül).</li>
        <li>Tahmin modeli: LightGBM, yalnız önceki yılların PTF verisiyle eğitildi; ${data.season} sezonu sınama yılıdır.</li>
        <li>Tarla durumu: ${data.soilModel}. Tarlada ölçümle doğrulanmadı.</li>
        <li>Dağıtım bedeli ve vergiler saate göre değişmez, hesaba katılmadı. PTF sözleşmesinde tedarikçi payı da yok.</li>
        <li>Uygulama pompayı açıp kapatmaz, yalnız önerir. Giriş kodu gösterim amaçlı sabittir.</li>
      </ul>`;
  }

  function sheet() {
    if (!state.sheet) {
      return "";
    }

    return `
      <div class="sheet-backdrop" data-action="close">
        <section class="sheet${state.sheet === "assistant" ? " tall" : ""}" role="dialog" aria-modal="true">
          <div class="sheet-head"><span></span><button class="icon-button" data-action="close" aria-label="Kapat">${icon("x")}</button></div>
          ${sheetBody()}
        </section>
      </div>`;
  }

  function toast() {
    return state.toast ? `<div class="toast" role="status">${icon("check-circle")} ${state.toast}</div>` : "";
  }

  // ---------------------------------------------------------------- çizim ve olaylar
  const SCREENS = {
    welcome: welcomeScreen,
    phone: phoneScreen,
    code: codeScreen,
    questions: questionsScreen,
    plan: planScreen,
    season: seasonScreen,
  };

  function render() {
    const wide = isDesk();
    const desk = wide ? { welcome: deskWelcome, plan: deskPlan, season: deskSeason }[state.screen] : null;
    const base = desk || SCREENS[state.screen] || welcomeScreen;
    const screen =
      wide && ["phone", "code", "questions"].includes(state.screen) ? () => deskAuth(base()) : base;

    applyTheme();
    root.innerHTML = screen() + sheet() + toast();

    const chat = document.getElementById("chat");

    if (chat) {
      chat.scrollTop = chat.scrollHeight;
    }
  }

  function showToast(text) {
    state.toast = text;
    render();
    setTimeout(() => {
      state.toast = null;
      render();
    }, 1800);
  }

  function setAnswer(field, value) {
    const { farm } = state;

    if (field === "pumpKw" || field === "pumpHours") {
      farm[field] = Number(value);
    } else if (field === "tariff") {
      farm.tariffKnown = value !== "unknown";
      farm.tariffType = value === "unknown" ? "single" : value;
    } else {
      farm.habit = value;
    }
  }

  function nextQuestion() {
    if (state.step === 0) {
      const name = state.draft.name.trim();

      if (!name) {
        state.error = "Adınızı yazın.";

        return;
      }

      state.user.name = name;
    }

    if (state.step === QUESTION_COUNT - 1) {
      state.screen = "plan";
      state.chat.loaded = false;
      syncProfile().then(render);
    } else {
      state.step += 1;
    }
  }

  // ---------------------------------------------------------------- yardımcı
  function addTurn(role, text, extra) {
    state.chat.turns.push({ id: state.chat.turns.length, role, text, ...extra });
  }

  async function openAssistant() {
    state.sheet = "assistant";
    render();

    if (state.chat.loaded) {
      return;
    }

    try {
      const starters = await api("GET", `/api/assistant/starters?date=${currentDay().date}`);

      state.chat.turns = [];
      addTurn("assistant", starters.greeting);
      state.chat.suggestions = starters.suggestions;
      state.chat.loaded = true;
    } catch (error) {
      addTurn("assistant", `Shann'a ulaşılamadı. ${error.message}`);
    }

    render();
  }

  async function ask(text) {
    const message = text.trim();

    if (!message || state.chat.waiting) {
      return;
    }

    const history = state.chat.turns.map((turn) => ({ role: turn.role, text: turn.text }));

    addTurn("user", message);
    state.draft.question = "";
    state.chat.waiting = true;
    state.chat.suggestions = [];
    render();

    try {
      const answer = await api("POST", "/api/assistant", { message, history, date: currentDay().date });

      addTurn("assistant", answer.reply, { action: answer.action, engine: answer.engine });
      state.chat.suggestions = answer.suggestions;
    } catch (error) {
      addTurn("assistant", `Cevap alınamadı. ${error.message}`);
    }

    state.chat.waiting = false;
    render();
  }

  function applySuggestion(turnId) {
    const { action } = state.chat.turns[turnId];

    state.sheet = null;

    if (action.type === "navigate") {
      state.screen = action.screen;
    } else if (action.type === "showDay") {
      const index = data.soil.findIndex((day) => day.date === action.date);

      state.screen = "plan";
      state.dayIndex = index >= 0 ? index : state.dayIndex;
    } else if (action.type === "updateFarm") {
      Object.assign(state.farm, action.farm, { tariffKnown: true });
      state.chat.loaded = false;
      syncProfile();
      saveState();
      showToast("Ayar güncellendi");

      return;
    }

    saveState();
    render();
  }

  const ACTIONS = {
    start() {
      state.screen = state.user.signedIn ? "questions" : "phone";
      state.step = 0;
    },
    backToWelcome() {
      state.screen = "welcome";
    },
    backToPhone() {
      state.screen = "phone";
    },
    sendCode() {
      const phone = logic.normalizePhone(state.draft.phone);

      if (!phone) {
        state.error = "Numarayı 05XX XXX XX XX biçiminde yazın.";

        return;
      }

      state.user.phone = phone;
      state.draft.code = "";
      state.screen = "code";
    },
    verifyCode() {
      if (state.draft.code.trim() !== DEMO_CODE) {
        state.error = "Kod eşleşmedi. Yeniden deneyin.";

        return;
      }

      state.user.signedIn = true;
      state.user.token = "";
      state.screen = "questions";
      state.step = 0;
    },
    back() {
      state.step = Math.max(0, state.step - 1);
    },
    next: nextQuestion,
    set(target) {
      setAnswer(target.dataset.field, target.dataset.value);
    },
    go(target) {
      state.screen = target.dataset.screen;
    },
    day(target) {
      state.dayIndex = Math.max(
        0,
        Math.min(data.soil.length - 1, state.dayIndex + Number(target.dataset.step)),
      );
      state.chat.loaded = false;
    },
    gotoDay(target) {
      state.dayIndex = Number(target.dataset.index);
      state.chat.loaded = false;
    },
    sheet(target) {
      state.sheet = target.dataset.sheet;
    },
    close() {
      state.sheet = null;
    },
    theme(target) {
      state.theme = target.dataset.value;
    },
    restart() {
      state.sheet = null;
      state.screen = "questions";
      state.step = 0;
    },
    signOut() {
      state.sheet = null;
      state.user = { phone: "", name: "", signedIn: false, token: "" };
      state.draft = { phone: "", code: "", name: "", question: "" };
      state.chat = { turns: [], suggestions: [], waiting: false, loaded: false };
      state.screen = "welcome";
    },
  };

  const ASYNC_ACTIONS = {
    openAssistant,
    send() {
      return ask(state.draft.question);
    },
    ask(target) {
      return ask(target.dataset.text);
    },
    applySuggestion(target) {
      applySuggestion(Number(target.dataset.turn));
    },
  };

  root.addEventListener("input", (event) => {
    const field = event.target.dataset.draft;

    if (field === "phone") {
      const digits = event.target.value.replace(/\D/g, "").slice(0, PHONE_DIGITS);

      if (event.target.value.replace(/\D/g, "").length > PHONE_DIGITS) {
        event.target.value = digits;
      }
    }

    if (field) {
      state.draft[field] = event.target.value;
    }
  });

  root.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") {
      return;
    }

    if (event.target.id === "question") {
      ask(state.draft.question);

      return;
    }

    // Giriş ve ad alanlarında Enter, ekranın ana düğmesine basar.
    const primary = { phone: "sendCode", code: "verifyCode", name: "next" }[event.target.id];
    const button = primary ? root.querySelector(`[data-action="${primary}"]`) : null;

    if (button) {
      event.preventDefault();
      button.click();
    }
  });

  root.addEventListener("click", (event) => {
    const target = event.target.closest("[data-action]");

    if (!target) {
      return;
    }

    const action = target.dataset.action;

    if (action === "close" && target.classList.contains("sheet-backdrop") && event.target !== target) {
      return;
    }

    if (action === "readout") {
      document.getElementById("readout").textContent = target.dataset.label;

      return;
    }

    if (action === "copy") {
      const text = document.getElementById("message").textContent;
      const copied = navigator.clipboard
        ? navigator.clipboard.writeText(text)
        : Promise.reject(new Error("no clipboard"));

      copied.then(
        () => showToast("Mesaj kopyalandı"),
        () => showToast("Kopyalanamadı, metni elle seçin"),
      );

      return;
    }

    if (ASYNC_ACTIONS[action]) {
      ASYNC_ACTIONS[action](target);

      return;
    }

    state.error = null;
    ACTIONS[action](target);
    saveState();
    render();

    const firstInput = root.querySelector(".screen .input");

    if (firstInput) {
      firstInput.focus();
    }
  });

  wideScreen.addEventListener("change", render);
  loadState();
  render();

  if (location.protocol.startsWith("http")) {
    fetch("/health")
      .then((response) => response.json())
      .then((health) => {
        state.apiOnline = Boolean(health.ok);

        return state.user.signedIn && state.user.name ? syncProfile() : null;
      })
      .then(render)
      .catch(() => {
        state.apiOnline = false;
      });
  }
})();
