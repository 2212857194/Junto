import express from "express";
import requireAuth from "../../middleware/auth/requireAuth.js";
import {
  WorkspaceMembersRepository,
  WorkspacesRepository,
  RoomsRepository,
  MessagesRepository,
  DirectMessagesRepository,
} from "../../infra/drizzle/repositories/index.js";

const router = express.Router();

// GET /api/v1/dashboard/stats
router.get("/stats", requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;

    // 1) Count unread direct messages using repository
    const dmUnread = await DirectMessagesRepository.count({
      recipient_id: userId,
      is_read: false,
    });

    let workspaceUnread = 0;

    // 2) Get user's workspace memberships via repository
    const memberships = await WorkspaceMembersRepository.findByUserId(userId);
    const workspaceIds = (memberships || []).map((w) => w.workspace_id);

    // 3) Compute meeting counts (today / next 7 days)
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date(startOfToday);
    endOfToday.setDate(endOfToday.getDate() + 1);

    const now = new Date();
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);

    let meetingsToday = 0;
    let meetingsNextWeek = 0;

    if (workspaceIds.length > 0) {
      try {
        meetingsToday = await RoomsRepository.countScheduledBetween(
          workspaceIds,
          startOfToday,
          endOfToday
        );
        meetingsNextWeek = await RoomsRepository.countScheduledBetween(
          workspaceIds,
          now,
          nextWeek
        );
      } catch (e) {
        console.error("Error counting meetings via repository:", e);
      }

      // Map workspace IDs -> workspace chat_ids and count messages
      try {
        const workspaceRecords = await Promise.all(
          workspaceIds.map((id) => WorkspacesRepository.findById(id))
        );
        const chatIds = (workspaceRecords || [])
          .map((w) => w?.chat_id)
          .filter(Boolean);

        if (chatIds.length > 0) {
          const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
          workspaceUnread = await MessagesRepository.countByChatIdsSince(
            chatIds,
            since24h
          );
        }
      } catch (e) {
        console.error(
          "Error counting workspace messages via MessagesRepository:",
          e
        );
      }
    }

    const totalUnread = (dmUnread || 0) + (workspaceUnread || 0);

    res.json({
      success: true,
      meetingsToday: meetingsToday || 0,
      meetingsNextWeek: meetingsNextWeek || 0,
      dmUnread: dmUnread || 0,
      workspaceUnread: workspaceUnread || 0,
      totalUnread,
    });
  } catch (error) {
    console.error("Error in /api/v1/dashboard/stats:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/v1/dashboard/workspace-chats
router.get("/workspace-chats", requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;

    const memberships = await WorkspaceMembersRepository.findByUserId(userId);
    const workspaceIds = (memberships || []).map((m) => m.workspace_id);
    if (workspaceIds.length === 0)
      return res.json({ success: true, chat_ids: [] });

    const workspaceRecords = await Promise.all(
      workspaceIds.map((id) => WorkspacesRepository.findById(id))
    );

    const chatIds = (workspaceRecords || [])
      .map((w) => w?.chat_id)
      .filter(Boolean);
    res.json({ success: true, chat_ids: chatIds });
  } catch (err) {
    console.error("Error in /workspace-chats:", err);
    res.status(500).json({ success: false, error: err.message || err });
  }
});

export default router;
