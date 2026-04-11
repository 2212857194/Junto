// server/src/controllers/searchController.js
import SearchService from "../services/searchService.js";

class SearchController {
  async globalSearch(req, res) {
    try {
      const query = req.query.q;
      const userId = req.user?.id;

      if (!query || query.trim().length < 1) {
        return res.json([]);
      }

      console.log(`🔍 Search query: ${query}, User: ${userId}`);

      const results = await SearchService.performSearch(query, userId);

      console.log(`✅ Search results: ${results.length} categories`);

      return res.json(results);
    } catch (error) {
      console.error("❌ Global search error:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to perform global search",
        error: error.message,
      });
    }
  }

  async getHistory(req, res) {
    try {
      const userId = req.user?.id;
      if (!userId)
        return res
          .status(401)
          .json({ success: false, message: "Unauthorized" });

      const SearchHistoryService = (
        await import("../services/searchHistoryService.js")
      ).default;

      const { limit = 10 } = req.query;
      const data = await SearchHistoryService.getRecentSearches(
        userId,
        parseInt(limit),
      );
      return res.json({ success: true, data: data || [] });
    } catch (error) {
      console.error("getHistory error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async quickSearch(req, res) {
    try {
      const { type } = req.params;
      const query = req.query.q;
      const userId = req.user?.id;

      // تنفيذ بحث سريع حسب النوع
      // يمكن توسيع هذه الوظيفة لاحقاً
      return res.json({ message: "Quick search endpoint" });
    } catch (error) {
      console.error("Quick search error:", error);
      return res.status(500).json({ error: error.message });
    }
  }

  async deleteHistory(req, res) {
    try {
      const userId = req.user?.id;
      const { query } = req.body || {};
      if (!userId || !query)
        return res
          .status(400)
          .json({ success: false, message: "Missing parameters" });

      // require service dynamically to avoid circular imports
      const SearchHistoryService = (
        await import("../services/searchHistoryService.js")
      ).default;
      const ok = await SearchHistoryService.deleteSearch(userId, query);
      if (!ok)
        return res
          .status(500)
          .json({ success: false, message: "Failed to delete search entry" });

      return res.json({ success: true });
    } catch (error) {
      console.error("deleteHistory error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async clearHistory(req, res) {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res
          .status(401)
          .json({ success: false, message: "Unauthorized" });
      }

      const SearchHistoryService = (
        await import("../services/searchHistoryService.js")
      ).default;

      const ok = await SearchHistoryService.clearHistory(userId);
      if (!ok)
        return res
          .status(500)
          .json({ success: false, message: "Failed to clear search history" });

      return res.json({ success: true });
    } catch (error) {
      console.error("clearHistory error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
}

export default new SearchController();
