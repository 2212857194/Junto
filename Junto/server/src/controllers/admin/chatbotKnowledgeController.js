import ChatbotKnowledgeRepository from "../../infra/drizzle/repositories/ChatbotKnowledgeRepository.js";
import embeddingService from "../../services/ai/EmbeddingService.js";

class ChatbotKnowledgeController {
  async addKnowledge(req, res) {
    try {
      const { content, metadata = {} } = req.body;
      if (!content || content.trim().length < 3) {
        return res
          .status(400)
          .json({ success: false, error: "Content is required" });
      }

      // Generate embeddings
      const vector = await embeddingService.generate(content);

      const data = await ChatbotKnowledgeRepository.create({
        content,
        metadata,
        embedding: vector,
      });

      res.json({ success: true, data });
    } catch (err) {
      console.error("addKnowledge error:", err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  async listKnowledge(req, res) {
    try {
      const data = await ChatbotKnowledgeRepository.list({ limit: 200 });
      res.json({ success: true, data });
    } catch (err) {
      console.error("listKnowledge error:", err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  async deleteKnowledge(req, res) {
    try {
      const { id } = req.params;
      if (!id) {
        return res.status(400).json({ success: false, error: "id required" });
      }

      await ChatbotKnowledgeRepository.deleteById(id);

      res.json({ success: true });
    } catch (err) {
      console.error("deleteKnowledge error:", err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  // Admin-triggered batch embedding job
  async generateEmbeddings(req, res) {
    try {
      const runJob = (await import("../../jobs/generateEmbeddingsJob.js"))
        .default;

      // Options may be provided in request body but sanitize defaults
      const options = {
        limit: parseInt(req.body.limit) || 20,
        delayMs: parseInt(req.body.delayMs) || 250,
        maxRetries: parseInt(req.body.maxRetries) || 3,
        retryBaseMs: parseInt(req.body.retryBaseMs) || 500,
        rounds: parseInt(req.body.rounds) || 5,
        verbose: !!req.body.verbose,
      };

      console.log("Starting embedding job (admin-triggered)", options);

      const result = await runJob(options);

      res.json({ success: true, result });
    } catch (err) {
      console.error("generateEmbeddings error:", err);
      res.status(500).json({ success: false, error: err.message });
    }
  }
}

export default new ChatbotKnowledgeController();
