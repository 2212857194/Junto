import tebiStorageService from "../../services/tebiStorageService.js";
import { checkWorkspaceOwnership } from "../../services/workspace/workspaceService.js";
import { mimeToCategory } from "../../utils/helpers.js";
import {
  WorkspaceFilesRepository,
  WorkspaceFileViewsRepository,
  WorkspacesRepository,
  WorkspacePermissionsRepository,
} from "../../infra/drizzle/repositories/index.js";
import WorkspaceFilesService from "../../services/workspace/workspaceFilesService.js";
import UserProfileRepository from "../../infra/drizzle/repositories/UserProfileRepository.js";

const ALLOWED_MIME = {
  word: [
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
  excel: [
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ],
  powerpoint: [
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ],
  pdf: ["application/pdf"],
};

export const listFiles = async (req, res) => {
  try {
    const { id: workspaceId } = req.params;
    const { type, search } = req.query;

    // Ensure access checked by middleware
    const files =
      (await WorkspaceFilesRepository.listByWorkspace(workspaceId, 1000)) || [];

    // fetch uploader profiles in batch
    const uploaderIds = [
      ...new Set(files.map((f) => f.uploaded_by).filter(Boolean)),
    ];
    let profiles = [];
    if (uploaderIds.length) {
      profiles = await UserProfileRepository.findByUserIds(uploaderIds);
    }

    // fetch last views
    const fileIds = files.map((f) => f.file_id);
    let views = [];
    if (fileIds.length) {
      views = await WorkspaceFileViewsRepository.findByFileIds(fileIds);
    }

    const filesWithMeta = files
      .map((f) => {
        const uploader =
          profiles.find((p) => p.user_id === f.uploaded_by) || null;
        const fileViews = views.filter((x) => x.file_id === f.file_id);
        const lastViewed =
          fileViews.sort(
            (a, b) => new Date(b.viewed_at) - new Date(a.viewed_at),
          )[0] || null;

        return {
          ...f,
          uploader_profile: uploader,
          category: mimeToCategory(f.file_type, f.file_name),
          last_viewed: lastViewed ? lastViewed.viewed_at : null,
        };
      })
      .filter((f) => {
        if (type && type !== "all") {
          if (f.category !== type) return false;
        }
        if (search) {
          const q = search.toLowerCase();
          const nameMatch = f.file_name?.toLowerCase().includes(q);
          const uploaderMatch = f.uploader_profile?.full_name
            ?.toLowerCase()
            .includes(q);
          return nameMatch || uploaderMatch;
        }
        return true;
      });

    res.json({ success: true, files: filesWithMeta });
  } catch (error) {
    console.error("Error listing workspace files:", error);
    res.status(500).json({ error: "Failed to list files" });
  }
};

export const uploadFile = async (req, res) => {
  try {
    const { id: workspaceId } = req.params;
    const file = req.file;
    const userId = req.user.id;

    if (!file) return res.status(400).json({ error: "No file provided" });

    // permission: owner always allowed; otherwise check workspace_permissions if needed
    const isOwner = await checkWorkspaceOwnership(workspaceId, userId);
    if (!isOwner) {
      // Check workspace_permissions for role
      const role = req.member?.role || "member";
      const perm = await WorkspacePermissionsRepository.findPermission(
        workspaceId,
        role,
        "files.share",
      );

      if (perm && perm.permission_value === false) {
        return res
          .status(403)
          .json({ error: "Sharing files is disabled for your role" });
      }
    }

    // validate mime
    const category = mimeToCategory(file.mimetype, file.originalname);
    if (!["word", "excel", "powerpoint", "pdf"].includes(category)) {
      return res.status(400).json({
        error: "Unsupported file type. Allowed: Word, Excel, PowerPoint, PDF",
      });
    }

    // Enforce workspace storage quota
    try {
      const ws = await WorkspacesRepository.findById(workspaceId);
      if (ws) {
        const maxGb = Number(ws.max_storage_gb || 0);
        if (maxGb > 0) {
          const usage =
            await WorkspaceFilesService.calculateStorageUsage(workspaceId);
          const currentBytes = Number(usage.total_bytes || 0);
          const incomingBytes = Number(file.size || 0);
          const totalBytesAfter = currentBytes + incomingBytes;
          const maxBytes = maxGb * 1024 * 1024 * 1024;
          if (totalBytesAfter > maxBytes) {
            return res
              .status(400)
              .json({ error: "Workspace storage quota exceeded" });
          }
        }
      }
    } catch (e) {
      console.warn("Failed to enforce storage quota check:", e?.message || e);
    }

    // upload to storage
    const url = await tebiStorageService.uploadFileFromData({
      buffer: file.buffer,
      name: file.originalname,
      type: file.mimetype,
      folder: `workspaces/${workspaceId}`,
    });

    const storage_path = url.replace(`${process.env.TEBI_PUBLIC_URL}/`, "");

    // resolve uploader display name if available
    const uploaderProfile =
      (await UserProfileRepository.findByUserId(userId)) || null;
    const uploadedByName = uploaderProfile?.full_name || null;

    const inserted = await WorkspaceFilesRepository.create({
      workspace_id: workspaceId,
      uploaded_by: userId,
      uploaded_by_name: uploadedByName,
      file_name: file.originalname,
      file_type: file.mimetype,
      file_size: file.size,
      file_url: url,
      storage_path,
      description: req.body.description || null,
      folder_path: req.body.folder_path || "/",
      is_shared: req.body.is_shared !== undefined ? req.body.is_shared : true,
      created_at: new Date(),
    });

    res.json({ success: true, file: inserted });
    // Update workspace current_storage_gb (best-effort accurate total)
    try {
      const usage =
        await WorkspaceFilesService.calculateStorageUsage(workspaceId);
      const totalGb = Number(
        (Number(usage.total_bytes || 0) / 1024 ** 3).toFixed(2),
      );
      await WorkspacesRepository.update(workspaceId, {
        current_storage_gb: totalGb,
      });
    } catch (e) {
      console.warn(
        "Failed to update workspace storage after upload",
        e?.message || e,
      );
    }
  } catch (error) {
    console.error("Error uploading file:", error);
    res.status(500).json({ error: "Failed to upload file" });
  }
};

export const replaceFile = async (req, res) => {
  try {
    const { id: workspaceId, fileId } = req.params;
    const userId = req.user.id;
    const fileObj = req.file;

    if (!fileObj)
      return res.status(400).json({ error: "No replacement file provided" });

    const existing = await WorkspaceFilesRepository.findById(fileId);
    if (!existing) return res.status(404).json({ error: "File not found" });

    const isOwner = await checkWorkspaceOwnership(workspaceId, userId);
    if (existing.uploaded_by !== userId && !isOwner) {
      return res.status(403).json({
        error: "Only uploader or workspace owner can replace this file",
      });
    }

    // upload new file
    const url = await tebiStorageService.uploadFileFromData({
      buffer: fileObj.buffer,
      name: fileObj.originalname,
      type: fileObj.mimetype,
      folder: `workspaces/${workspaceId}`,
    });

    // delete old
    try {
      if (existing.file_url)
        await tebiStorageService.deleteFile(existing.file_url);
    } catch (e) {
      console.warn(
        "Warning: failed to delete previous file from storage",
        e?.message || e,
      );
    }

    const storage_path = url.replace(`${process.env.TEBI_PUBLIC_URL}/`, "");

    const updated = await WorkspaceFilesRepository.update(fileId, {
      file_name: fileObj.originalname,
      file_type: fileObj.mimetype,
      file_size: fileObj.size,
      file_url: url,
      storage_path,
      updated_at: new Date(),
      // update created_at as well so the table's "Upload Date" reflects the replacement time
      created_at: new Date(),
      // store updater display name for UI
      updated_by_name:
        (await UserProfileRepository.findByUserId(userId))?.full_name || null,
    });

    res.json({ success: true, file: updated });
  } catch (error) {
    console.error("Error replacing file:", error);
    res.status(500).json({ error: "Failed to replace file" });
  }
};

export const deleteFile = async (req, res) => {
  try {
    const { id: workspaceId, fileId } = req.params;
    const userId = req.user.id;

    const existing = await WorkspaceFilesRepository.findById(fileId);
    if (!existing) return res.status(404).json({ error: "File not found" });

    const isOwner = await checkWorkspaceOwnership(workspaceId, userId);
    if (existing.uploaded_by !== userId && !isOwner) {
      return res.status(403).json({
        error: "Only uploader or workspace owner can delete this file",
      });
    }

    try {
      if (existing.file_url)
        await tebiStorageService.deleteFile(existing.file_url);
    } catch (e) {
      console.warn(
        "Warning: failed to delete file from storage",
        e?.message || e,
      );
    }

    // remove any dependent view records first to avoid FK constraint errors
    try {
      await WorkspaceFileViewsRepository.deleteByFileId(fileId);
    } catch (e) {
      console.warn(
        "Warning: failed to delete file view records:",
        e?.message || e,
      );
    }

    await WorkspaceFilesRepository.delete(fileId);

    // After deletion, update workspace current_storage_gb (best-effort)
    try {
      const usage =
        await WorkspaceFilesService.calculateStorageUsage(workspaceId);
      const totalGb = Number(
        (Number(usage.total_bytes || 0) / 1024 ** 3).toFixed(2),
      );
      await WorkspacesRepository.update(workspaceId, {
        current_storage_gb: totalGb,
      });
    } catch (e) {
      console.warn(
        "Failed to update workspace storage after delete",
        e?.message || e,
      );
    }

    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting file:", error);
    res.status(500).json({ error: "Failed to delete file" });
  }
};

export const previewFile = async (req, res) => {
  try {
    const { fileId } = req.params;
    const file = await WorkspaceFilesRepository.findById(fileId);

    if (!file) return res.status(404).json({ error: "File not found" });

    // Allow forcing download via query param `download=true` or `mode=download`
    const isDownload =
      (req.query &&
        (req.query.download === "true" || req.query.mode === "download")) ||
      false;
    const disposition = isDownload
      ? `attachment; filename="${file.file_name.replace(/"/g, "")}"`
      : null;

    const signed = await tebiStorageService.generatePresignedUrl(
      file.storage_path,
      disposition,
    );
    res.json({ success: true, url: signed });
  } catch (error) {
    console.error("Error generating preview url:", error);
    res.status(500).json({ error: "Failed to generate preview url" });
  }
};

export const recordView = async (req, res) => {
  try {
    const { fileId } = req.params;
    const userId = req.user.id;

    // record view
    await WorkspaceFileViewsRepository.recordView({
      file_id: fileId,
      user_id: userId,
    });

    // increment view_count safely
    const file = await WorkspaceFilesRepository.findById(fileId);
    const current = (file && file.view_count) || 0;
    await WorkspaceFilesRepository.update(fileId, { view_count: current + 1 });

    res.json({ success: true });
  } catch (error) {
    console.error("Error recording file view:", error);
    res.status(500).json({ error: "Failed to record view" });
  }
};

export default {
  listFiles,
  uploadFile,
  replaceFile,
  deleteFile,
  previewFile,
  recordView,
};
