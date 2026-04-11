import RolesRepository from "../../infra/drizzle/repositories/RolesRepository.js";
import UserRolesRepository from "../../infra/drizzle/repositories/UserRolesRepository.js";
import AuthUsersRepository from "../../infra/drizzle/repositories/AuthUsersRepository.js";
import AuditLogsRepository from "../../infra/drizzle/repositories/AuditLogsRepository.js";

class RolesController {
  async listRoles(req, res) {
    try {
      const { page = 1, limit = 25, search = null } = req.body || {};
      const roles = await RolesRepository.findMany({ search, page, limit });
      const total = await RolesRepository.countAll({ search });
      const pages = Math.ceil(total / limit);
      return res.json({ success: true, data: roles, total, pages });
    } catch (error) {
      console.error("listRoles error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async getRole(req, res) {
    try {
      const { id } = req.params;
      const r = await RolesRepository.findById(id);
      if (!r)
        return res
          .status(404)
          .json({ success: false, message: "Role not found" });
      return res.json({ success: true, data: r });
    } catch (error) {
      console.error("getRole error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async createRole(req, res) {
    try {
      const { name, description, permissions = [] } = req.body || {};
      if (!name)
        return res
          .status(400)
          .json({ success: false, message: "Name is required" });

      const existing = await RolesRepository.findByName(name);
      if (existing)
        return res
          .status(400)
          .json({ success: false, message: "Role already exists" });

      const role = await RolesRepository.create({
        name,
        description,
        permissions,
      });

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_create_role",
        action_details: JSON.stringify({ role_id: role.id, name }),
        resource_type: "role",
        resource_id: role.id,
      });

      return res.json({ success: true, data: role });
    } catch (error) {
      console.error("createRole error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async updateRole(req, res) {
    try {
      const { id } = req.params;
      const { name, description, permissions, is_active } = req.body || {};

      const updated = await RolesRepository.update(id, {
        name,
        description,
        permissions,
        is_active,
      });

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_update_role",
        action_details: JSON.stringify({
          role_id: id,
          changes: { name, description, permissions, is_active },
        }),
        resource_type: "role",
        resource_id: id,
      });

      return res.json({ success: true, data: updated });
    } catch (error) {
      console.error("updateRole error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async deleteRole(req, res) {
    try {
      const { id } = req.params;
      const deleted = await RolesRepository.delete(id);

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_delete_role",
        action_details: JSON.stringify({ role_id: id }),
        resource_type: "role",
        resource_id: id,
      });

      return res.json({ success: true, data: deleted });
    } catch (error) {
      console.error("deleteRole error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async assignRole(req, res) {
    try {
      const { id } = req.params; // role id
      const { user_id, email } = req.body || {};

      let user = null;
      if (user_id) user = await AuthUsersRepository.findById(user_id);
      else if (email) user = await AuthUsersRepository.findByEmail(email);
      else
        return res
          .status(400)
          .json({ success: false, message: "user_id or email required" });

      if (!user)
        return res
          .status(404)
          .json({ success: false, message: "User not found" });

      const assignment = await UserRolesRepository.assignRoleToUser(
        user.id,
        id
      );

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_assign_role",
        action_details: JSON.stringify({ role_id: id, target_user: user.id }),
        resource_type: "role",
        resource_id: id,
      });

      return res.json({ success: true, data: assignment });
    } catch (error) {
      console.error("assignRole error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async unassignRole(req, res) {
    try {
      const { id } = req.params; // role id
      const { user_id, email } = req.body || {};

      let user = null;
      if (user_id) user = await AuthUsersRepository.findById(user_id);
      else if (email) user = await AuthUsersRepository.findByEmail(email);
      else
        return res
          .status(400)
          .json({ success: false, message: "user_id or email required" });

      if (!user)
        return res
          .status(404)
          .json({ success: false, message: "User not found" });

      const removed = await UserRolesRepository.removeRoleFromUser(user.id, id);

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_unassign_role",
        action_details: JSON.stringify({ role_id: id, target_user: user.id }),
        resource_type: "role",
        resource_id: id,
      });

      return res.json({ success: true, data: removed });
    } catch (error) {
      console.error("unassignRole error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async listRoleUsers(req, res) {
    try {
      const { id } = req.params;
      const { page = 1, limit = 50 } = req.query || {};
      const users = await RolesRepository.listUsers(id, {
        page: Number(page),
        limit: Number(limit),
      });
      return res.json({ success: true, data: users });
    } catch (error) {
      console.error("listRoleUsers error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async listUserRoles(req, res) {
    try {
      const { id } = req.params; // user id
      const rows = await UserRolesRepository.findRolesByUserId(id);
      const roleIds = rows.map((r) => r.role_id);
      const roles = await Promise.all(
        roleIds.map((rid) => RolesRepository.findById(rid))
      );
      return res.json({ success: true, data: roles.filter(Boolean) });
    } catch (error) {
      console.error("listUserRoles error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
}

export default new RolesController();
