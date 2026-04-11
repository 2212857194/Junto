import AuthUsersRepository from "../../infra/drizzle/repositories/AuthUsersRepository.js";
import AuthCredentialsRepository from "../../infra/drizzle/repositories/AuthCredentialsRepository.js";
import SessionsRepository from "../../infra/drizzle/repositories/SessionsRepository.js";
import AuditLogsRepository from "../../infra/drizzle/repositories/AuditLogsRepository.js";
import bcrypt from "bcryptjs";

class UsersController {
  async listUsers(req, res) {
    try {
      const page = parseInt(req.query.page || "1", 10);
      const limit = parseInt(req.query.limit || "50", 10);
      const search = req.query.search || null;
      const email = req.query.email || null;
      const role = req.query.role || null;
      const status = req.query.status || null; // active|banned|deleted

      const users = await AuthUsersRepository.searchWithFilters({
        search,
        email,
        role,
        status,
        page,
        limit,
      });

      return res.json({ success: true, data: users, page, limit });
    } catch (error) {
      console.error("listUsers error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async getUser(req, res) {
    try {
      const { id } = req.params;
      const u = await AuthUsersRepository.findById(id);
      if (!u)
        return res
          .status(404)
          .json({ success: false, message: "User not found" });
      return res.json({ success: true, data: u });
    } catch (error) {
      console.error("getUser error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async updateUser(req, res) {
    try {
      const { id } = req.params;
      const payload = req.body || {};

      // Allowed fields to change via admin override
      const allowed = [
        "email",
        "name",
        "role",
        "is_super_admin",
        "phone",
        "user_metadata",
        "raw_user_meta_data",
        "deleted_at",
        "banned_until",
      ];

      const update = {};
      for (const k of allowed) {
        if (Object.prototype.hasOwnProperty.call(payload, k))
          update[k] = payload[k];
      }

      update.updated_at = new Date();

      const updated = await AuthUsersRepository.update(id, update);

      // Audit log
      try {
        await AuditLogsRepository.create({
          user_id: req.user?.id || null,
          action_type: "admin_update_user",
          action_details: JSON.stringify({ target_user: id, changes: update }),
          resource_type: "user",
          resource_id: id,
        });
      } catch (e) {
        console.warn(
          "Failed to write audit log for admin_update_user",
          e.message || e,
        );
      }

      return res.json({ success: true, data: updated });
    } catch (error) {
      console.error("updateUser error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async banUser(req, res) {
    try {
      const { id } = req.params;
      const { until, reason } = req.body || {};

      let bannedUntil = null;
      if (until === "permanent" || until === "perma") {
        bannedUntil = new Date("2099-12-31T23:59:59Z");
      } else if (typeof until === "string" && until) {
        bannedUntil = new Date(until);
      } else if (until instanceof Date) {
        bannedUntil = until;
      }

      const updated = await AuthUsersRepository.update(id, {
        banned_until: bannedUntil,
        updated_at: new Date(),
      });

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_ban_user",
        action_details: JSON.stringify({
          target_user: id,
          banned_until: bannedUntil,
          reason,
        }),
        resource_type: "user",
        resource_id: id,
      });

      return res.json({ success: true, data: updated });
    } catch (error) {
      console.error("banUser error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async resetPassword(req, res) {
    try {
      const { id } = req.params;
      let { password } = req.body || {};
      if (!password || password.length < 8) {
        return res.status(400).json({
          success: false,
          message: "Password must be provided and >= 8 characters",
        });
      }

      const hashed = await bcrypt.hash(password, 10);

      // If credentials exist update otherwise create
      const existingCred = await AuthCredentialsRepository.findByUserId(id);
      if (existingCred) {
        await AuthCredentialsRepository.updateByUserId(id, {
          password_hash: hashed,
        });
      } else {
        await AuthCredentialsRepository.create({
          user_id: id,
          password_hash: hashed,
        });
      }

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_reset_password",
        action_details: JSON.stringify({ target_user: id }),
        resource_type: "user",
        resource_id: id,
      });

      return res.json({
        success: true,
        message: "Password reset successfully",
      });
    } catch (error) {
      console.error("resetPassword error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async listSessions(req, res) {
    try {
      const { id } = req.params;
      const sessions = await SessionsRepository.findByUserId(id);
      return res.json({ success: true, data: sessions });
    } catch (error) {
      console.error("listSessions error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async terminateSessions(req, res) {
    try {
      const { id } = req.params;
      const deleted = await SessionsRepository.deleteByUserId(id);

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_terminate_sessions",
        action_details: JSON.stringify({
          target_user: id,
          deleted_count: Array.isArray(deleted) ? deleted.length : 0,
        }),
        resource_type: "user",
        resource_id: id,
      });

      return res.json({ success: true, data: deleted });
    } catch (error) {
      console.error("terminateSessions error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async deleteUser(req, res) {
    try {
      const { id } = req.params;
      const existing = await AuthUsersRepository.findById(id);
      if (!existing) {
        return res
          .status(404)
          .json({ success: false, message: "User not found" });
      }

      // Soft-delete the user (set deleted_at) to preserve referential integrity
      const deleted = await AuthUsersRepository.update(id, {
        deleted_at: new Date(),
        updated_at: new Date(),
      });

      await AuditLogsRepository.create({
        user_id: req.user?.id || null,
        action_type: "admin_delete_user",
        action_details: JSON.stringify({ target_user: id }),
        resource_type: "user",
        resource_id: id,
      });

      return res.json({ success: true, data: deleted });
    } catch (error) {
      console.error("deleteUser error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
}

export default new UsersController();
