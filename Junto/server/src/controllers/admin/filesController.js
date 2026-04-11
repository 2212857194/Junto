import WorkspaceFilesRepository from "../../infra/drizzle/repositories/WorkspaceFilesRepository.js";
import SharedDocumentsRepository from "../../infra/drizzle/repositories/SharedDocumentsRepository.js";
import AuditLogsRepository from "../../infra/drizzle/repositories/AuditLogsRepository.js";
import WorkspaceFilesService from "../../services/workspace/workspaceFilesService.js";

class FilesController {
  async listFiles(req, res) {
    try {
      const { workspace_id, page = 1, limit = 100 } = req.query || {};
      if (workspace_id) {
        const files = await WorkspaceFilesRepository.listByWorkspace(workspace_id, Number(limit));
        return res.json({ success: true, data: files });
      }

      // fallback: list shared documents
      const shared = await SharedDocumentsRepository.list({ limit: Number(limit) });
      return res.json({ success: true, data: shared });
    } catch (error) {
      console.error("listFiles error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async deleteFile(req, res) {
    try {
      const { id } = req.params;
      const { type = "workspace" } = req.query || {};

      if (type === "workspace") {
        const file = await WorkspaceFilesRepository.findById(id);
        if (!file) return res.status(404).json({ success: false, message: "File not found" });
        await WorkspaceFilesRepository.delete(id);

        await AuditLogsRepository.create({
          user_id: req.user?.id || null,
          action_type: "admin_delete_file",
          action_details: JSON.stringify({ file_id: id, workspace_id: file.workspace_id }),
          resource_type: "workspace_file",
          resource_id: id,
        });

        return res.json({ success: true });
      } else {
        const doc = await SharedDocumentsRepository.findById(id);
        if (!doc) return res.status(404).json({ success: false, message: "Document not found" });
        await SharedDocumentsRepository.deleteById(id);

        await AuditLogsRepository.create({
          user_id: req.user?.id || null,
          action_type: "admin_delete_shared_doc",
          action_details: JSON.stringify({ doc_id: id }),
          resource_type: "shared_document",
          resource_id: id,
        });

        return res.json({ success: true });
      }
    } catch (error) {
      console.error("deleteFile error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  async storageUsage(req, res) {
    try {
      // Attempt to calculate storage usage by summing sizes in WorkspaceFilesRepository or SharedDocuments
      const { workspace_id } = req.query || {};
      const usage = await WorkspaceFilesService.calculateStorageUsage(workspace_id);
      return res.json({ success: true, data: usage });
    } catch (error) {
      console.error("storageUsage error:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
}

export default new FilesController();