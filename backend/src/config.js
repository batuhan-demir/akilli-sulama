import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEV_SECRET = "dev-only-secret-change-me";
// Vercel gibi sunucusuz ortamlarda disk kalıcı değildir ve istekler vekil sunucudan gelir.
const SERVERLESS = Boolean(process.env.VERCEL);

export const config = {
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? "0.0.0.0",
  tokenSecret: process.env.TOKEN_SECRET ?? DEV_SECRET,
  usesDevSecret: !process.env.TOKEN_SECRET,
  tokenTtlMs: 30 * 24 * 60 * 60 * 1000,
  // Gösterim sürümü: SMS gönderilmez, bu kod her zaman geçerlidir.
  demoCode: process.env.DEMO_CODE ?? "123456",
  dataFile: process.env.DATA_FILE ?? path.join(ROOT, "data", "app-data.json"),
  usersFile:
    process.env.USERS_FILE ?? (SERVERLESS ? "/tmp/sulama-users.json" : path.join(ROOT, "var", "users.json")),
  trustProxy: process.env.TRUST_PROXY === "true" || SERVERLESS,
  webDir: process.env.WEB_DIR ?? path.join(ROOT, "..", "mobil"),
  // Yerel gösterim düz HTTP ile açılır; TLS arkasında yayınlarken FORCE_HTTPS=true verilmeli.
  forceHttps: process.env.FORCE_HTTPS === "true" || SERVERLESS,
  authRateLimit: { windowMs: 60_000, limit: 10 },
  apiRateLimit: { windowMs: 60_000, limit: 240 },
  assistantRateLimit: { windowMs: 60_000, limit: 20 },
  assistantModel: process.env.ASSISTANT_MODEL ?? "claude-opus-5-5",
  // "rules": yapay zekâ çağrısı yapmadan hazır yanıtlarla çalışır.
  assistantEngine: process.env.ASSISTANT_ENGINE ?? "auto",
};
