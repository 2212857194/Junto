import "dotenv/config";
import googleAIService from "./server/src/services/ai/GoogleAIService.js";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function sync({ batchSize = 50, delayMs = 250, maxRetries = 3 } = {}) {
  if (!process.env.GOOGLE_AI_API_KEY) {
    console.error("Google AI API key not configured (GOOGLE_AI_API_KEY)");
    process.exit(1);
  }

  if (!googleAIService || !googleAIService.ready) {
    console.error(
      "GoogleAIService is not ready. Did you set GOOGLE_AI_API_KEY?"
    );
    process.exit(1);
  }

  console.log("🔄 Starting sync: looking for records with NULL embedding...");

  let totalProcessed = 0;

  while (true) {
    let records;
    try {
      records = await (
        await import(
          "./server/src/infra/drizzle/repositories/ChatbotVKnowledgeRepository.js"
        )
      ).default.findPendingEmbeddings(batchSize);
    } catch (err) {
      console.error("Failed to fetch records from DB:", err?.message || err);
      process.exit(1);
    }

    if (!records || records.length === 0) break;

    for (const record of records) {
      const short = (record.content || "")
        .substring(0, 60)
        .replace(/\s+/g, " ");
      console.log(`⏳ Processing id=${record.id} content="${short}..."`);

      let vec = null;
      let attempt = 0;
      while (attempt < maxRetries && !vec) {
        attempt += 1;
        try {
          vec = await googleAIService.embedText(record.content);
          if (vec && Array.isArray(vec) && typeof vec[0] === "number") break;
          // Some SDKs may return nested arrays; try unwrap
          if (
            Array.isArray(vec) &&
            Array.isArray(vec[0]) &&
            typeof vec[0][0] === "number"
          ) {
            vec = vec[0];
            break;
          }

          console.warn(
            `Embedding returned unexpected shape on attempt ${attempt}:`,
            vec
          );
          vec = null;
        } catch (err) {
          console.warn(
            `Embedding attempt ${attempt} failed:`,
            err?.message || err
          );
          vec = null;
        }

        if (!vec && attempt < maxRetries) {
          const backoff = 500 * attempt;
          console.log(`Retrying in ${backoff}ms...`);
          await sleep(backoff);
        }
      }

      if (!vec) {
        console.error(
          `❌ Failed to generate embedding for id=${record.id} after ${maxRetries} attempts. Skipping.`
        );
        continue;
      }

      try {
        // Store embedding as JSON text
        const ChatbotVKnowledgeRepository = (
          await import(
            "./server/src/infra/drizzle/repositories/ChatbotVKnowledgeRepository.js"
          )
        ).default;
        await ChatbotVKnowledgeRepository.update(record.id, {
          embedding: JSON.stringify(vec),
        });

        console.log(`✅ Updated id=${record.id} (vector length=${vec.length})`);
        totalProcessed += 1;
      } catch (updErr) {
        console.error(
          `❌ Exception updating id=${record.id}:`,
          updErr?.message || updErr
        );
      }

      await sleep(delayMs);
    }

    // small pause before next batch
    await sleep(500);
  }

  console.log(`🏁 Sync completed. Total processed: ${totalProcessed}`);
}

// Run the sync when invoked
if (require.main === module) {
  const args = process.argv.slice(2);
  const options = {};
  args.forEach((a) => {
    if (a.startsWith("--batch=")) options.batchSize = parseInt(a.split("=")[1]);
    if (a.startsWith("--delay=")) options.delayMs = parseInt(a.split("=")[1]);
    if (a.startsWith("--retries="))
      options.maxRetries = parseInt(a.split("=")[1]);
  });

  sync(options)
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Sync failed:", err?.message || err);
      process.exit(1);
    });
}
