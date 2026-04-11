// Load environment variables from server .env when running scripts directly
try {
  // eslint-disable-next-line no-var
  var dotenv = require("dotenv");
  dotenv.config({ path: "./server/.env" });
} catch (e) {}

import { pgPool } from "../src/infra/drizzle/index.js";

(async function run() {
  try {
    console.log("[pg_trgm] Creating extension if not exists...");
    const res = await pgPool.query("CREATE EXTENSION IF NOT EXISTS pg_trgm;");
    console.log("[pg_trgm] Done:", res.command || res);
    process.exit(0);
  } catch (err) {
    console.error("[pg_trgm] Failed:", err?.message || err);
    process.exit(1);
  }
})();
