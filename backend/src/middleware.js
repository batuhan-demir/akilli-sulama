import { ApiError } from "./services.js";

const TARIFF_TYPES = new Set(["single", "three", "ptf"]);
const HABITS = new Set(["night", "day", "evening"]);
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_NAME_LENGTH = 24;

/** @param {ReturnType<import("./services.js").createServices>} services */
export function requireAuth(services) {
  return (request, _response, next) => {
    const header = request.get("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";

    request.user = services.userByToken(token);
    next();
  };
}

/** Accepts only the documented profile fields and rejects anything out of range. */
export function parseProfile(body) {
  const name = typeof body?.name === "string" ? body.name.replace(/[\u0000-\u001f<>]/g, "").trim() : "";
  const farm = body?.farm ?? {};
  const pumpKw = Number(farm.pumpKw);
  const pumpHours = Number(farm.pumpHours);

  if (!name || name.length > MAX_NAME_LENGTH) {
    throw new ApiError(400, "invalid_name", "Adınızı yazın (en çok 24 karakter).");
  }

  if (!Number.isFinite(pumpKw) || pumpKw < 1 || pumpKw > 1000) {
    throw new ApiError(400, "invalid_pump_kw", "Pompa gücü 1 ile 1000 kW arasında olmalı.");
  }

  if (!Number.isInteger(pumpHours) || pumpHours < 1 || pumpHours > 24) {
    throw new ApiError(400, "invalid_pump_hours", "Günlük çalışma 1 ile 24 saat arasında olmalı.");
  }

  if (!TARIFF_TYPES.has(farm.tariffType) || !HABITS.has(farm.habit)) {
    throw new ApiError(400, "invalid_farm", "Tarife ya da çalışma saati seçimi geçersiz.");
  }

  return { name, farm: { pumpKw, pumpHours, tariffType: farm.tariffType, habit: farm.habit } };
}

/** @param {unknown} value */
export function parseDate(value) {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "string" || !DATE_PATTERN.test(value)) {
    throw new ApiError(400, "invalid_date", "Tarih YYYY-AA-GG biçiminde olmalı.");
  }

  return value;
}

const MAX_MESSAGE_LENGTH = 500;
const MAX_HISTORY = 12;

/** Validates one assistant request: the question, the recent turns and the open day. */
export function parseAssistantRequest(body) {
  const message = typeof body?.message === "string" ? body.message.trim() : "";

  if (!message || message.length > MAX_MESSAGE_LENGTH) {
    throw new ApiError(400, "invalid_message", "Sorunuzu yazın (en çok 500 karakter).");
  }

  const turns = Array.isArray(body.history) ? body.history.slice(-MAX_HISTORY) : [];
  const history = turns
    .filter(
      (turn) =>
        (turn?.role === "user" || turn?.role === "assistant") &&
        typeof turn.text === "string" &&
        turn.text.trim(),
    )
    .map((turn) => ({ role: turn.role, text: turn.text.slice(0, 1000) }));

  // Konuşma kullanıcı mesajıyla başlamalı; baştaki yardımcı karşılamasını at.
  while (history.length > 0 && history[0].role !== "user") {
    history.shift();
  }

  return { message, history, date: parseDate(body.date) };
}

export function notFound(_request, _response, next) {
  next(new ApiError(404, "not_found", "Bu adres yok."));
}

// eslint-disable-next-line no-unused-vars -- Express hata işleyicisini dört parametreyle tanır
export function errorHandler(error, _request, response, _next) {
  if (error instanceof ApiError) {
    response.status(error.status).json({ error: { code: error.code, message: error.message } });

    return;
  }

  if (error.type === "entity.parse.failed" || error.type === "entity.too.large") {
    response.status(400).json({ error: { code: "invalid_body", message: "İstek gövdesi okunamadı." } });

    return;
  }

  console.error("request failed", error);
  response.status(500).json({ error: { code: "internal", message: "Beklenmeyen bir hata oldu." } });
}
