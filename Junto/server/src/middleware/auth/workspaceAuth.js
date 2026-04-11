// /server/src/middleware/auth/workspaceAuth.js

import {
  WorkspaceMembersRepository,
  WorkspacesRepository,
} from "../../infra/drizzle/repositories/index.js";

export const checkWorkspaceAccess = async (req, res, next) => {
  try {
    let workspaceId = req.params.workspace_id || req.params.id;
    const userId = req.user && req.user.id ? req.user.id : null;

    // Normalize workspace identifier: if a short code/slug was provided, resolve to UUID
    const isUuid = (id) =>
      typeof id === "string" && /^[0-9a-fA-F\-]{36}$/.test(id);
    if (!isUuid(workspaceId)) {
      let resolved = null;
      try {
        resolved = await WorkspacesRepository.findByAccessCode(workspaceId);
      } catch (e) {
        // resolution failed - treat as unresolved
        resolved = null;
      }

      if (resolved && resolved.workspace_id) {
        workspaceId = resolved.workspace_id;
        // update params so downstream handlers see normalized id
        req.params.id = workspaceId;
        req.params.workspace_id = workspaceId;
      } else {
        // If we cannot resolve a non-UUID identifier, reject early to avoid DB UUID parse errors
        return res.status(400).json({ error: "Invalid workspace identifier" });
      }
    }

    console.log(
      `🔒 checkWorkspaceAccess: Checking access for User ID: ${userId} in Workspace ID: ${workspaceId}`,
    );

    // Use repository instead of Supabase client
    const member = await WorkspaceMembersRepository.findActiveMember(
      workspaceId,
      userId,
    );

    if (member) {
      req.member = member;
      return next();
    }

    // Not a member; fetch workspace to determine if public or owner fallback applies
    let workspace = await WorkspacesRepository.findById(workspaceId);
    // If not found, maybe caller supplied chat_id (chat id is stored on workspace.chat_id)
    if (!workspace) {
      try {
        const byChat = await WorkspacesRepository.findByChatId(workspaceId);
        if (byChat && byChat.workspace_id) {
          workspace = byChat;
          workspaceId = byChat.workspace_id;
          // normalize params for downstream handlers
          req.params.id = workspaceId;
          req.params.workspace_id = workspaceId;
        }
      } catch (e) {
        // ignore and fallthrough
      }
    }

    if (!workspace) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    // Owner fallback: allow if userId matches creator
    if (userId && workspace.created_by === userId) {
      req.member = {
        workspace_id: workspaceId,
        user_id: userId,
        role: "owner",
        is_active: true,
        created_at: workspace.created_at || new Date(),
      };
      return next();
    }

    // Public workspace: allow read access even for unauthenticated users
    // if the workspace access_mode is 'public' and the workspace is active
    if (workspace.access_mode === "public" && workspace.is_active) {
      req.member = {
        workspace_id: workspaceId,
        user_id: userId,
        role: "guest",
        is_active: true,
        created_at: workspace.created_at || new Date(),
      };
      return next();
    }

    return res.status(403).json({ error: "Access denied to workspace" });
  } catch (error) {
    console.error("Error checking workspace access:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const checkWorkspaceOwner = async (req, res, next) => {
  try {
    const workspaceId = req.params.workspace_id || req.params.id;
    const userId = req.user.id;

    const workspace = await WorkspacesRepository.findById(workspaceId);

    if (!workspace) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    if (workspace.created_by !== userId) {
      return res
        .status(403)
        .json({ error: "Only workspace owner can perform this action" });
    }

    next();
  } catch (error) {
    console.error("Error checking workspace ownership:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const checkWorkspaceAdmin = async (req, res, next) => {
  try {
    const workspaceId = req.params.workspace_id || req.params.id;
    const userId = req.user.id;

    const member = await WorkspaceMembersRepository.findActiveMember(
      workspaceId,
      userId,
    );

    if (!member) {
      return res.status(403).json({ error: "Access denied" });
    }

    if (!["owner", "admin"].includes(member.role)) {
      return res.status(403).json({ error: "Admin privileges required" });
    }

    next();
  } catch (error) {
    console.error("Error checking admin privileges:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
