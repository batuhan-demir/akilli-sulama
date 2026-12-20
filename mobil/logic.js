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
 * @typedef {"single" | "three"} TariffType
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

/** @param {TariffType} tariffType @param {number[]} hours @param {number} pumpKw @param {Rates} rates */
function dailyCost(tariffType, hours, pumpKw, rates) {
  if (tariffType === "single") {
    return hours.length * pumpKw * rates.single;
  }

  return hours.reduce((total, hour) => total + pumpKw * rates[bandOf(hour)], 0);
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

/**
 * Season energy cost of the same pumped water for every option the farmer can choose today.
 * @param {{ pumpKw: number, pumpHours: number, habit: Habit, tariffType: TariffType }} farm
 * @param {Rates} rates @param {number} seasonDays
 */
function seasonOptions(farm, rates, seasonDays) {
  const seasonKwh = farm.pumpKw * farm.pumpHours * seasonDays;
  const habitCost =
    seasonDays * dailyCost("three", habitHours(farm.habit, farm.pumpHours), farm.pumpKw, rates);
  const nightFirstCost = seasonDays * dailyCost("three", cheapestHours(farm.pumpHours), farm.pumpKw, rates);
  const fitsInNight = farm.pumpHours <= BAND_HOURS.night;
  const options = [{ key: "single", label: "Tek zamanlı tarife", cost: seasonKwh * rates.single }];

  if (habitCost - nightFirstCost > 1) {
    options.push({ key: "habit", label: "Üç zamanlı, şimdiki saatleriniz", cost: habitCost });
  }

  options.push({
    key: "nightFirst",
    label: fitsInNight ? "Üç zamanlı, tamamı gece" : "Üç zamanlı, önce gece",
    cost: nightFirstCost,
  });

  if (!fitsInNight) {
    options.push({ key: "pond", label: "Üç zamanlı ve havuz, tamamı gece", cost: seasonKwh * rates.night });
  }

  const currentKey =
    farm.tariffType === "single" ? "single" : habitCost - nightFirstCost > 1 ? "habit" : "nightFirst";

  return { options, currentKey, seasonKwh };
}

/** Pump power needed to move the same daily water within the night band. @param {number} pumpKw @param {number} pumpHours */
function pondPumpKw(pumpKw, pumpHours) {
  return Math.ceil((pumpKw * pumpHours) / BAND_HOURS.night);
}

/** @param {number} amount */
function formatLira(amount) {
  return `${Math.round(amount).toLocaleString("tr-TR")} TL`;
}

const MONTHS = "Ocak Şubat Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık".split(" ");
const WEEKDAYS = "Pazar Pazartesi Salı Çarşamba Perşembe Cuma Cumartesi".split(" ");

/** @param {string} isoDate */
function formatDay(isoDate) {
  const date = new Date(`${isoDate}T12:00:00`);

  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${WEEKDAYS[date.getDay()]}`;
}

/**
 * @param {{ isoDate: string, hours: number[], savingTl: number, irrigate: boolean }} plan
 */
function farmerMessage(plan) {
  const parts = [`${formatDay(plan.isoDate)}: pompanızı ${rangesText(plan.hours)} arasında çalıştırın.`];

  parts.push("Elektriğin en ucuz saatleri bunlar.");

  if (plan.savingTl >= 1) {
    parts.push(`Şimdiki saatlerinize göre ${formatLira(plan.savingTl)} az ödersiniz.`);
  }

  if (plan.irrigate) {
    parts.push("Örnek parselde bugün sulama günü.");
  }

  return parts.join(" ");
}

const api = {
  BAND_HOURS,
  BAND_ORDER,
  bandOf,
  cheapestHours,
  habitHours,
  dailyCost,
  hourRanges,
  rangesText,
  clock,
  seasonOptions,
  pondPumpKw,
  formatLira,
  formatDay,
  farmerMessage,
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = api;
}

if (typeof window !== "undefined") {
  /** @type {any} */ (window).AppLogic = api;
}
