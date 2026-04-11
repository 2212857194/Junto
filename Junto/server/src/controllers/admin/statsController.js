import AuthUsersRepository from "../../infra/drizzle/repositories/AuthUsersRepository.js";
import RoomsRepository from "../../infra/drizzle/repositories/RoomsRepository.js";

class AdminStatsController {
  async getStats(req, res) {
    try {
      const totalUsers = await AuthUsersRepository.countWithFilters({});
      const roomsCount = await RoomsRepository.countAll();

      // Additional stats can be added here
      return res.json({ success: true, usersCount: totalUsers, roomsCount });
    } catch (error) {
      console.error("getStats error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
}

export default new AdminStatsController();
