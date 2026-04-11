import MessagesRepository from "../../infra/drizzle/repositories/MessagesRepository.js";
import AuditLogsRepository from "../../infra/drizzle/repositories/AuditLogsRepository.js";

class ChatController {
  async listMessages(req, res) {
    try {
      const { room_id, page = 1, limit = 50 } = req.query || {};
      if (!room_id)
        return res
          .status(400)
          .json({ success: false, message: "room_id is required" });

      const messages = await MessagesRepository.findMany({
        where: { room_id },
        page: Number(page),
        limit: Number(limit),
      });
      return res.json({ success: true, data: messages });
    } catch (error) {
      console.error("listMessages error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async deleteMessage(req, res) {
    try {
      const { id } = req.params; // message id
      const msg = await MessagesRepository.findById(id);
      if (!msg)
        return res
          .status(404)
          .json({ success: false, message: "Message not found" });

      const updated = await MessagesRepository.update(id, { is_deleted: true });

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_delete_message",
        action_details: JSON.stringify({
          message_id: id,
          room_id: msg.room_id,
        }),
        resource_type: "message",
        resource_id: id,
      });

      return res.json({ success: true, data: updated });
    } catch (error) {
      console.error("deleteMessage error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async disableChatForUser(req, res) {
    try {
      const { user_id } = req.body || {};
      const { room_id } = req.query || {};
      if (!user_id)
        return res
          .status(400)
          .json({ success: false, message: "user_id is required" });

      // Mark flag in raw_user_meta_data so the system enforces chat disable at runtime
      const AuthUsersRepository = (
        await import("../../infra/drizzle/repositories/AuthUsersRepository.js")
      ).default;
      const user = await AuthUsersRepository.findById(user_id);
      if (!user)
        return res.status(404).json({ success: false, message: "User not found" });

      const meta = user.raw_user_meta_data || {};
      meta.chat_disabled = meta.chat_disabled || {};
      meta.chat_disabled[room_id || "system"] = {
        disabled: true,
        disabled_by: req.user?.id || null,
        disabled_at: new Date().toISOString(),
      };

      await AuthUsersRepository.update(user_id, { raw_user_meta_data: meta });

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_disable_chat_user",
        action_details: JSON.stringify({
          target_user: user_id,
          room_id: room_id || null,
        }),
        resource_type: "user",
        resource_id: user_id,
      });

      return res.json({ success: true, message: "Chat disabled for user" });
    } catch (error) {
      console.error("disableChatForUser error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
}

export default new ChatController();
