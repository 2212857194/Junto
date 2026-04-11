import WorkspacesRepository from "../../infra/drizzle/repositories/WorkspacesRepository.js";
import WorkspaceMembersRepository from "../../infra/drizzle/repositories/WorkspaceMembersRepository.js";
import RoomsRepository from "../../infra/drizzle/repositories/RoomsRepository.js";
import AuditLogsRepository from "../../infra/drizzle/repositories/AuditLogsRepository.js";
import * as workspaceService from "../../services/workspace/workspaceService.js";

class WorkspacesController {
  async listWorkspaces(req, res) {
    try {
      const page = parseInt(req.query.page || "1", 10);
      const limit = parseInt(req.query.limit || "50", 10);
      const workspaces = await WorkspacesRepository.listActiveWorkspaces(limit);
      // basic pagination not implemented in repo - return what we have
      return res.json({ success: true, data: workspaces, page, limit });
    } catch (error) {
      console.error("listWorkspaces error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async getWorkspace(req, res) {
    try {
      const { id } = req.params;
      const ws = await WorkspacesRepository.findById(id);
      if (!ws)
        return res
          .status(404)
          .json({ success: false, message: "Workspace not found" });

      // augment with member count and meetings count
      const total_members =
        (await WorkspaceMembersRepository.findByWorkspaceId(id))?.length || 0;
      const total_meetings = await RoomsRepository.countByWorkspace(id);

      return res.json({
        success: true,
        data: { ...ws, total_members, total_meetings },
      });
    } catch (error) {
      console.error("getWorkspace error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async createWorkspace(req, res) {
    try {
      const payload = req.body || {};
      // minimal required fields
      const required = ["name", "created_by"];
      for (const r of required) {
        if (!payload[r])
          return res
            .status(400)
            .json({ success: false, message: `${r} is required` });
      }

      // normalize privacy settings
      const workspaceData = {
        name: payload.name,
        description: payload.description || null,
        type: payload.type || "team",
        access_mode: payload.access_mode || "public",
        password: payload.password || null,
        created_by: payload.created_by,
        is_active: true,
      };

      const created = await WorkspacesRepository.create(workspaceData);

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_create_workspace",
        action_details: JSON.stringify({
          workspace_id: created.workspace_id,
          name: created.name,
        }),
        resource_type: "workspace",
        resource_id: created.workspace_id,
      });

      return res.json({ success: true, data: created });
    } catch (error) {
      console.error("createWorkspace error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async updateWorkspace(req, res) {
    try {
      const { id } = req.params;
      const payload = req.body || {};
      const allowed = [
        "name",
        "description",
        "type",
        "access_mode",
        "password",
        "is_active",
        "max_storage_gb",
      ];
      const update = {};
      for (const k of allowed)
        if (Object.prototype.hasOwnProperty.call(payload, k))
          update[k] = payload[k];
      update.updated_at = new Date();

      const updated = await WorkspacesRepository.update(id, update);

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_update_workspace",
        action_details: JSON.stringify({ workspace_id: id, changes: update }),
        resource_type: "workspace",
        resource_id: id,
      });

      return res.json({ success: true, data: updated });
    } catch (error) {
      console.error("updateWorkspace error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async deleteWorkspace(req, res) {
    try {
      const { id } = req.params;
      const deleted = await WorkspacesRepository.softDelete(id);

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_disable_workspace",
        action_details: JSON.stringify({ workspace_id: id }),
        resource_type: "workspace",
        resource_id: id,
      });

      return res.json({ success: true, data: deleted });
    } catch (error) {
      console.error("deleteWorkspace error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async changeOwner(req, res) {
    try {
      const { id } = req.params;
      const { owner_id } = req.body || {};
      if (!owner_id)
        return res
          .status(400)
          .json({ success: false, message: "owner_id is required" });

      const updated = await WorkspacesRepository.update(id, {
        created_by: owner_id,
      });

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_change_workspace_owner",
        action_details: JSON.stringify({
          workspace_id: id,
          new_owner: owner_id,
        }),
        resource_type: "workspace",
        resource_id: id,
      });

      return res.json({ success: true, data: updated });
    } catch (error) {
      console.error("changeOwner error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async stats(req, res) {
    try {
      const { id } = req.params;
      const stats = await workspaceService.calculateWorkspaceStats(id);
      return res.json({ success: true, data: stats });
    } catch (error) {
      console.error("workspace stats error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  // Members management for admin
  async listMembers(req, res) {
    try {
      const { id } = req.params; // workspace id
      const members = await WorkspaceMembersRepository.findByWorkspaceId(id);
      return res.json({ success: true, data: members });
    } catch (error) {
      console.error("listMembers error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async updateMemberRole(req, res) {
    try {
      const { id, userId } = req.params; // workspace id, user id
      const { role } = req.body || {};
      if (!role)
        return res
          .status(400)
          .json({ success: false, message: "role is required" });

      const updated = await WorkspaceMembersRepository.updateRole(
        id,
        userId,
        role,
      );

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_update_member_role",
        action_details: JSON.stringify({
          workspace_id: id,
          user_id: userId,
          role,
        }),
        resource_type: "workspace_member",
        resource_id: userId,
      });

      return res.json({ success: true, data: updated });
    } catch (error) {
      console.error("updateMemberRole error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async removeMember(req, res) {
    try {
      const { id, userId } = req.params;
      const removed = await WorkspaceMembersRepository.removeMember(id, userId);

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_remove_member",
        action_details: JSON.stringify({ workspace_id: id, user_id: userId }),
        resource_type: "workspace_member",
        resource_id: userId,
      });

      return res.json({ success: true, data: removed });
    } catch (error) {
      console.error("removeMember error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
}

export default new WorkspacesController();
