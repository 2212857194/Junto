import AISettingsRepository from "../../infra/drizzle/repositories/AiSettingsRepository.js";
import AuditLogsRepository from "../../infra/drizzle/repositories/AuditLogsRepository.js";

class AIController {
  async getSetting(req, res) {
    try {
      const { id } = req.params;
      const { workspace_id } = req.query || {};
      if (id) {
        const s = await AISettingsRepository.findById(id);
        if (!s)
          return res
            .status(404)
            .json({ success: false, message: "Setting not found" });
        return res.json({ success: true, data: s });
      }

      if (workspace_id) {
        const s = await AISettingsRepository.findByWorkspace(workspace_id);
        return res.json({ success: true, data: s });
      }

      return res
        .status(400)
        .json({ success: false, message: "id or workspace_id required" });
    } catch (err) {
      console.error("get AI setting error:", err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  async updateSetting(req, res) {
    try {
      const { workspace_id } = req.params;
      const payload = req.body || {};
      if (!workspace_id)
        return res
          .status(400)
          .json({ success: false, message: "workspace_id required" });

      const updated = await AISettingsRepository.updateByWorkspace(
        workspace_id,
        payload
      );

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_update_ai_setting",
        action_details: JSON.stringify({ workspace_id, changes: payload }),
        resource_type: "ai_setting",
        resource_id: updated?.ai_setting_id || null,
      });

      return res.json({ success: true, data: updated });
    } catch (err) {
      console.error("update AI setting error:", err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  async toggleFeature(req, res) {
    try {
      const { workspace_id } = req.params;
      const { feature, enabled } = req.body || {};
      if (!workspace_id || !feature)
        return res.status(400).json({
          success: false,
          message: "workspace_id and feature are required",
        });

      const updated = await AISettingsRepository.toggleFeature(
        workspace_id,
        feature,
        !!enabled
      );

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_toggle_ai_feature",
        action_details: JSON.stringify({
          workspace_id,
          feature,
          enabled: !!enabled,
        }),
        resource_type: "ai_setting",
        resource_id: updated?.ai_setting_id || null,
      });

      return res.json({ success: true, data: updated });
    } catch (err) {
      console.error("toggle AI feature error:", err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  async deleteSetting(req, res) {
    try {
      const { id } = req.params;
      if (!id)
        return res.status(400).json({ success: false, message: "id required" });
      const deleted = await AISettingsRepository.delete(id);

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_delete_ai_setting",
        action_details: JSON.stringify({ ai_setting_id: id }),
        resource_type: "ai_setting",
        resource_id: id,
      });

      return res.json({ success: true, data: deleted });
    } catch (err) {
      console.error("delete AI setting error:", err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  async analyze(req, res) {
    try {
      const payload = req.body || {};
      // basic check: expect { text: string } or { input: any }
      const input = payload.text || payload.input || null;
      if (!input) {
        return res
          .status(400)
          .json({
            success: false,
            message: 'Missing "text" or "input" in body',
          });
      }

      // NOTE: placeholder implementation. Replace with real AI integration.
      const analysis = {
        summary: String(input).slice(0, 200),
        length: String(input).length,
        note: "Analysis endpoint active (placeholder response)",
      };

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_ai_analyze",
        action_details: JSON.stringify({
          inputSnippet: String(input).slice(0, 100),
        }),
        resource_type: "ai_analysis",
        resource_id: null,
      });

      return res.json({ success: true, data: analysis });
    } catch (err) {
      console.error("AI analyze error:", err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }
}

export default new AIController();
