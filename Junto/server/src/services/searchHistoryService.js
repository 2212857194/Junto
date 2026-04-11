import SearchHistoryRepository from "../infra/drizzle/repositories/SearchHistoryRepository.js";

// server/src/services/searchHistoryService.js
class SearchHistoryService {
  async saveSearch(userId, query, resultsCount = 0) {
    try {
      if (!userId || !query || query.length < 2) return;

      await SearchHistoryRepository.create({
        user_id: userId,
        query: query.trim(),
        results_count: resultsCount,
        // pass a Date object (drizzle expects Date, not ISO string)
        searched_at: new Date(),
      });
    } catch (error) {
      console.error("Exception saving search history:", error);
    }
  }

  async getRecentSearches(userId, limit = 5) {
    try {
      const data = await SearchHistoryRepository.findRecentByUser(
        userId,
        limit,
      );
      return data || [];
    } catch (error) {
      console.error("Error getting recent searches:", error);
      return [];
    }
  }

  async getPopularSearches(limit = 10, days = 7) {
    try {
      const data = await SearchHistoryRepository.getPopularSearches(
        limit,
        days,
      );
      return data || [];
    } catch (error) {
      console.error("Error getting popular searches:", error);
      return [];
    }
  }

  async clearHistory(userId) {
    try {
      await SearchHistoryRepository.deleteByUser(userId);
      return true;
    } catch (error) {
      console.error("Error clearing search history:", error);
      return false;
    }
  }

  async deleteSearch(userId, query) {
    try {
      if (!userId || !query) return false;
      await SearchHistoryRepository.deleteByUserAndQuery(userId, query.trim());
      return true;
    } catch (error) {
      console.error("Error deleting search entry:", error);
      return false;
    }
  }
}

export default new SearchHistoryService();
