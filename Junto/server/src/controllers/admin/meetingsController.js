import RoomsRepository from "../../infra/drizzle/repositories/RoomsRepository.js";
import PersonalRoomsRepository from "../../infra/drizzle/repositories/PersonalRoomsRepository.js";
import AuditLogsRepository from "../../infra/drizzle/repositories/AuditLogsRepository.js";
import { broadcastToRoom } from "../../utils/socketEmitter.js";
import RoomParticipantsRepository from "../../infra/drizzle/repositories/RoomParticipantsRepository.js";

class MeetingsController {
  async listMeetings(req, res) {
    try {
      const { status = "all", workspace_id = null } = req.query || {};
      let where = {};
      if (workspace_id) where.workspace_id = workspace_id;

      if (status === "active") where.is_active = true;
      if (status === "scheduled") where.is_scheduled = true;
      if (status === "past") where.is_scheduled = true; // filter by scheduled end time below

      const page = Number(req.query.page || 1);
      const limit = Number(req.query.limit || 50);
      const meetings = await RoomsRepository.findMany({ where, page, limit });

      // If 'past' filter, refine
      if (status === "past") {
        const past = meetings.filter(
          (m) =>
            m.scheduled_end_time && new Date(m.scheduled_end_time) < new Date(),
        );
        return res.json({ success: true, data: past });
      }

      return res.json({ success: true, data: meetings });
    } catch (error) {
      console.error("listMeetings error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async getMeeting(req, res) {
    try {
      const { id } = req.params;
      const m = await RoomsRepository.findById(id);
      if (!m)
        return res
          .status(404)
          .json({ success: false, message: "Meeting not found" });
      return res.json({ success: true, data: m });
    } catch (error) {
      console.error("getMeeting error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async forceEnd(req, res) {
    try {
      const { id } = req.params;
      const { reason } = req.body || {};
      const room = await RoomsRepository.findById(id);
      if (!room)
        return res
          .status(404)
          .json({ success: false, message: "Meeting not found" });

      const updated = await RoomsRepository.update(id, {
        is_active: false,
        end_time: new Date(),
        ended_by_admin: true,
        end_reason: reason || "Ended by admin",
      });

      // Notify participants via socket
      try {
        broadcastToRoom(id, "meeting:ended_by_admin", {
          roomId: id,
          reason: reason || "Ended by admin",
        });
      } catch (e) {
        console.warn(
          "Failed to broadcast meeting end via socket:",
          e.message || e,
        );
      }

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_end_meeting",
        action_details: JSON.stringify({ room_id: id, reason }),
        resource_type: "room",
        resource_id: id,
      });

      return res.json({ success: true, data: updated });
    } catch (error) {
      console.error("forceEnd error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async deletePersonalRoom(req, res) {
    try {
      const { id } = req.params; // personal_room id
      const existing = await PersonalRoomsRepository.findById(id);
      if (!existing)
        return res
          .status(404)
          .json({ success: false, message: "Personal room not found" });

      await PersonalRoomsRepository.delete(id);

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_delete_personal_room",
        action_details: JSON.stringify({ personal_room_id: id }),
        resource_type: "personal_room",
        resource_id: id,
      });

      return res.json({ success: true });
    } catch (error) {
      console.error("deletePersonalRoom error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async updateRoomSettings(req, res) {
    try {
      const { id } = req.params; // room id
      const payload = req.body || {};

      const allowed = [
        "chat_enabled",
        "recording_enabled",
        "waiting_room_enabled",
      ];
      const update = {};
      for (const k of allowed)
        if (Object.prototype.hasOwnProperty.call(payload, k))
          update[k] = payload[k];

      if (Object.keys(update).length === 0)
        return res
          .status(400)
          .json({ success: false, message: "No settings provided" });

      const updated = await RoomsRepository.update(id, update);

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_update_room_settings",
        action_details: JSON.stringify({ room_id: id, changes: update }),
        resource_type: "room",
        resource_id: id,
      });

      return res.json({ success: true, data: updated });
    } catch (error) {
      console.error("updateRoomSettings error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
}

export default new MeetingsController();
