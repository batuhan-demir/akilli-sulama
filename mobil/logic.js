// @ts-check
"use strict";

/**
 * Pure plan and tariff rules shared by the mobile prototype and, later, the API.
 * Nothing here touches the DOM.
 */

const NIGHT_START = 22;
const BAND_HOURS = { night: 8, day: 11, peak: 5 };
const BAND_ORDER = /** @type {const} */ (["night", "day", "peak"]);
const HABIT_START = { night: 22, day: 8, evening: 14 };

/**
 * @typedef {{ single: number, night: number, day: number, peak: number, distribution: number }} Rates
 * @typedef {"single" | "three" | "ptf"} TariffType
 * @typedef {"night" | "day" | "evening"} Habit
 */

/** @param {number} hour @returns {"night" | "day" | "peak"} */
function bandOf(hour) {
  if (hour >= NIGHT_START || hour < 6) {
    return "night";
  }

  if (hour < 17) {
    return "day";
  }

  return "peak";
}

/** Cheapest hours on the three-rate tariff: one unbroken block starting at 22:00. @param {number} pumpHours */
function cheapestHours(pumpHours) {
  return Array.from({ length: pumpHours }, (_, index) => (NIGHT_START + index) % 24);
}

/** @param {Habit} habit @param {number} pumpHours */
function habitHours(habit, pumpHours) {
  return Array.from({ length: pumpHours }, (_, index) => (HABIT_START[habit] + index) % 24);
}

/** Cheapest hours of one day on an hourly-priced contract. @param {number[]} dayPrices @param {number} pumpHours */
function cheapestMarketHours(dayPrices, pumpHours) {
  return dayPrices
    .map((price, hour) => ({ price, hour }))
    .sort((a, b) => a.price - b.price || a.hour - b.hour)
    .slice(0, pumpHours)
    .map((entry) => entry.hour);
}

/**
 * Hours the pump should run under the farmer's tariff.
 * @param {TariffType} tariffType @param {number} pumpHours @param {number[]} [dayPrices] market price, TL/MWh
 */
function planHours(tariffType, pumpHours, dayPrices) {
  if (tariffType === "ptf" && dayPrices) {
    return cheapestMarketHours(dayPrices, pumpHours);
  }

  return cheapestHours(pumpHours);
}

/**
 * Price of each clock hour in TL/kWh under the farmer's tariff.
 * @param {TariffType} tariffType @param {Rates} rates @param {number[]} [dayPrices] market price, TL/MWh
 */
function hourlyRates(tariffType, rates, dayPrices) {
  return Array.from({ length: 24 }, (_, hour) => {
    if (tariffType === "ptf" && dayPrices) {
      return dayPrices[hour] / 1000;
    }

    return tariffType === "single" ? rates.single : rates[bandOf(hour)];
  });
}

/**
 * @param {TariffType} tariffType @param {number[]} hours @param {number} pumpKw @param {Rates} rates
 * @param {number[]} [dayPrices] market price, TL/MWh
 */
function dailyCost(tariffType, hours, pumpKw, rates, dayPrices) {
  const hourRates = hourlyRates(tariffType, rates, dayPrices);

  return hours.reduce((total, hour) => total + pumpKw * hourRates[hour], 0);
}

/** How many of the predicted hours were among the truly cheapest ones. @param {number[]} predicted @param {number[]} actual */
function overlapCount(predicted, actual) {
  const actualSet = new Set(actual);

  return predicted.filter((hour) => actualSet.has(hour)).length;
}

/** Merges clock hours into ranges; a block that crosses midnight stays one range. @param {number[]} hours */
function hourRanges(hours) {
  const selected = new Set(hours);

  if (selected.size === 0) {
    return [];
  }

  if (selected.size === 24) {
    return [{ start: 0, end: 24 }];
  }

  const ranges = [];

  for (let hour = 0; hour < 24; hour += 1) {
    const startsBlock = selected.has(hour) && !selected.has((hour + 23) % 24);

    if (startsBlock) {
      let length = 1;

      while (selected.has((hour + length) % 24)) {
        length += 1;
      }

      ranges.push({ start: hour, end: (hour + length) % 24 });
    }
  }

  return ranges.sort((a, b) => ((a.start - NIGHT_START + 24) % 24) - ((b.start - NIGHT_START + 24) % 24));
}

