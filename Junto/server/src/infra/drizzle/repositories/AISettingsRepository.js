import { db } from "../index.js";
import { ai_settings } from "../schema/ai_settings.js";
import { eq, and, desc } from "drizzle-orm";

const AISettingsRepository = {
  async create(data) {
    const res = await db.insert(ai_settings).values(data).returning();
    return res[0] || null;
  },

  async findById(settingId) {
    const res = await db
      .select()
      .from(ai_settings)
      .where(eq(ai_settings.ai_setting_id, settingId))
      .limit(1);
    return res[0] || null;
  },

  async findByWorkspace(workspaceId) {
    const res = await db
      .select()
      .from(ai_settings)
      .where(eq(ai_settings.workspace_id, workspaceId))
      .limit(1);
    return res[0] || null;
  },

  async update(settingId, data) {
    const res = await db
      .update(ai_settings)
      .set({ ...data, updated_at: new Date() })
      .where(eq(ai_settings.ai_setting_id, settingId))
      .returning();
    return res[0] || null;
  },

  async updateByWorkspace(workspaceId, data) {
    const existing = await this.findByWorkspace(workspaceId);

    if (existing) {
      return this.update(existing.ai_setting_id, data);
    } else {
      return this.create({ workspace_id: workspaceId, ...data });
    }
  },

  async delete(settingId) {
    const res = await db
      .delete(ai_settings)
      .where(eq(ai_settings.ai_setting_id, settingId))
      .returning();
    return res[0] || null;
  },

  async toggleFeature(workspaceId, feature, enabled) {
    const setting = await this.findByWorkspace(workspaceId);
    if (!setting) {
      return null;
    }

    const updateData = {};
    switch (feature) {
      case "translation":
        updateData.translation_enabled = enabled;
        break;
      case "transcription":
        updateData.auto_transcription_enabled = enabled;
        break;
      case "summary":
        updateData.auto_summary_enabled = enabled;
        break;
      case "realtime_translation":
        updateData.realtime_translation_enabled = enabled;
        break;
      default:
        return setting;
    }

    return this.update(setting.ai_setting_id, updateData);
  },
};

export default AISettingsRepository;
