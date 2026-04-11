// routes/index.js
import express from "express";
import apiAuthRoutes from "./api/auth.js";
import authAccountsRoutes from "./auth-accounts.js";
import oauthApiRoutes from "./api/oauth.js";
import roomsApiRoutes from "./api/rooms.js";
import personalRoomRoutes from "./personal-room.js";
import calendarRoutes from "./calendar.js";
import userRoutes from "./users.js";
import workspaceRoutes from "./workspace/workspace.js";
import workspaceChatRoutes from "./workspace/workspace-chat.js";
import workspaceFilesRoutes from "./workspace/workspace-files.js";
import chatRoutes from "./chat.js";
import chatbotRoutes from "./chatbot.js";
import searchRoutes from "./search.js";
import aiRoutes from "./ai/ai-routes.js";
import dashboardRoutes from "./api/dashboard.js";
import meetingsRoutes from "./api/meetings.js";
import whiteboardRoutes from "./meeting/whiteboard.js";
import adminApiRoutes from "./admin-api.js";
import adminViewRoutes from "./admin.js";
import roomViewRoutes from "./room.js";
import transcribeRoutes from "./api/transcribe.js";
const router = express.Router();

router.use("/api/v1/auth", apiAuthRoutes);
router.use("/auth/accounts", authAccountsRoutes);
router.use("/api/auth", oauthApiRoutes);
// Mount rooms API (used by client /create-room page)
router.use("/api", roomsApiRoutes);
router.use("/api", transcribeRoutes);
router.use("/api/v1", personalRoomRoutes);
router.use("/api/v1/calendar", calendarRoutes);
router.use("/api/users", userRoutes);
// Provide compatibility for v1 client calls that expect /api/v1/users
router.use("/api/v1/users", userRoutes);
router.use("/api/v1/workspaces", workspaceRoutes);
router.use("/api/v1/workspaces", workspaceChatRoutes);
router.use("/api/v1/workspaces", workspaceFilesRoutes);
router.use("/api/v1/chat", chatRoutes);
router.use("/api/chatbot", chatbotRoutes);
router.use("/api/v1/search", searchRoutes);
router.use("/api/v1/dashboard", dashboardRoutes);
router.use("/api/v1/meetings", meetingsRoutes);
// Mount whiteboard save/upload route used by client at /meeting/whiteboard/:roomId/save
router.use("/meeting/whiteboard", whiteboardRoutes);
router.use("/api/v1/ai", aiRoutes);
// admin API
router.use("/api/v1/admin", adminApiRoutes);
router.use("/admin-dashboard", adminViewRoutes);
// Provide a compatible alias at /admin for existing links
router.use("/admin", adminViewRoutes);

// Room view route - renders /room/:id
router.use(roomViewRoutes);

export default router;
