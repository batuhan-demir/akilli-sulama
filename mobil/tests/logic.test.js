"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const logic = require("../logic.js");

// data.js tarayıcı betiğidir; testte aynı veriyi okumak için window taklidi yeterli.
const fakeWindow = {};

new Function("window", fs.readFileSync(path.join(__dirname, "..", "data.js"), "utf8"))(fakeWindow);

const DATA = fakeWindow.APP_DATA;
const RATES = DATA.tariff;
const SEASON_DAYS = DATA.seasonDays;
const FARM = { pumpKw: 75, pumpHours: 10, habit: "night", tariffType: "single" };

function seasonCosts(farm) {
  const { options, currentKey } = logic.seasonOptions(farm, RATES, SEASON_DAYS, DATA.prices);
  const cost = Object.fromEntries(options.map((option) => [option.key, Math.round(option.cost)]));

  return { options, currentKey, cost };
}

test("three-rate bands follow the official clock", () => {
  assert.deepEqual([22, 5, 6, 16, 17, 21].map(logic.bandOf), [
    "night",
    "night",
    "day",
    "day",
    "peak",
    "peak",
  ]);
});

test("cheapest regulated hours form one block from 22:00", () => {
  assert.equal(logic.rangesText(logic.cheapestHours(10)), "22:00-08:00");
  assert.equal(logic.rangesText(logic.cheapestHours(6)), "22:00-04:00");
});

test("ranges keep separate blocks apart", () => {
  assert.equal(logic.rangesText([22, 23, 0, 1, 12, 13]), "22:00-02:00 ve 12:00-14:00");
});

test("season costs match the Python analyses", () => {
  const { cost, currentKey } = seasonCosts(FARM);

  assert.deepEqual(cost, {
    single: 295814,
    nightFirst: 152298,
    market: 144099,
    marketPond: 121537,
  });
  assert.equal(currentKey, "single");
});

test("an evening habit on the three-rate tariff costs more than single rate", () => {
  const { cost, currentKey } = seasonCosts({ ...FARM, habit: "evening", tariffType: "three" });

  assert.equal(currentKey, "habit");
  assert.ok(cost.habit > cost.single);
});

test("short pumping fits in the night band without a pond", () => {
  const { options } = seasonCosts({ ...FARM, pumpHours: 6 });

  assert.deepEqual(
    options.map((option) => option.key),
    ["single", "nightFirst", "market"],
  );
});

test("a night farmer on the three-rate tariff saves nothing by replanning", () => {
  const habit = logic.dailyCost("three", logic.habitHours("night", 10), 75, RATES);
  const plan = logic.dailyCost("three", logic.cheapestHours(10), 75, RATES);

  assert.equal(Math.round(habit - plan), 0);
});

test("the hourly contract picks the cheapest market hours of the day", () => {
  const hours = logic.planHours("ptf", 10, DATA.prices["2026-07-17"]);

  assert.deepEqual(
    [...hours].sort((a, b) => a - b),
    [6, 7, 8, 9, 10, 11, 12, 13, 15, 16],
  );
  assert.equal(logic.rangesText(hours), "06:00-14:00 ve 15:00-17:00");
});

test("a farmer on the hourly contract sees the cost of the current hours", () => {
  const { cost, currentKey } = seasonCosts({ ...FARM, tariffType: "ptf" });

  assert.equal(currentKey, "marketHabit");
  assert.equal(cost.marketHabit, 248572);
});

test("the forecast names most of the truly cheapest hours", () => {
  const days = Object.keys(DATA.forecastRanking);
  const hits = days.map((day) =>
    logic.overlapCount(
      DATA.forecastRanking[day].slice(0, 10),
      logic.cheapestMarketHours(DATA.prices[day], 10),
    ),
  );
  const mean = hits.reduce((sum, value) => sum + value, 0) / hits.length;

  assert.ok(mean > 8 && mean < 8.5, `mean overlap ${mean}`);
});

test("the farmer message states day, hours and saving", () => {
  const message = logic.farmerMessage({
    isoDate: "2026-07-17",
    hours: logic.cheapestHours(10),
    savingTl: 1690,
    irrigate: true,
  });

  assert.match(message, /^17 Temmuz Cuma: sulamayı 22:00-08:00 arasında yapın/);
  assert.match(message, /1\.690 TL az/);
  assert.match(message, /sulama günü/);
});

test("pond pump power moves the same water in six hours", () => {
  assert.equal(logic.pondPumpKw(75, 10), 125);
});

test("the pond note compares the market contract with and without a pond", () => {
  const { options } = seasonCosts(FARM);

  assert.equal(
    logic.pondNote(options, FARM),
    "Havuzla aynı su günün en ucuz 6 saatine sığar: PTF sözleşmesinde sezonda 22.562 TL daha az. Bunun için yaklaşık 125 kW pompa gerekir.",
  );
  assert.equal(logic.pondNote(seasonCosts({ ...FARM, pumpHours: 6 }).options, FARM), null);
});

test("phone numbers are accepted only in the Turkish mobile format", () => {
  assert.equal(logic.normalizePhone("0532 123 45 67"), "05321234567");
  assert.equal(logic.normalizePhone("532 123 45 67"), "05321234567");
  assert.equal(logic.normalizePhone("0212 123 45 67"), null);
  assert.equal(logic.normalizePhone("0532 123"), null);
  assert.equal(logic.formatPhone("05321234567"), "0532 123 45 67");
});
