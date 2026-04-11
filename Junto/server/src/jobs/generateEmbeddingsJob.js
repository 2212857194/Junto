import ChatbotKnowledgeRepository from "../infra/drizzle/repositories/ChatbotKnowledgeRepository.js";
import embeddingService from "../services/ai/EmbeddingService.js";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateEmbeddingsForBatch({
  limit = 20,
  delayMs = 250,
  maxRetries = 3,
  retryBaseMs = 500,
  verbose = false,
} = {}) {
  // Fetch rows with null embeddings via repository
  const rows = await ChatbotKnowledgeRepository.list({ limit });

  if (!rows || rows.length === 0) {
    if (verbose) console.log("No rows need embeddings");
    return { processed: 0 };
  }

  let processed = 0;

  for (const row of rows) {
    const { id, content } = row;
    if (
      !row.embedding ||
      (Array.isArray(row.embedding) && row.embedding.length === 0)
    ) {
      // need to generate embedding
    } else {
      continue; // already has embedding
    }

    // retry loop
    let attempt = 0;
    let done = false;
    while (attempt <= maxRetries && !done) {
      attempt += 1;
      try {
        if (verbose) console.log(`Embedding id=${id} attempt=${attempt}`);
        const vec = await embeddingService.generate(content);

        // Update embedding via repository
        await ChatbotKnowledgeRepository.create({
          id,
          embedding: vec,
        });

        processed += 1;
        done = true;
      } catch (err) {
        const status = err?.response?.status || err?.code || "unknown";
        console.warn(
          `Embedding attempt ${attempt} for id=${id} failed:`,
          status,
          err?.message || err
        );

        if (attempt > maxRetries) {
          console.error(`Max retries reached for id=${id}, skipping`);
        } else {
          // exponential backoff
          const backoff = retryBaseMs * Math.pow(2, attempt - 1);
          if (verbose) console.log(`Waiting ${backoff}ms before retrying...`);
          await sleep(backoff);
        }
      }
    }

    // rate limit between requests
    await sleep(delayMs);
  }

  return { processed };
}

export default async function runEmbeddingJob(options = {}) {
  const results = [];
  const batchLimit = options.batchLimit || 20;
  const rounds = options.rounds || 5; // default try up to 5 batches

  for (let i = 0; i < rounds; i++) {
    const r = await generateEmbeddingsForBatch(options);
    results.push(r);
    if (!r.processed) break; // nothing left to do
    // short pause between batches
    await sleep(500);
  }

  const total = results.reduce((s, r) => s + (r.processed || 0), 0);
  return { total, details: results };
}
