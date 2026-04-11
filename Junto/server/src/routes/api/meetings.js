import express from "express";
import requireAuth from "../../middleware/auth/requireAuth.js";
import MeetingService from "../../services/meeting/meetingService.js";
import RoomsRepository from "../../infra/drizzle/repositories/RoomsRepository.js";
import AttendanceRepository from "../../infra/drizzle/repositories/AttendanceRepository.js";

const router = express.Router();

// GET /api/v1/meetings/user - aggregated meetings for current user
router.get("/user", requireAuth, async (req, res) => {
  try {
    const userId = req.user && req.user.id;
    if (!userId)
      return res.status(401).json({ success: false, error: "unauthenticated" });

    const data = await MeetingService.getUserAggregatedMeetings(userId);
    res.json({
      success: true,
      upcoming: data.upcoming || [],
      past: data.past || [],
    });
  } catch (err) {
    console.error("Error in /api/v1/meetings/user:", err);
    res
      .status(500)
      .json({ success: false, error: err.message || "internal_error" });
  }
});

// GET /api/v1/meetings/workspace/:workspaceId?view=upcoming|past
router.get("/workspace/:workspaceId", requireAuth, async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const view = req.query.view || "both"; // upcoming | past | both

    if (!workspaceId)
      return res
        .status(400)
        .json({ success: false, error: "missing_workspace_id" });

    const upcoming =
      view === "past"
        ? []
        : await RoomsRepository.findUpcomingMeetings(workspaceId);
    const past =
      view === "upcoming"
        ? []
        : await RoomsRepository.findPastMeetings(workspaceId);

    res.json({ success: true, upcoming: upcoming || [], past: past || [] });
  } catch (err) {
    console.error("Error in /api/v1/meetings/workspace/:workspaceId:", err);
    res
      .status(500)
      .json({ success: false, error: err.message || "internal_error" });
  }
});

// GET /api/v1/meetings/user/attended - meetings the user has attendance records for (past)
router.get("/user/attended", requireAuth, async (req, res) => {
  try {
    const userId = req.user && req.user.id;
    if (!userId)
      return res.status(401).json({ success: false, error: "unauthenticated" });

    const attendance = await AttendanceRepository.findByUser(userId, {
      page: 1,
      limit: 1000,
    });
    const roomIds = (attendance || []).map((a) => a.room_id).filter(Boolean);
    const rooms =
      roomIds.length > 0 ? await RoomsRepository.findByIds(roomIds) : [];

    // Sort by scheduled_end_time desc (most recent first)
    rooms.sort((a, b) => {
      const ta = a.scheduled_end_time || a.scheduled_start_time || 0;
      const tb = b.scheduled_end_time || b.scheduled_start_time || 0;
      return new Date(tb) - new Date(ta);
    });

    res.json({ success: true, meetings: rooms || [] });
  } catch (err) {
    console.error("Error in /api/v1/meetings/user/attended:", err);
    res
      .status(500)
      .json({ success: false, error: err.message || "internal_error" });
  }
});

export default router;
