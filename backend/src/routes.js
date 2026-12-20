import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import { parseAssistantRequest, parseDate, parseProfile, requireAuth } from "./middleware.js";

const TOO_MANY = {
  error: { code: "rate_limited", message: "Çok fazla istek. Biraz sonra yeniden deneyin." },
};

/**
 * @param {ReturnType<import("./services.js").createServices>} services
 * @param {ReturnType<import("./assistant.js").createAssistant>} assistant
 * @param {typeof import("./config.js").config} config
 */
export function createRouter(services, assistant, config) {
  const router = Router();
  const auth = requireAuth(services);
  const limiterOptions = { standardHeaders: "draft-7", legacyHeaders: false, message: TOO_MANY };

  router.use(rateLimit({ ...config.apiRateLimit, ...limiterOptions }));

  router.get("/meta", (_request, response) => {
    response.json(services.meta());
  });

  router.post(
    "/auth/code",
    rateLimit({ ...config.authRateLimit, ...limiterOptions }),
    (request, response) => {
      response.json(services.requestCode(request.body?.phone));
    },
  );

  router.post(
    "/auth/verify",
    rateLimit({ ...config.authRateLimit, ...limiterOptions }),
    (request, response) => {
      response.json(services.verifyCode(request.body?.phone, request.body?.code));
    },
  );

  router.get("/me", auth, (request, response) => {
    response.json(services.publicUser(request.user));
  });

  router.put("/me", auth, (request, response) => {
    response.json(services.updateProfile(request.user, parseProfile(request.body)));
  });

  router.get("/plan", auth, (request, response) => {
    response.json(services.plan(request.user, parseDate(request.query.date)));
  });

  router.get("/forecast", auth, (request, response) => {
    response.json(services.liveForecast(request.user));
  });

  router.get("/season", auth, (request, response) => {
    response.json(services.season(request.user));
  });

  router.get("/assistant/starters", auth, (request, response) => {
    response.json(assistant.starters(request.user, parseDate(request.query.date) ?? services.defaultDay()));
  });

  router.post(
    "/assistant",
    rateLimit({ ...config.assistantRateLimit, ...limiterOptions }),
    auth,
    async (request, response) => {
      const input = parseAssistantRequest(request.body);

      response.json(
        await assistant.reply(request.user, { ...input, date: input.date ?? services.defaultDay() }),
      );
    },
  );

  return router;
}
