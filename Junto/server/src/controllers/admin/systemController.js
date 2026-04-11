import SystemSettingsRepository from "../../infra/drizzle/repositories/SystemSettingsRepository.js";
import AdminUsersRepository from "../../infra/drizzle/repositories/AdminUsersRepository.js";

const DEFAULT_ID = 1;

class SystemController {
  // Ensure there is a settings row (id=1)
  async _ensureDefaults() {
    let row = await SystemSettingsRepository.findById(DEFAULT_ID);
    if (!row) {
      row = await SystemSettingsRepository.create({ id: DEFAULT_ID });
    }
    return row;
  }

  async getSettings(req, res) {
    try {
      const settings = await this._ensureDefaults();
      return res.json({ success: true, data: settings });
    } catch (error) {
      console.error("getSettings error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async updateSettings(req, res) {
    try {
      const payload = req.body || {};
      const settings = await this._ensureDefaults();

      // Only allow specific keys to be updated to avoid accidental overwrite
      const allowed = [
        "default_language",
        "default_theme",
        "default_timezone",
        "maintenance_enabled",
        "maintenance_message",
        "max_concurrent_meetings",
        "max_participants_per_meeting",
        "max_meeting_duration_minutes",
        "recording_enabled_by_default",
        "ai_features_enabled",
        "limits",
        "meta",
      ];

      const update = {};
      // sanitize and coerce types to avoid invalid SQL params (eg empty string -> boolean)
      for (const k of allowed) {
        if (!Object.prototype.hasOwnProperty.call(payload, k)) continue;
        const val = payload[k];

        // Booleans
        if (
          k === "maintenance_enabled" ||
          k === "recording_enabled_by_default" ||
          k === "ai_features_enabled"
        ) {
          if (typeof val === "boolean") update[k] = val;
          else if (typeof val === "string") {
            const v = val.toLowerCase().trim();
            if (v === "true" || v === "1") update[k] = true;
            else if (v === "false" || v === "0") update[k] = false;
            else if (v === "")
              update[k] = false; // coerce empty -> false
            else update[k] = Boolean(v);
          } else {
            update[k] = Boolean(val);
          }

          continue;
        }

        // Numbers
        if (
          k === "max_concurrent_meetings" ||
          k === "max_participants_per_meeting" ||
          k === "max_meeting_duration_minutes"
        ) {
          const n = Number(val);
          if (!Number.isNaN(n)) update[k] = n;
          else update[k] = settings[k];
          continue;
        }

        // JSON blobs (limits, meta)
        if (k === "limits" || k === "meta") {
          if (typeof val === "object" && val !== null) update[k] = val;
          else if (typeof val === "string") {
            try {
              update[k] = JSON.parse(val);
            } catch (e) {
              // fall back to empty object
              update[k] = {};
            }
          } else {
            update[k] = {};
          }
          continue;
        }

        // Strings and fallbacks
        update[k] = typeof val === "string" ? val : val;
      }

      update.updated_at = new Date();

      const updated = await SystemSettingsRepository.update(
        settings.id,
        update,
      );
      return res.json({ success: true, data: updated });
    } catch (error) {
      console.error("updateSettings error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async toggleMaintenance(req, res) {
    try {
      const { enabled, message } = req.body || {};
      const settings = await this._ensureDefaults();
      const updated = await SystemSettingsRepository.update(settings.id, {
        maintenance_enabled: !!enabled,
        maintenance_message:
          typeof message === "string" ? message : settings.maintenance_message,
        updated_at: new Date(),
      });
      return res.json({ success: true, data: updated });
    } catch (error) {
      console.error("toggleMaintenance error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async getLimits(req, res) {
    try {
      const settings = await this._ensureDefaults();
      const limits = {
        max_concurrent_meetings: settings.max_concurrent_meetings || 10,
        max_participants_per_meeting:
          settings.max_participants_per_meeting || 100,
        max_meeting_duration_minutes:
          settings.max_meeting_duration_minutes || 180,
        limits_blob: settings.limits || {},
      };
      return res.json({ success: true, data: limits });
    } catch (error) {
      console.error("getLimits error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async updateLimits(req, res) {
    try {
      const payload = req.body || {};
      const settings = await this._ensureDefaults();

      const updated = await SystemSettingsRepository.update(settings.id, {
        max_concurrent_meetings:
          typeof payload.max_concurrent_meetings === "number"
            ? payload.max_concurrent_meetings
            : settings.max_concurrent_meetings,
        max_participants_per_meeting:
          typeof payload.max_participants_per_meeting === "number"
            ? payload.max_participants_per_meeting
            : settings.max_participants_per_meeting,
        max_meeting_duration_minutes:
          typeof payload.max_meeting_duration_minutes === "number"
            ? payload.max_meeting_duration_minutes
            : settings.max_meeting_duration_minutes,
        limits:
          typeof payload.limits === "object" ? payload.limits : settings.limits,
        updated_at: new Date(),
      });

      return res.json({ success: true, data: updated });
    } catch (error) {
      console.error("updateLimits error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
}

export default new SystemController();
