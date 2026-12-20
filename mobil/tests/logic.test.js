"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");

const logic = require("../logic.js");

const RATES = { single: 2.333838, night: 0.894874, day: 2.428304, peak: 4.228933, distribution: 2.037247 };
const SEASON_DAYS = 169;
const FARM = { pumpKw: 75, pumpHours: 10, habit: "night", tariffType: "single" };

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

test("cheapest hours form one block from 22:00", () => {
  assert.equal(logic.rangesText(logic.cheapestHours(10)), "22:00-08:00");
  assert.equal(logic.rangesText(logic.cheapestHours(6)), "22:00-04:00");
});

test("ranges keep separate blocks apart", () => {
  assert.equal(logic.rangesText([22, 23, 0, 1, 12, 13]), "22:00-02:00 ve 12:00-14:00");
});

test("season costs match the Python tariff module", () => {
  const { options, currentKey } = logic.seasonOptions(FARM, RATES, SEASON_DAYS);
  const cost = Object.fromEntries(options.map((option) => [option.key, Math.round(option.cost)]));

  assert.deepEqual(cost, { single: 295814, nightFirst: 152298, pond: 113425 });
  assert.equal(currentKey, "single");
});

test("an evening habit on the three-rate tariff costs more than single rate", () => {
  const { options, currentKey } = logic.seasonOptions(
    { ...FARM, habit: "evening", tariffType: "three" },
    RATES,
    SEASON_DAYS,
  );
  const cost = Object.fromEntries(options.map((option) => [option.key, option.cost]));

  assert.equal(currentKey, "habit");
  assert.ok(cost.habit > cost.single);
});

test("short pumping fits in the night band without a pond", () => {
  const { options } = logic.seasonOptions({ ...FARM, pumpHours: 8 }, RATES, SEASON_DAYS);

  assert.deepEqual(
    options.map((option) => option.key),
    ["single", "nightFirst"],
  );
});

test("a night farmer on the three-rate tariff saves nothing by replanning", () => {
  const habit = logic.dailyCost("three", logic.habitHours("night", 10), 75, RATES);
  const plan = logic.dailyCost("three", logic.cheapestHours(10), 75, RATES);

  assert.equal(Math.round(habit - plan), 0);
});

test("the farmer message states day, hours and saving", () => {
  const message = logic.farmerMessage({
    isoDate: "2026-07-17",
    hours: logic.cheapestHours(10),
    savingTl: 1690,
    irrigate: true,
  });

  assert.match(message, /^17 Temmuz Cuma: pompanızı 22:00-08:00 arasında/);
  assert.match(message, /1\.690 TL az/);
  assert.match(message, /sulama günü/);
});

test("pond pump power moves the same water in eight hours", () => {
  assert.equal(logic.pondPumpKw(75, 10), 94);
});
