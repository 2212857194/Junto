#!/usr/bin/env node
import { spawn } from "child_process";
import { pgPool } from "../src/infra/drizzle/index.js";

async function checkClean() {
  const client = await pgPool.connect();
  try {
    const dupProviderRes = await client.query(`
      SELECT provider, provider_user_id, COUNT(*) as c
      FROM social_accounts
      GROUP BY provider, provider_user_id
      HAVING COUNT(*) > 1
    `);
    const multipleSubsRes = await client.query(`
      SELECT provider, user_id, ARRAY_AGG(provider_user_id) as subs, COUNT(*) as c
      FROM social_accounts
      GROUP BY provider, user_id
      HAVING COUNT(*) > 1
    `);
    if (dupProviderRes.rows.length > 0 || multipleSubsRes.rows.length > 0) {
      console.error(
        "Database not clean: duplicates detected. Run `npm run db:check-social-accounts` and resolve issues before pushing schema."
      );
      if (dupProviderRes.rows.length > 0) console.table(dupProviderRes.rows);
      if (multipleSubsRes.rows.length > 0) console.table(multipleSubsRes.rows);
      process.exit(2);
    }
    console.log("DB looks clean: proceeding to run drizzle push");
  } finally {
    client.release();
  }
}

(async () => {
  await checkClean();
  const child = spawn("npx", ["drizzle-kit", "push"], {
    stdio: "inherit",
    shell: true,
  });
  child.on("exit", (code) => process.exit(code));
})();
