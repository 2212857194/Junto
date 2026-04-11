// server/src/routes/api/rooms.js
import express from "express";
import RoomsRepository from "../../infra/drizzle/repositories/RoomsRepository.js";

const router = express.Router();

// POST /api/rooms/create
router.post("/rooms/create", async (req, res) => {
  try {
    const userId = req.user?.id || null;
    const {
      title,
      meeting_type = "online",
      room_visibility = "public",
      enable_recording,
      enable_ai_translation,
      enable_ai_summary,
      enable_ai_transcription,
      enable_chat = true,
      enable_whiteboard = true,
      physical_location,
    } = req.body || {};

    // basic validation
    const roomTitle = (title && String(title).trim()) || "Quick Meeting";

    const roomData = {
      created_by: userId,
      title: roomTitle,
      meeting_type: meeting_type === "inperson" ? "in-person" : "online",
      is_public: room_visibility !== "private",
      enable_recording: !!enable_recording,
      enable_ai_features:
        !!enable_ai_translation ||
        !!enable_ai_summary ||
        !!enable_ai_transcription,
      enable_chat: enable_chat !== false,
      enable_whiteboard: enable_whiteboard !== false,
      physical_location: physical_location || null,
    };

    // Convert any datetime-like fields to Date objects (Drizzle expects Date for timestamp columns)
    const parseDateField = (val) => {
      if (!val) return undefined;
      // If already a Date, return it; if numeric string or timestamp, try Number -> Date
      if (val instanceof Date) return val;
      if (typeof val === "number") return new Date(val);
      // accept ISO-like strings
      const parsed = new Date(val);
      if (!isNaN(parsed.getTime())) return parsed;
      return undefined;
    };

    // Common time fields that may appear in the form
    const startTime = parseDateField(
      req.body.start_time || req.body.scheduled_start_time
    );
    const endTime = parseDateField(
      req.body.end_time || req.body.scheduled_end_time
    );

    if (startTime) roomData.start_time = startTime;
    if (endTime) roomData.end_time = endTime;

    // Normalize invited_emails if provided as CSV string
    if (
      req.body.invited_emails &&
      typeof req.body.invited_emails === "string"
    ) {
      const arr = req.body.invited_emails
        .split(/\s*,\s*/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (arr.length > 0) roomData.invited_emails = arr;
    } else if (Array.isArray(req.body.invited_emails)) {
      roomData.invited_emails = req.body.invited_emails;
    }

    // let DB set timestamps (Drizzle will set defaults), but we can include Date objects if desired
    roomData.created_at = new Date();
    roomData.updated_at = new Date();

    const created = await RoomsRepository.create(roomData);

    if (!created) {
      return res
        .status(500)
        .json({ success: false, error: "Failed to create room" });
    }

    // Respond with the created room and a friendly redirect URL
    return res.json({
      success: true,
      room: created,
      redirectUrl: `/room/${created.room_id}`,
    });
  } catch (err) {
    console.error("Error in /api/rooms/create:", err);
    return res
      .status(500)
      .json({ success: false, error: err.message || "Server error" });
  }
});

export default router;