/** @param {number} hour */
function clock(hour) {
  return `${String(hour % 24).padStart(2, "0")}:00`;
}

/** @param {number[]} hours */
function rangesText(hours) {
  return hourRanges(hours)
    .map((range) => `${clock(range.start)}-${clock(range.end)}`)
    .join(" ve ");
}

const MARKET_POND_HOURS = 6;

/**
 * Season energy cost of the same pumped water for every option: regulated (EPDK) tariffs and the hourly (PTF) contract.
 * @param {{ pumpKw: number, pumpHours: number, habit: Habit, tariffType: TariffType }} farm
 * @param {Rates} rates @param {number} seasonDays @param {Record<string, number[]>} pricesByDay
 */
function seasonOptions(farm, rates, seasonDays, pricesByDay) {
  const seasonKwh = farm.pumpKw * farm.pumpHours * seasonDays;
  const nowHours = habitHours(farm.habit, farm.pumpHours);
  const habitCost = seasonDays * dailyCost("three", nowHours, farm.pumpKw, rates);
  const nightFirstCost = seasonDays * dailyCost("three", cheapestHours(farm.pumpHours), farm.pumpKw, rates);
  const fitsInNight = farm.pumpHours <= BAND_HOURS.night;
  const days = Object.values(pricesByDay);
  const marketCost = days.reduce(
    (total, prices) =>
      total + dailyCost("ptf", cheapestMarketHours(prices, farm.pumpHours), farm.pumpKw, rates, prices),
    0,
  );
  const marketHabitCost = days.reduce(
    (total, prices) => total + dailyCost("ptf", nowHours, farm.pumpKw, rates, prices),
    0,
  );
  const options = [
    { key: "single", group: "epdk", label: "EPDK tek zamanlı", cost: seasonKwh * rates.single },
  ];

  if (habitCost - nightFirstCost > 1) {
    options.push({
      key: "habit",
      group: "epdk",
      label: "EPDK üç zamanlı, şimdiki saatleriniz",
      cost: habitCost,
    });
  }

  options.push({
    key: "nightFirst",
    group: "epdk",
    label: fitsInNight ? "EPDK üç zamanlı, tamamı gece" : "EPDK üç zamanlı, önce gece",
    cost: nightFirstCost,
  });

  if (farm.tariffType === "ptf" && marketHabitCost - marketCost > 1) {
    options.push({
      key: "marketHabit",
      group: "ptf",
      label: "PTF sözleşmesi, şimdiki saatleriniz",
      cost: marketHabitCost,
    });
  }

  options.push({ key: "market", group: "ptf", label: "PTF sözleşmesi, en ucuz saatler", cost: marketCost });

  if (farm.pumpHours > MARKET_POND_HOURS) {
    const dailyKwh = farm.pumpKw * farm.pumpHours;
    const pondCost = days.reduce((total, prices) => {
      const cheapest = cheapestMarketHours(prices, MARKET_POND_HOURS);
      const meanPrice = cheapest.reduce((sum, hour) => sum + prices[hour], 0) / MARKET_POND_HOURS;

      return total + (dailyKwh * meanPrice) / 1000;
    }, 0);

    options.push({
      key: "marketPond",
      group: "ptf",
      label: `PTF sözleşmesi ve havuz, ${MARKET_POND_HOURS} saat`,
      cost: pondCost,
    });
  }

  let currentKey = "single";

  if (farm.tariffType === "three") {
    currentKey = habitCost - nightFirstCost > 1 ? "habit" : "nightFirst";
  } else if (farm.tariffType === "ptf") {
    currentKey = marketHabitCost - marketCost > 1 ? "marketHabit" : "market";
  }

  return { options, currentKey, seasonKwh };
}

