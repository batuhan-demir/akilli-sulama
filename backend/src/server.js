import { createApp } from "./app.js";
import { config } from "./config.js";

if (config.usesDevSecret) {
  console.warn("TOKEN_SECRET is not set; using the development secret");
}

createApp(config).listen(config.port, config.host, () => {
  console.log(`api listening on http://${config.host}:${config.port}`);
});
