#!/usr/bin/env node
import { pgPool } from "../src/infra/drizzle/index.js";

async function main() {
  const client = await pgPool.connect();
  try {
    console.log("Scanning social_accounts table for duplicates...");

    const dupProviderRes = await client.query(`
      SELECT provider, provider_user_id, COUNT(*) as c, ARRAY_AGG(id) as ids, ARRAY_AGG(user_id) as user_ids, MAX(created_at) as newest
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

    if (dupProviderRes.rows.length === 0 && multipleSubsRes.rows.length === 0) {
      console.log(
        "No duplicates found. You can safely run `npx drizzle-kit push` to apply schema changes."
      );
      process.exit(0);
    }

    if (dupProviderRes.rows.length > 0) {
      console.warn("\nFound duplicate provider+provider_user_id mappings:");
      console.table(dupProviderRes.rows);
      console.log(
        "Suggested remediation (dry-run): for each row keep the mapping with the newest created_at and delete the others."
      );
      for (const r of dupProviderRes.rows) {
        const keepId =
          r.ids[r.user_ids.indexOf(r.user_ids[r.user_ids.length - 1])] || null; // not perfect but informative
        console.log(
          `-- provider=${r.provider} provider_user_id=${
            r.provider_user_id
          } ids=${r.ids.join(",")}`
        );
        console.log(
          `SQL to remove duplicates (dry): DELETE FROM social_accounts WHERE provider=${
            client.escapeLiteral
              ? client.escapeLiteral(r.provider)
              : `'${r.provider}'`
          } AND provider_user_id=${
            client.escapeLiteral
              ? client.escapeLiteral(r.provider_user_id)
              : `'${r.provider_user_id}'`
          } AND id != '<KEEP_ID>';`
        );
      }
    }

    if (multipleSubsRes.rows.length > 0) {
      console.error(
        "\nFound users that have multiple provider_user_id (subs) for the same provider — these are identity-collisions and require manual review:"
      );
      console.table(multipleSubsRes.rows);
      console.error(
        "DO NOT auto-fix these without human review. Consider examining Audit Logs and communicating with the user(s).\n"
      );
    }

    console.error(
      "Duplicates detected — please inspect and fix before applying schema uniqueness."
    );
    process.exit(2);
  } catch (err) {
    console.error(
      "Failed to perform social_accounts check:",
      err && (err.stack || err)
    );
    process.exit(3);
  } finally {
    client.release();
  }
}

main();