/** Pump power needed to move the same daily water within the pond hours. @param {number} pumpKw @param {number} pumpHours */
function pondPumpKw(pumpKw, pumpHours) {
  return Math.ceil((pumpKw * pumpHours) / MARKET_POND_HOURS);
}

/**
 * @param {{ key: string, cost: number }[]} options
 * @param {{ pumpKw: number, pumpHours: number }} farm
 * @returns {string | null}
 */
function pondNote(options, farm) {
  const market = options.find((option) => option.key === "market");
  const pond = options.find((option) => option.key === "marketPond");

  if (!market || !pond) {
    return null;
  }

  return `Havuzla aynı su günün en ucuz ${MARKET_POND_HOURS} saatine sığar: PTF sözleşmesinde sezonda ${formatLira(market.cost - pond.cost)} daha az. Bunun için yaklaşık ${pondPumpKw(farm.pumpKw, farm.pumpHours)} kW pompa gerekir.`;
}

/** @param {number} amount */
function formatLira(amount) {
  return `${Math.round(amount).toLocaleString("tr-TR")} TL`;
}

const MONTHS = "Ocak Şubat Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık".split(" ");
const WEEKDAYS_SHORT = "Paz Pzt Sal Çar Per Cum Cmt".split(" ");
const WEEKDAYS = "Pazar Pazartesi Salı Çarşamba Perşembe Cuma Cumartesi".split(" ");

/** @param {string} isoDate */
function formatDay(isoDate) {
  const date = new Date(`${isoDate}T12:00:00`);

  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${WEEKDAYS[date.getDay()]}`;
}

/** Returns the number as 05XXXXXXXXX, or null when it is not a Turkish mobile number. @param {string} input */
function normalizePhone(input) {
  const digits = input.replace(/\D/g, "");
  const national = digits.length === 10 ? `0${digits}` : digits;

  return /^05\d{9}$/.test(national) ? national : null;
}

/** @param {string} phone normalized number */
function formatPhone(phone) {
  return `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7, 9)} ${phone.slice(9)}`;
}

/** @param {string} isoDate */
function formatDayShort(isoDate) {
  const date = new Date(`${isoDate}T12:00:00`);

  return `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)} ${WEEKDAYS_SHORT[date.getDay()]}`;
}

/**
 * @param {{ isoDate: string, hours: number[], savingTl: number, irrigate: boolean }} plan
 */
function farmerMessage(plan) {
  const parts = [`${formatDay(plan.isoDate)}: sulamayı ${rangesText(plan.hours)} arasında yapın.`];

  parts.push("Elektriğin en ucuz saatleri bunlar.");

  if (plan.savingTl >= 1) {
    parts.push(`Şimdiki saatlerinize göre ${formatLira(plan.savingTl)} az ödersiniz.`);
  }

  if (plan.irrigate) {
    parts.push("Örnek parselde bugün sulama günü.");
  }

  return parts.join(" ");
}

/**
 * Season average of how many predicted hours were truly among the cheapest.
 * @param {Record<string, number[]>} ranking @param {Record<string, number[]>} pricesByDay @param {number} pumpHours
 */
function meanForecastOverlap(ranking, pricesByDay, pumpHours) {
  const days = Object.keys(ranking).filter((day) => pricesByDay[day]);
  const total = days.reduce(
    (sum, day) =>
      sum + overlapCount(ranking[day].slice(0, pumpHours), cheapestMarketHours(pricesByDay[day], pumpHours)),
    0,
  );

  return days.length > 0 ? total / days.length : 0;
}

const api = {
  BAND_HOURS,
  BAND_ORDER,
  bandOf,
  cheapestHours,
  cheapestMarketHours,
  planHours,
  hourlyRates,
  habitHours,
  dailyCost,
  overlapCount,
  meanForecastOverlap,
  hourRanges,
  rangesText,
  clock,
  seasonOptions,
  pondPumpKw,
  pondNote,
  formatLira,
  formatDay,
  formatDayShort,
  normalizePhone,
  formatPhone,
  farmerMessage,
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = api;
}

if (typeof window !== "undefined") {
  /** @type {any} */ (window).AppLogic = api;
}
