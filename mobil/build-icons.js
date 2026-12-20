"use strict";

// Phosphor ikonlarının çizim verisini tek dosyada toplar; ikonlar elle çizilmez.
const fs = require("node:fs");
const path = require("node:path");

const ICONS = [
  "drop",
  "moon-stars",
  "copy",
  "check-circle",
  "caret-left",
  "caret-right",
  "sliders-horizontal",
  "calendar-check",
  "chart-bar",
  "info",
  "x",
  "users-three",
  "chart-line-up",
  "chat-circle-text",
  "paper-plane-right",
  "android-logo",
];
const SOURCE_DIR = path.join(__dirname, "node_modules", "@phosphor-icons", "core", "assets", "regular");

const paths = {};

for (const name of ICONS) {
  const svg = fs.readFileSync(path.join(SOURCE_DIR, `${name}.svg`), "utf8");
  const match = svg.match(/<path d="([^"]+)"/);

  if (!match) {
    throw new Error(`No path found in ${name}.svg`);
  }

  paths[name] = match[1];
}

fs.writeFileSync(path.join(__dirname, "icons.js"), `window.APP_ICONS = ${JSON.stringify(paths)};\n`);
console.log(`icons.js: ${ICONS.length} icons`);
