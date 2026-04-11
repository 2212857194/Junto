import CalendarIntegrationsRepository from "../../infra/drizzle/repositories/CalendarIntegrationsRepository.js";
import { LMSIntegrationRepository } from "../../infra/drizzle/repositories/LMSIntegrationRepository.js";
import AuditLogsRepository from "../../infra/drizzle/repositories/AuditLogsRepository.js";

class IntegrationsController {
  async list(req, res) {
    try {
      const { type, user_id } = req.query || {};
      if (!type)
        return res
          .status(400)
          .json({ success: false, message: "type is required" });

      switch (type) {
        case "calendar": {
          if (!user_id)
            return res.status(400).json({
              success: false,
              message: "user_id required for calendar listing",
            });
          const items = await CalendarIntegrationsRepository.findByUser(
            user_id,
            { activeOnly: false }
          );
          return res.json({ success: true, data: items });
        }
        case "lms": {
          const items = await new LMSIntegrationRepository().findMany();
          return res.json({ success: true, data: items });
        }
        default:
          return res
            .status(400)
            .json({ success: false, message: "unsupported integration type" });
      }
    } catch (err) {
      console.error("list integrations error:", err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  async deactivateCalendar(req, res) {
    try {
      const { id } = req.params;
      if (!id)
        return res.status(400).json({ success: false, message: "id required" });
      const updated = await CalendarIntegrationsRepository.deactivate(id);

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_deactivate_calendar_integration",
        action_details: JSON.stringify({ integration_id: id }),
        resource_type: "calendar_integration",
        resource_id: id,
      });

      return res.json({ success: true, data: updated });
    } catch (err) {
      console.error("deactivate calendar error:", err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  async deleteLms(req, res) {
    try {
      const { id } = req.params;
      if (!id)
        return res.status(400).json({ success: false, message: "id required" });
      const repo = new LMSIntegrationRepository();
      const deleted = await repo.delete(id);

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_delete_lms_integration",
        action_details: JSON.stringify({ lms_id: id }),
        resource_type: "lms_integration",
        resource_id: id,
      });

      return res.json({ success: true, data: deleted });
    } catch (err) {
      console.error("delete LMS error:", err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }
}

export default new IntegrationsController();
