"use strict";

// Vercel işlevi: /api ve /health istekleri Express uygulamasına gider.
// logic.js burada açıkça istenir ki paketleyici onu işlevin içine koysun.
require("../logic.js");

let appPromise;

module.exports = async function handler(request, response) {
  appPromise ??= import("../../backend/src/serverless.js").then((serverless) => serverless.app);

  const app = await appPromise;

  return app(request, response);
};
