"use strict";

(function startApp() {
  const data = window.APP_DATA;
  const icons = window.APP_ICONS;
  const logic = window.AppLogic;
  const root = document.getElementById("app");

  const STORAGE_KEY = "sulama.v1";
  const DEFAULT_DAY = "2026-07-17";
  const PUMP_KW_CHOICES = [37, 55, 75, 110];
  const PUMP_HOUR_CHOICES = [6, 8, 10, 12];
  const AXIS_START = 12;
  const BAND_NAMES = { night: "gece", day: "gündüz", peak: "puant" };
  const HABIT_NAMES = { night: "Gece", day: "Gündüz", evening: "Akşam" };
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
    theme: "system",
    farm: { pumpKw: 75, pumpHours: 10, tariffType: "single", tariffKnown: true, habit: "night" },
  };

  // ---------------------------------------------------------------- durum
  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");

      if (saved) {
        Object.assign(state.farm, saved.farm);
        state.theme = saved.theme || "system";
        state.screen = saved.onboarded ? "plan" : "welcome";
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }

    const params = new URLSearchParams(location.search);

    // Ekran görüntüsü ve sunum için adresten durum verilebilir: ?screen=plan&theme=dark&tariff=three&habit=evening
    if (params.has("screen")) {
      state.screen = params.get("screen");
    }

    if (params.has("step")) {
      state.step = Number(params.get("step"));
    }

    if (params.has("theme")) {
      state.theme = params.get("theme");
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

    if (params.has("day")) {
      const index = data.soil.findIndex((day) => day.date === params.get("day"));

      state.dayIndex = index >= 0 ? index : state.dayIndex;
    }
  }

  function saveState() {
    const onboarded = state.screen === "plan" || state.screen === "season";

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ farm: state.farm, theme: state.theme, onboarded }));
  }

  function applyTheme() {
    if (state.theme === "system") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", state.theme);
    }
  }

  // ---------------------------------------------------------------- hesap
  function rateOf(hour, tariffType) {
    return tariffType === "single" ? data.tariff.single : data.tariff[logic.bandOf(hour)];
  }

  function dailyPlan() {
    const { farm } = state;
    const hours = logic.cheapestHours(farm.pumpHours);
    const nowHours = logic.habitHours(farm.habit, farm.pumpHours);
    const planCost = logic.dailyCost(farm.tariffType, hours, farm.pumpKw, data.tariff);
    const nowCost = logic.dailyCost(farm.tariffType, nowHours, farm.pumpKw, data.tariff);
    const threeRateCost = logic.dailyCost("three", hours, farm.pumpKw, data.tariff);

    return { hours, nowHours, planCost, nowCost, threeRateCost, saving: nowCost - planCost };
  }

  function decimal(value) {
    return value.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // ---------------------------------------------------------------- parçalar
  function icon(name) {
    return `<svg class="icon" viewBox="0 0 256 256" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
  }

  function hourStrip(selectedHours, tariffType, reveal) {
    const selected = new Set(selectedHours);
    const highest = data.tariff.peak;
    const order = Array.from({ length: 24 }, (_, index) => (AXIS_START + index) % 24);
    let revealIndex = 0;

    const bars = order
      .map((hour) => {
        const rate = rateOf(hour, tariffType);
        const isOn = selected.has(hour);
        const band = tariffType === "single" ? "tek fiyat" : BAND_NAMES[logic.bandOf(hour)];
        const label = `${logic.clock(hour)}, ${band}, kilovatsaati ${decimal(rate)} TL${isOn ? ", pompa çalışıyor" : ""}`;
        const delay = isOn ? revealIndex++ : 0;

        return `<button class="bar${isOn ? " on" : ""}" style="--h:${Math.round((rate / highest) * 100)}%;--i:${delay}"
          data-action="readout" data-label="${label}" aria-label="${label}"></button>`;
      })
      .join("");

    const rows = order
      .map(
        (hour) =>
          `<li>${logic.clock(hour)}: ${decimal(rateOf(hour, tariffType))} TL${selected.has(hour) ? ", pompa çalışıyor" : ""}</li>`,
      )
      .join("");

    return `<div class="chart">
      <div class="hours${reveal ? " reveal" : ""}" role="group" aria-label="Saatlik elektrik fiyatı ve pompa saatleri">${bars}</div>
      <div class="hours-axis" aria-hidden="true"><span>12:00</span><span>18:00</span><span>00:00</span><span>06:00</span></div>
      <p class="hours-readout" id="readout">Renkli sütunlar pompanın çalışacağı saatler. Sütuna dokunun.</p>
      <ul class="sr-only">${rows}</ul></div>`;
  }

  function rateLegend() {
    const items = [
      ["Gece", data.tariff.night, "22:00-06:00"],
      ["Gündüz", data.tariff.day, "06:00-17:00"],
      ["Puant", data.tariff.peak, "17:00-22:00"],
    ];

    return `<div class="rates">${items
      .map(
        ([name, rate, clock]) =>
          `<div class="rate"><strong>${decimal(rate)} TL</strong><span>${name}</span><span>${clock}</span></div>`,
      )
      .join("")}</div>`;
  }

  function tabs() {
    const items = [
      ["plan", "calendar-check", "Plan"],
      ["season", "chart-bar", "Sezon"],
    ];

    return `<nav class="tabs" aria-label="Ana gezinme">${items
      .map(
        ([screen, iconName, label]) =>
          `<button class="tab" data-action="go" data-screen="${screen}" ${state.screen === screen ? 'aria-current="page"' : ""}>${icon(iconName)}${label}</button>`,
      )
      .join("")}</nav>`;
  }

  // ---------------------------------------------------------------- ekranlar
  function welcomeScreen() {
    return `
      <main class="screen welcome">
        <p class="brand">${icon("drop")} Sulama</p>
        <h1>Pompanız hangi saatte çalışsın, biz söyleyelim.</h1>
        <p class="lead">Elektrik gece ucuz, akşam pahalı. En ucuz saatleri seçer, size tek mesajla bildiririz.</p>
        <section class="card">
          ${hourStrip(logic.cheapestHours(10), "three", true)}
          <p class="demo-line">Yarın pompa: 22:00-08:00</p>
          ${rateLegend()}
          <p class="note">Kilovatsaat fiyatı, tarımsal sulama, üç zamanlı tarife.</p>
        </section>
        <div class="spacer"></div>
        <button class="button" data-action="start">Başlayalım</button>
        <button class="button text" data-action="skip">Soruları atla</button>
      </main>`;
  }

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

  function questionStep() {
    const { farm } = state;
    const plan = dailyPlan();

    if (state.step === 0) {
      return `
        <h1>Pompanız kaç kilovat?</h1>
        ${chipRow(PUMP_KW_CHOICES, farm.pumpKw, "pumpKw", "kilovat")}
        <p class="field-label">Günde kaç saat çalışıyor?</p>
        ${chipRow(PUMP_HOUR_CHOICES, farm.pumpHours, "pumpHours", "saat")}
        <p class="reply">${farm.pumpKw} kilovatlık pompa ${farm.pumpHours} saatte ${(farm.pumpKw * farm.pumpHours).toLocaleString("tr-TR")} kilovatsaat elektrik harcar.</p>`;
    }

    if (state.step === 1) {
      const choice = farm.tariffKnown ? farm.tariffType : "unknown";
      const reply =
        farm.tariffType === "single"
          ? `Tek zamanlıda her saat ${decimal(data.tariff.single)} TL. Üç zamanlıda gece ${decimal(data.tariff.night)} TL.`
          : `Gece ${decimal(data.tariff.night)} TL, puantta ${decimal(data.tariff.peak)} TL. Saat seçimi faturanızı değiştirir.`;

      return `
        <h1>Faturanızda hangi tarife yazıyor?</h1>
        ${optionCard("tariff", "single", "Tek zamanlı", "Günün her saati aynı fiyat", choice)}
        ${optionCard("tariff", "three", "Üç zamanlı", "Gündüz, puant ve gece ayrı fiyat", choice)}
        ${optionCard("tariff", "unknown", "Bilmiyorum", "Tek zamanlı sayarız, sonra değiştirirsiniz", choice)}
        <p class="reply">${reply}</p>`;
    }

    return `
      <h1>Pompayı şimdi ne zaman çalıştırıyorsunuz?</h1>
      ${optionCard("habit", "night", "Gece", "22:00'den sonra", farm.habit)}
      ${optionCard("habit", "day", "Gündüz", "08:00'den sonra", farm.habit)}
      ${optionCard("habit", "evening", "Akşam", "14:00'ten sonra", farm.habit)}
      <p class="reply">Bu saatlerde günlük elektrik ${logic.formatLira(plan.nowCost)} tutuyor.</p>`;
  }

  function questionsScreen() {
    const progress = [0, 1, 2]
      .map((index) => `<i class="${index <= state.step ? "done" : ""}"></i>`)
      .join("");

    return `
      <main class="screen questions">
        <div class="progress" role="img" aria-label="Soru ${state.step + 1}, toplam 3">${progress}</div>
        <p class="note">Soru ${state.step + 1} / 3</p>
        ${questionStep()}
        <div class="spacer"></div>
        <div class="footer-actions">
          <button class="button quiet" data-action="back">Geri</button>
          <button class="button" data-action="next">${state.step === 2 ? "Planımı göster" : "Devam"}</button>
        </div>
      </main>`;
  }

  function heroBlock(plan) {
    const { farm } = state;

    if (farm.tariffType === "single") {
      return `
        <section class="hero">
          <p class="statement">Bugünkü tarifenizde saat fark etmiyor.</p>
          <p>Günlük elektrik ${logic.formatLira(plan.planCost)}. Üç zamanlı tarifede aynı su ${logic.rangesText(plan.hours)} arasında ${logic.formatLira(plan.threeRateCost)} tutar.</p>
          <button class="button" data-action="go" data-screen="season">Sezon hesabını gör</button>
        </section>`;
    }

    const extra = farm.pumpHours - logic.BAND_HOURS.night;
    const detail =
      extra > 0
        ? `${farm.pumpHours} saat. Önce gece dilimi, kalan ${extra} saat sabah.`
        : `${farm.pumpHours} saat, tamamı gece diliminde.`;

    return `
      <section class="hero">
        <p class="statement">Pompayı ${logic.rangesText(plan.hours)} arasında çalıştırın.</p>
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
        ? `<div><strong>${logic.formatLira(plan.saving)}</strong><span>${HABIT_NAMES[farm.habit].toLowerCase()} saatlerinize göre az</span></div>`
        : `<div><strong>Hazırsınız</strong><span>zaten en ucuz saatlerdesiniz</span></div>`;

    return `
      <section class="card">
        <div class="money">
          <div><strong>${logic.formatLira(plan.planCost)}</strong><span>bu planla günlük elektrik</span></div>
          ${second}
        </div>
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
        <p class="note">Örnek parsel. Konya, şeker pancarı; toprak su dengesi modelinin tahmini.</p>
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
        <p class="note">Hazır şablon. Mesajı yapay zekâyla yazdırma sonraki adım.</p>
      </section>`;
  }

  function planScreen() {
    const plan = dailyPlan();
    const day = data.soil[state.dayIndex];

    return `
      <main class="screen plan">
        <div class="day-row">
          <button class="icon-button" data-action="day" data-step="-1" aria-label="Önceki gün" ${state.dayIndex === 0 ? "disabled" : ""}>${icon("caret-left")}</button>
          <div class="day-label"><strong>${logic.formatDay(day.date)}</strong><span>gösterim günü</span></div>
          <button class="icon-button" data-action="day" data-step="1" aria-label="Sonraki gün" ${state.dayIndex === data.soil.length - 1 ? "disabled" : ""}>${icon("caret-right")}</button>
          <button class="icon-button" data-action="sheet" data-sheet="settings" aria-label="Ayarlar">${icon("sliders-horizontal")}</button>
        </div>
        ${heroBlock(plan)}
        ${moneyCard(plan)}
        <section class="card">${hourStrip(plan.hours, state.farm.tariffType, false)}</section>
        ${soilCard(day)}
        ${messageCard(plan, day)}
      </main>
      ${tabs()}`;
  }

  function seasonScreen() {
    const { farm } = state;
    const { options, currentKey } = logic.seasonOptions(farm, data.tariff, data.seasonDays);
    const highest = Math.max(...options.map((option) => option.cost));
    const best = options.reduce((a, b) => (b.cost < a.cost ? b : a));
    const current = options.find((option) => option.key === currentKey);
    const nightFirst = options.find((option) => option.key === "nightFirst");
    const pond = options.find((option) => option.key === "pond");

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

    let takeaway = "Zaten en ucuz saatlerdesiniz.";

    if (current.cost - nightFirst.cost > 1) {
      takeaway = `Üç zamanlı tarifede gece sularsanız sezonda ${logic.formatLira(current.cost - nightFirst.cost)} az ödersiniz.`;
    }

    const pondNote = pond
      ? `<p>Havuzunuz olursa aynı su 8 gece saatine sığar: ${logic.formatLira(nightFirst.cost - pond.cost)} daha. Bunun için yaklaşık ${logic.pondPumpKw(farm.pumpKw, farm.pumpHours)} kilovatlık pompa gerekir.</p>`
      : "";

    return `
      <main class="screen season">
        <h1>Aynı su, sezonda kaça mal olur?</h1>
        <p class="note">${farm.pumpKw} kilovat pompa, günde ${farm.pumpHours} saat, ${data.seasonDays} gün. Yalnız enerji bedeli, vergiler hariç.</p>
        <section class="card options">${rows}</section>
        <p class="takeaway">${takeaway}</p>
        ${pondNote}
        <button class="link-row" data-action="sheet" data-sheet="coop">${icon("users-three")}<span><strong>Kooperatif sırası</strong><small>Çok pompayı trafo sınırına göre sıraya koyar</small></span>${icon("caret-right")}</button>
        <button class="link-row" data-action="sheet" data-sheet="method">${icon("info")}<span><strong>Nasıl hesapladık</strong><small>Kaynaklar ve sınırlar</small></span>${icon("caret-right")}</button>
      </main>
      ${tabs()}`;
  }

  // ---------------------------------------------------------------- sayfalar
  function sheetBody() {
    if (state.sheet === "settings") {
      const { farm } = state;
      const themeButtons = THEMES.map(
        ([value, label]) =>
          `<button class="chip" data-action="theme" data-value="${value}" aria-pressed="${state.theme === value}">${label}</button>`,
      ).join("");

      return `
        <h2>Ayarlar</h2>
        <p>${farm.pumpKw} kilovat pompa, günde ${farm.pumpHours} saat. ${farm.tariffType === "single" ? "Tek zamanlı" : "Üç zamanlı"} tarife, ${HABIT_NAMES[farm.habit].toLowerCase()} çalışıyor.</p>
        <button class="button quiet" data-action="restart">Soruları yeniden yanıtla</button>
        <p class="field-label">Görünüm</p>
        <div class="segmented">${themeButtons}</div>`;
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
        <li>Fiyatlar: ${data.tariff.source}.</li>
        <li>Tarla durumu: ${data.soilModel}. Tarlada ölçümle doğrulanmadı.</li>
        <li>Sezon ${data.seasonDays} gün (15 Nisan - 30 Eylül). Dağıtım bedeli ve vergiler saate göre değişmez, hesaba katılmadı.</li>
        <li>Saatlik piyasa fiyatına bağlı sözleşmeler ayrı incelendi: ${data.season} sezonunda gece tarifesinden biraz ucuz, bir önceki sezonda yaklaşık iki katıydı. Bu yüzden öneriler düzenlenmiş tarifeye dayanır.</li>
        <li>Uygulama pompayı açıp kapatmaz, yalnız önerir.</li>
      </ul>`;
  }

  function sheet() {
    if (!state.sheet) {
      return "";
    }

    return `
      <div class="sheet-backdrop" data-action="close">
        <section class="sheet" role="dialog" aria-modal="true">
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
    questions: questionsScreen,
    plan: planScreen,
    season: seasonScreen,
  };

  function render() {
    const screen = SCREENS[state.screen] || welcomeScreen;

    applyTheme();
    root.innerHTML = screen() + sheet() + toast();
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
      farm.tariffType = value === "three" ? "three" : "single";
    } else {
      farm.habit = value;
    }
  }

  const ACTIONS = {
    start() {
      state.screen = "questions";
      state.step = 0;
    },
    skip() {
      state.screen = "plan";
    },
    back() {
      if (state.step === 0) {
        state.screen = "welcome";
      } else {
        state.step -= 1;
      }
    },
    next() {
      if (state.step === 2) {
        state.screen = "plan";
      } else {
        state.step += 1;
      }
    },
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
  };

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

    ACTIONS[action](target);
    saveState();
    render();
  });

  loadState();
  render();
})();
