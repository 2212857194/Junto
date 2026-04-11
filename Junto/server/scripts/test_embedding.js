// Load environment variables from server .env when running scripts directly
try {
  // eslint-disable-next-line no-var
  var dotenv = require("dotenv");
  dotenv.config({ path: "./server/.env" });
} catch (e) {}

import embeddingService from "../src/services/ai/EmbeddingService.js";

(async function () {
  try {
    console.log('[embedding-test] Calling embeddingService.generate("مرحبا")');
    const emb = await embeddingService.generate("مرحبا");
    console.log("[embedding-test] Result type:", typeof emb);
    if (Array.isArray(emb)) {
      console.log("[embedding-test] Vector length:", emb.length);
      console.log("[embedding-test] Sample(5):", emb.slice(0, 5));
    } else {
      console.log("[embedding-test] Value:", emb);
    }
    process.exit(0);
  } catch (err) {
    console.error("[embedding-test] Error:", err?.message || err);
    process.exit(1);
  }
})();
