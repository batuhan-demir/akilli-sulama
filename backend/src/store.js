import fs from "node:fs";
import path from "node:path";

/** Reads the figures exported by the Python analyses. @param {string} file */
export function loadAppData(file) {
  const data = JSON.parse(fs.readFileSync(file, "utf8"));

  data.soilByDate = new Map(data.soil.map((day, index) => [day.date, { ...day, index }]));

  return data;
}

/** File-backed user records keyed by phone number. @param {string} file */
export function createUserStore(file) {
  /** @type {Map<string, object>} */
  let users = new Map();

  if (fs.existsSync(file)) {
    users = new Map(Object.entries(JSON.parse(fs.readFileSync(file, "utf8"))));
  }

  function persist() {
    const temporary = `${file}.tmp`;

    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(temporary, JSON.stringify(Object.fromEntries(users)), { mode: 0o600 });
    fs.renameSync(temporary, file);
  }

  return {
    /** @param {string} phone */
    get(phone) {
      return users.get(phone) ?? null;
    },
    /** @param {string} phone @param {object} changes */
    upsert(phone, changes) {
      const user = { phone, name: null, farm: null, ...users.get(phone), ...changes };

      users.set(phone, user);
      persist();

      return user;
    },
  };
}
