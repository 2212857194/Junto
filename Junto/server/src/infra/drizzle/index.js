import fs from "fs";
import path from "path";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";

// Create a Postgres pool and initialize Drizzle with it. Config is read from
// environment variables so the same code works in development and production.
let connectionString =
  process.env.DATABASE_URL || process.env.PG_CONNECTION_STRING || null;

if (!connectionString) {
  // Try to read drizzle.config.json as a fallback when running scripts locally
  try {
    const cfgPath = path.join(process.cwd(), "drizzle.config.json");
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
      if (cfg && cfg.dbCredentials && cfg.dbCredentials.url) {
        connectionString = cfg.dbCredentials.url;
        console.info(
          "drizzle: using connectionString from drizzle.config.json",
        );
      }
    }
  } catch (e) {
    // ignore and continue
  }

  if (!connectionString) {
    console.warn(
      "DATABASE_URL / PG_CONNECTION_STRING not set; continuing without early exit. Set env to connect to Postgres.",
    );
  }
}

const pgPool = new Pool({
  connectionString,
  max: Number(process.env.PG_POOL_MAX) || 10,
  ssl:
    process.env.DATABASE_SSL === "true"
      ? { rejectUnauthorized: false }
      : undefined,
});

pgPool.on("error", (err) => {
  console.error("Unexpected Postgres client error:", err);
});

const db = drizzle(pgPool);

export { db, pgPool };
export default { db, pgPool };
