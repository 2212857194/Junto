import AuditLogsRepository from "../../infra/drizzle/repositories/AuditLogsRepository.js";

class AuditController {
  async searchLogs(req, res) {
    try {
      const {
        user_id,
        action_type,
        resource_type,
        start_date,
        end_date,
        search_term,
        page = 1,
        limit = 50,
      } = req.query || {};
      const filters = {};
      if (user_id) filters.user_id = user_id;
      if (action_type) filters.action_type = action_type;
      if (resource_type) filters.resource_type = resource_type;
      if (start_date && end_date) filters.start_date = new Date(start_date);
      if (start_date && end_date) filters.end_date = new Date(end_date);
      if (search_term) filters.search_term = search_term;

      const logs = await AuditLogsRepository.searchLogs(filters, {
        page: Number(page),
        limit: Number(limit),
      });
      return res.json({ success: true, data: logs });
    } catch (error) {
      console.error("searchLogs error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
}

export default new AuditController();
