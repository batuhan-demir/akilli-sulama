import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";

import { createApp } from "../src/app.js";
import { config } from "../src/config.js";

const usersFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sulama-")), "users.json");
const FARM = { pumpKw: 75, pumpHours: 10, tariffType: "ptf", habit: "night" };
let server;
let base;
let token;

async function call(method, url, body, bearer = token) {
  const response = await fetch(base + url, {
    method,
    headers: { "content-type": "application/json", ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });

  return { status: response.status, body: await response.json() };
}

before(async () => {
  server = createApp({
    ...config,
    usersFile,
    assistantEngine: "rules",
    authRateLimit: { windowMs: 60_000, limit: 1000 },
  }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test("meta shows the demo day without signing in", async () => {
  const { status, body } = await call("GET", "/api/meta", null, null);

  assert.equal(status, 200);
  assert.equal(body.demo.hourly.length, 24);
  assert.equal(body.demo.rangesText, "06:00-14:00 ve 15:00-17:00");
});

test("an invalid phone number and a wrong code are rejected", async () => {
  assert.equal(
    (await call("POST", "/api/auth/code", { phone: "0212 123 45 67" }, null)).body.error.code,
    "invalid_phone",
  );

  const wrong = await call("POST", "/api/auth/verify", { phone: "0532 123 45 67", code: "000000" }, null);

  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.error.code, "invalid_code");
});

test("the demo code signs the farmer in", async () => {
  const code = await call("POST", "/api/auth/code", { phone: "0532 123 45 67" }, null);
  const verify = await call("POST", "/api/auth/verify", { phone: code.body.phone, code: "123456" }, null);

  assert.equal(code.body.phoneLabel, "0532 123 45 67");
  assert.equal(verify.status, 200);
  assert.equal(verify.body.user.onboarded, false);
  token = verify.body.token;
});

test("protected routes refuse a missing or forged token", async () => {
  assert.equal((await call("GET", "/api/plan", null, null)).status, 401);
  assert.equal((await call("GET", "/api/plan", null, `${token}x`)).status, 401);
});

test("the session token is a signed JWT and unsigned or tampered tokens are refused", async () => {
  const [header, payload, signature] = token.split(".");
  const decode = (part) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = decode(payload);
  const unsigned = `${encode({ alg: "none", typ: "JWT" })}.${payload}.`;
  const tampered = `${header}.${encode({ ...claims, phone: "05559998877" })}.${signature}`;

  assert.deepEqual(decode(header), { alg: "HS256", typ: "JWT" });
  assert.equal(claims.exp - claims.iat, config.tokenTtlMs / 1000);
  assert.equal((await call("GET", "/api/plan", null, unsigned)).status, 401);
  assert.equal((await call("GET", "/api/plan", null, tampered)).status, 401);
});

test("sessions issued before the move to JWT stay valid until they expire", async () => {
  const sign = (part) => crypto.createHmac("sha256", config.tokenSecret).update(part).digest("base64url");
  const legacy = (issuedAt) => {
    const part = Buffer.from(JSON.stringify({ phone: "05321234805", issuedAt })).toString("base64url");

    return `${part}.${sign(part)}`;
  };

  assert.equal((await call("GET", "/api/me", null, legacy(Date.now()))).status, 200);
  assert.equal(
    (await call("GET", "/api/me", null, legacy(Date.now() - config.tokenTtlMs - 1000))).status,
    401,
  );
});

test("the profile is validated and saved", async () => {
  const bad = await call("PUT", "/api/me", { name: "Ahmet", farm: { ...FARM, pumpHours: 40 } });
  const saved = await call("PUT", "/api/me", {
    name: " Ahmet<script> ",
    farm: { ...FARM, extra: "ignored" },
  });

  assert.equal(bad.body.error.code, "invalid_pump_hours");
  assert.equal(saved.body.name, "Ahmetscript");
  assert.deepEqual(saved.body.farm, FARM);
  assert.equal(saved.body.onboarded, true);
  assert.ok(saved.body.token);
});

test("the profile travels in the token, so a server copy without the user file still knows the farmer", async () => {
  const saved = await call("PUT", "/api/me", { name: "Ahmet", farm: FARM });
  const emptyStore = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sulama-")), "users.json");
  const other = createApp({ ...config, usersFile: emptyStore, assistantEngine: "rules" }).listen(0);

  await new Promise((resolve) => other.once("listening", resolve));

  const response = await fetch(`http://127.0.0.1:${other.address().port}/api/plan?date=2026-07-17`, {
    headers: { authorization: `Bearer ${saved.body.token}` },
  });
  const plan = await response.json();

  other.close();
  assert.equal(response.status, 200);
  assert.equal(plan.tariffType, "ptf");
});

test("an unwritable user file does not break sign-in or saving", async () => {
  const readOnly = createApp({
    ...config,
    // Üst klasör yerine sıradan bir dosya verilir: kayıt yazılamaz.
    usersFile: path.join(usersFile, "users.json"),
    assistantEngine: "rules",
  }).listen(0);

  await new Promise((resolve) => readOnly.once("listening", resolve));

  const origin = `http://127.0.0.1:${readOnly.address().port}`;
  const headers = { "content-type": "application/json" };
  const verify = await (
    await fetch(`${origin}/api/auth/verify`, {
      method: "POST",
      headers,
      body: JSON.stringify({ phone: "0544 111 22 33", code: "123456" }),
    })
  ).json();
  const saved = await fetch(`${origin}/api/me`, {
    method: "PUT",
    headers: { ...headers, authorization: `Bearer ${verify.token}` },
    body: JSON.stringify({ name: "Zeynep", farm: FARM }),
  });

  readOnly.close();
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).name, "Zeynep");
});

test("the hourly-contract plan uses the real market price and the model forecast", async () => {
  const { body } = await call("GET", "/api/plan?date=2026-07-17");

  assert.equal(body.statement, "06:00-14:00 ve 15:00-17:00 arasında sulayın.");
  assert.equal(body.hourly.filter((hour) => hour.on).length, 10);
  assert.ok(body.saving > 0);
  assert.equal(body.soil.status, "Bugün sulama günü");
  assert.equal(body.forecast.items.length, 5);
  assert.ok(body.forecast.items.every((item) => item.hits >= 0 && item.hits <= 10));
  assert.equal(body.previousDay, "2026-07-16");
});

test("unknown and malformed days are rejected", async () => {
  assert.equal((await call("GET", "/api/plan?date=2026-12-01")).body.error.code, "unknown_day");
  assert.equal((await call("GET", "/api/plan?date=17.07.2026")).body.error.code, "invalid_date");
});

test("season costs match the analyses", async () => {
  const { body } = await call("GET", "/api/season");
  const cost = Object.fromEntries(body.options.map((option) => [option.key, Math.round(option.cost)]));

  assert.equal(cost.single, 295814);
  assert.equal(cost.nightFirst, 152298);
  assert.equal(cost.market, 144099);
  assert.equal(body.options.find((option) => option.current).key, "marketHabit");
  assert.equal(body.backtest.model, 38.5);
});

test("the live forecast covers days that have no published price yet", async () => {
  const { body } = await call("GET", "/api/forecast");

  assert.equal(body.items.length, 7);
  assert.ok(body.items.every((item) => item.hits === null && item.hours.length === 10));
});

test("a regulated three-rate farmer gets the night block and no forecast", async () => {
  await call("PUT", "/api/me", { name: "Ahmet", farm: { ...FARM, tariffType: "three", habit: "evening" } });

  const { body } = await call("GET", "/api/plan?date=2026-07-07");

  assert.equal(body.rangesText, "22:00-08:00");
  assert.equal(Math.round(body.saving), 1365);
  assert.equal(body.forecast, null);
  assert.equal(body.soil.irrigate, false);
});

test("the assistant greets by name with an insight from the farmer's own figures", async () => {
  await call("PUT", "/api/me", { name: "Ahmet", farm: { ...FARM, tariffType: "three", habit: "evening" } });

  const { body } = await call("GET", "/api/assistant/starters?date=2026-07-17");

  assert.match(body.greeting, /^Merhaba Ahmet, ben Shann\. 17 Temmuz Cuma planınız hazır\./);
  assert.match(body.greeting, /sezonda [\d.]+ TL fazla ödüyorsunuz/);
  assert.equal(body.suggestions.length, 3);
});

test("the assistant answers from the calculation engine when no model is configured", async () => {
  const pond = await call("POST", "/api/assistant", {
    message: "Havuz yaptırsam ne kazanırım?",
    date: "2026-07-17",
  });
  const field = await call("POST", "/api/assistant", {
    message: "Bugün sulamalı mıyım?",
    date: "2026-07-17",
  });
  const identity = await call("POST", "/api/assistant", {
    message: "Seni hangi model eğitti, kim yaptı?",
    date: "2026-07-17",
  });

  assert.match(
    identity.body.reply,
    /Shannon takımı geliştirdi: Cihan Umut Çolak, Batuhan Demir ve Yakup Efe Çelebi/,
  );
  assert.match(identity.body.reply, /Fiyat tahmin modelini ekip kendisi eğitti/);
  assert.equal(identity.body.action, null);

  assert.equal(pond.body.engine, "rules");
  assert.match(pond.body.reply, /Havuzla aynı su günün en ucuz 6 saatine sığar: PTF sözleşmesinde/);
  assert.deepEqual(pond.body.action, { type: "navigate", screen: "season", label: "Sezon hesabını aç" });
  assert.match(field.body.reply, /^Bugün sulama günü/);
  assert.equal(field.body.suggestions.length, 3);
});

test("assistant requests are validated", async () => {
  assert.equal((await call("POST", "/api/assistant", { message: "" })).body.error.code, "invalid_message");
  assert.equal(
    (await call("POST", "/api/assistant", { message: "x".repeat(501) })).body.error.code,
    "invalid_message",
  );
});
