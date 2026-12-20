import data from "../data/app-data.json" with { type: "json" };

import { createApp } from "./app.js";
import { config } from "./config.js";
import { indexAppData } from "./store.js";

// Sunucusuz ortam için hazır uygulama: veri paketle birlikte gelir, dinleme yapılmaz.
export const app = createApp(config, { data: indexAppData(data) });
