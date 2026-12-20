import crypto from "node:crypto";

import jwt from "jsonwebtoken";

// Plan ve tarife kuralları tek yerde durur: mobil prototip de aynı dosyayı kullanır.
import logic from "../../mobil/logic.js";

const DEFAULT_FARM = { pumpKw: 75, pumpHours: 10, tariffType: "single", habit: "night" };
const PUMP_KW_CHOICES = [37, 55, 75, 90, 110];
const PUMP_HOUR_CHOICES = [6, 8, 10, 12];
const DEFAULT_DAY = "2026-07-17";
const FORECAST_DAYS = 5;
const POND_KEYS = new Set(["pond", "marketPond"]);
const BAND_NAMES = { night: "gece", day: "gündüz", peak: "puant" };
const TOKEN_ALGORITHM = "HS256";
const HABIT_NAMES = { night: "gece", day: "gündüz", evening: "akşam" };
const TARIFF_NAMES = {
  single: "EPDK tek zamanlı",
  three: "EPDK üç zamanlı",
  ptf: "PTF'ye endeksli sözleşme",
};

export class ApiError extends Error {
  /** @param {number} status @param {string} code @param {string} message */
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** @param {number} value */
function decimal(value) {
  return value.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** @param {number} value */
function whole(value) {
  return Math.round(value).toLocaleString("tr-TR");
}

/**
 * @param {{ data: any, users: ReturnType<import("./store.js").createUserStore>, config: typeof import("./config.js").config }} deps
 */
export function createServices({ data, users, config }) {
  // ------------------------------------------------------------ oturum
  // Profil jetonun içinde de taşınır: kayıt dosyası olmayan bir sunucu kopyası kullanıcıyı yine tanır.
  function issueToken(user) {
    const claims = {
      phone: user.phone,
      name: user.name,
      farm: user.farm,
      updatedAt: user.updatedAt ?? 0,
    };

    return jwt.sign(claims, config.tokenSecret, {
      algorithm: TOKEN_ALGORITHM,
      expiresIn: Math.floor(config.tokenTtlMs / 1000),
    });
  }

  function claimsToUser(claims) {
    const { phone, name = null, farm = null, updatedAt = 0 } = claims ?? {};

    return typeof phone === "string" ? { phone, name, farm, updatedAt } : null;
  }

  /** @param {string} token @returns {{ phone: string, name: string | null, farm: object | null, updatedAt: number } | null} */
  function verifyToken(token) {
    try {
      return claimsToUser(jwt.verify(token, config.tokenSecret, { algorithms: [TOKEN_ALGORITHM] }));
    } catch {
      return verifyLegacyToken(token);
    }
  }

  // JWT'ye geçmeden önce verilmiş oturumlar süreleri dolana kadar geçerli kalır.
  function verifyLegacyToken(token) {
    const [payload, signature, extra] = token.split(".");

    if (!payload || !signature || extra !== undefined) {
      return null;
    }

    const expected = Buffer.from(
      crypto.createHmac("sha256", config.tokenSecret).update(payload).digest("base64url"),
    );
    const given = Buffer.from(signature);

    if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
      return null;
    }

    try {
      const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));

      return Date.now() - claims.issuedAt < config.tokenTtlMs ? claimsToUser(claims) : null;
    } catch {
      return null;
    }
  }

  function publicUser(user) {
    return {
      phone: user.phone,
      phoneLabel: logic.formatPhone(user.phone),
      name: user.name,
      farm: user.farm,
      onboarded: Boolean(user.name && user.farm),
    };
  }

  function requestCode(rawPhone) {
    const phone = logic.normalizePhone(String(rawPhone ?? ""));

    if (!phone) {
      throw new ApiError(400, "invalid_phone", "Numarayı 05XX XXX XX XX biçiminde yazın.");
    }

    return { phone, phoneLabel: logic.formatPhone(phone), demo: true };
  }

  function verifyCode(rawPhone, code) {
    const { phone } = requestCode(rawPhone);
    const expected = Buffer.from(config.demoCode);
    const given = Buffer.from(String(code ?? "").trim());

    if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
      throw new ApiError(401, "invalid_code", "Kod eşleşmedi. Yeniden deneyin.");
    }

    const user = users.get(phone) ?? { phone, name: null, farm: null, updatedAt: 0 };

    return { token: issueToken(user), user: publicUser(user) };
  }

  function userByToken(token) {
    const claims = verifyToken(token);

    if (!claims) {
      throw new ApiError(401, "unauthorized", "Oturum açmanız gerekiyor.");
    }

    const stored = users.get(claims.phone);

    return stored && (stored.updatedAt ?? 0) >= claims.updatedAt ? stored : claims;
  }

  function updateProfile(user, { name, farm }) {
    const saved = users.upsert(user.phone, { name, farm, updatedAt: Date.now() });

    // İstemci bundan sonra bu anahtarı kullanır; güncel profil içindedir.
    return { ...publicUser(saved), token: issueToken(saved) };
  }

  // ------------------------------------------------------------ plan
  function hourly(tariffType, hours, prices) {
    const selected = new Set(hours);
    const rates = logic.hourlyRates(tariffType, data.tariff, prices);

    return rates.map((rate, hour) => {
      let label = `${logic.clock(hour)}, PTF ${whole(prices[hour])} TL/MWh`;

      if (tariffType !== "ptf") {
        const band = tariffType === "single" ? "tek zamanlı" : BAND_NAMES[logic.bandOf(hour)];

        label = `${logic.clock(hour)}, ${band}, ${decimal(rate)} TL/kWh`;
      }

      return { hour, rate: Number(rate.toFixed(4)), on: selected.has(hour), label };
    });
  }

  function statementFor(farm, hours, planCost, threeRateCost) {
    if (farm.tariffType === "single") {
      return {
        statement: "Tek zamanlı tarifede saat fark etmiyor.",
        detail: `Günlük elektrik ${logic.formatLira(planCost)}. EPDK üç zamanlı tarifede aynı su 22:00'den başlayarak ${logic.formatLira(threeRateCost)} tutar.`,
        cta: "season",
      };
    }

    let detail = `${farm.pumpHours} saat, tamamı gece diliminde.`;

    if (farm.tariffType === "ptf") {
      detail = `EPİAŞ'ın açıkladığı PTF'ye göre günün en ucuz ${farm.pumpHours} saati.`;
    } else if (farm.pumpHours > logic.BAND_HOURS.night) {
      detail = `${farm.pumpHours} saat. Önce gece dilimi, kalan ${farm.pumpHours - logic.BAND_HOURS.night} saat sabah.`;
    }

    return { statement: `${logic.rangesText(hours)} arasında sulayın.`, detail, cta: null };
  }

  function soilFor(day) {
    const remainingPct = Math.max(0, Math.min(100, Math.round((1 - day.deficitMm / day.thresholdMm) * 100)));
    let status = "Toprakta su yeterli";
    let detail = "Bu sezon için başka sulama görünmüyor.";

    if (day.irrigate) {
      status = "Bugün sulama günü";
      detail = `Toprağa ${Math.round(day.irrigationMm)} mm su gerekiyor.`;
    } else if (day.daysToNext !== null) {
      detail = `Sıradaki sulama ${day.daysToNext} gün sonra.`;
    }

    if (day.rainMm >= 1) {
      detail += ` Bugünkü ${Math.round(day.rainMm)} mm yağış hesaba katıldı.`;
    }

    return {
      irrigate: day.irrigate,
      status,
      detail,
      remainingPct: day.irrigate ? 0 : remainingPct,
      note: "Örnek parsel. Konya, şeker pancarı; FAO-56 toprak su dengesi modelinin tahmini.",
    };
  }

  function forecastItem(date, ranking, pumpHours) {
    const predicted = ranking.slice(0, pumpHours);
    const prices = data.prices[date];

    return {
      date,
      dayLabel: logic.formatDayShort(date),
      hours: predicted,
      rangesText: logic.rangesText(predicted),
      hits: prices ? logic.overlapCount(predicted, logic.cheapestMarketHours(prices, pumpHours)) : null,
      of: pumpHours,
    };
  }

  function seasonForecast(farm, dayIndex) {
    if (farm.tariffType !== "ptf") {
      return null;
    }

    const items = data.soil
      .slice(dayIndex + 1, dayIndex + 1 + FORECAST_DAYS)
      .filter((day) => data.forecastRanking[day.date])
      .map((day) => forecastItem(day.date, data.forecastRanking[day.date], farm.pumpHours));

    if (items.length === 0) {
      return null;
    }

    const meanHits = logic.meanForecastOverlap(data.forecastRanking, data.prices, farm.pumpHours);

    return {
      note: "Yarından sonrası için PTF henüz açıklanmadı. LightGBM modeli, önceki yılların fiyatlarından en ucuz saatleri tahmin eder.",
      footnote: `Sağdaki sayı, geçmiş veride tahminin tuttuğu saat. Sezon ortalaması ${farm.pumpHours} saatte ${meanHits.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}.`,
      items,
    };
  }

  function plan(user, requestedDate) {
    const date = requestedDate ?? DEFAULT_DAY;
    const day = data.soilByDate.get(date);

    if (!day) {
      throw new ApiError(404, "unknown_day", "Bu gün için veri yok.");
    }

    const farm = user.farm ?? DEFAULT_FARM;
    const prices = data.prices[date];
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
    const saving = farm.tariffType === "single" ? 0 : nowCost - planCost;

    return {
      date,
      dayLabel: logic.formatDay(date),
      previousDay: day.index > 0 ? data.soil[day.index - 1].date : null,
      nextDay: day.index < data.soil.length - 1 ? data.soil[day.index + 1].date : null,
      tariffType: farm.tariffType,
      tariffName: `${TARIFF_NAMES[farm.tariffType]}, ${farm.pumpKw} kW`,
      ...statementFor(farm, hours, planCost, threeRateCost),
      hours,
      rangesText: logic.rangesText(hours),
      planCost: Number(planCost.toFixed(2)),
      nowCost: Number(nowCost.toFixed(2)),
      saving: Number(saving.toFixed(2)),
      savingLabel: `${HABIT_NAMES[farm.habit]} saatlerinize göre az`,
      hourly: hourly(farm.tariffType, hours, prices),
      soil: soilFor(day),
      message: logic.farmerMessage({ isoDate: date, hours, savingTl: saving, irrigate: day.irrigate }),
      forecast: seasonForecast(farm, day.index),
    };
  }

  /** Model forecast for the days after the last published price: no ground truth exists yet. */
  function liveForecast(user) {
    const farm = user.farm ?? DEFAULT_FARM;
    const { basedOn, ranking } = data.liveForecast;

    return {
      basedOn,
      basedOnLabel: logic.formatDay(basedOn),
      note: "EPİAŞ'ın yayımladığı son günden sonraki günler için LightGBM tahmini. Gerçek fiyat açıklandığında plan onunla değişir.",
      items: Object.keys(ranking).map((date) => forecastItem(date, ranking[date], farm.pumpHours)),
    };
  }

  // ------------------------------------------------------------ sezon
  function takeaway(options, currentKey) {
    const current = options.find((option) => option.key === currentKey);
    const sameGroup = options.filter(
      (option) => option.group === current.group && !POND_KEYS.has(option.key),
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

  function season(user) {
    const farm = user.farm ?? DEFAULT_FARM;
    const { options, currentKey } = logic.seasonOptions(farm, data.tariff, data.seasonDays, data.prices);
    const best = options.reduce((a, b) => (b.cost < a.cost ? b : a));
    const previous = data.previousSeason;

    return {
      season: data.season,
      note: `${farm.pumpKw} kW pompa, günde ${farm.pumpHours} saat, ${data.seasonDays} gün. ${data.season} sezonu, yalnız enerji bedeli, vergiler hariç.`,
      options: options.map((option) => ({
        key: option.key,
        label: option.label,
        group: option.group,
        cost: Number(option.cost.toFixed(2)),
        current: option.key === currentKey,
        best: option.key === best.key,
      })),
      takeaway: takeaway(options, currentKey),
      pondNote: logic.pondNote(options, farm),
      ptfCaution: {
        title: "PTF sözleşmesi her yıl kazandırmıyor",
        text: `${previous.year} sezonunda en ucuz saatlerle PTF ${logic.formatLira(previous.marketSmartTl)}, EPDK gece tarifesi ${logic.formatLira(previous.regulatedNightTl)} tuttu (75 kW, 10 saat). Tedarikçi payı bu hesapta yok.`,
      },
      backtest: {
        ...data.forecastBacktest,
        note: `PTF sözleşmesinde gece sulamaya göre ${data.season} tasarrufu. Model (LightGBM) yalnız önceki yılların verisiyle eğitildi; basit kuralı az farkla geçiyor.`,
      },
      sources: [
        `EPDK tarifesi: ${data.tariff.source}.`,
        `PTF: EPİAŞ Şeffaflık Platformu, gün öncesi piyasası saatlik fiyatı, ${data.season} sulama sezonu (${data.seasonDays} gün, 15 Nisan - 30 Eylül).`,
        `Tahmin modeli: LightGBM, yalnız önceki yılların PTF verisiyle eğitildi; ${data.season} sezonu sınama yılıdır.`,
        `Tarla durumu: ${data.soilModel}. Tarlada ölçümle doğrulanmadı.`,
        "Dağıtım bedeli ve vergiler saate göre değişmez, hesaba katılmadı. PTF sözleşmesinde tedarikçi payı da yok.",
        "Uygulama pompayı açıp kapatmaz, yalnız önerir. Giriş kodu gösterim amaçlı sabittir.",
      ],
    };
  }

  function meta() {
    const prices = data.prices[DEFAULT_DAY];
    const hours = logic.planHours("ptf", 10, prices);

    return {
      season: data.season,
      firstDay: data.soil[0].date,
      lastDay: data.soil[data.soil.length - 1].date,
      defaultDay: DEFAULT_DAY,
      pumpKwChoices: PUMP_KW_CHOICES,
      pumpHourChoices: PUMP_HOUR_CHOICES,
      demoCode: config.demoCode,
      demo: {
        date: DEFAULT_DAY,
        dayLabel: logic.formatDay(DEFAULT_DAY),
        rangesText: logic.rangesText(hours),
        hourly: hourly("ptf", hours, prices),
      },
    };
  }

  function publicFarm(user) {
    return user.farm ?? DEFAULT_FARM;
  }

  function defaultDay() {
    return DEFAULT_DAY;
  }

  return {
    requestCode,
    verifyCode,
    userByToken,
    publicUser,
    publicFarm,
    defaultDay,
    updateProfile,
    plan,
    liveForecast,
    season,
    meta,
  };
}
