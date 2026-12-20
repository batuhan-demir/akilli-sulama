import express from "express";
import helmet from "helmet";

import { createAssistant } from "./assistant.js";
import { errorHandler, notFound } from "./middleware.js";
import { createRouter } from "./routes.js";
import { createServices } from "./services.js";
import { createUserStore, loadAppData } from "./store.js";

/**
 * @param {typeof import("./config.js").config} config
 * @param {{ data?: any }} [preloaded] figures already loaded by the caller (serverless bundles import them)
 */
export function createApp(config, preloaded = {}) {
  const app = express();
  const services = createServices({
    data: preloaded.data ?? loadAppData(config.dataFile),
    users: createUserStore(config.usersFile),
    config,
  });

  app.disable("x-powered-by");

  if (config.trustProxy) {
    app.set("trust proxy", 1);
  }

  app.use(
    helmet(
      config.forceHttps
        ? {}
        : {
            contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
            strictTransportSecurity: false,
          },
    ),
  );
  app.use(express.json({ limit: "10kb" }));

  app.get("/health", (_request, response) => {
    response.json({ ok: true });
  });

  const assistant = createAssistant({ services, config });

  app.use("/api", createRouter(services, assistant, config), notFound);
  app.use(express.static(config.webDir, { index: "index.html", dotfiles: "ignore" }));
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
