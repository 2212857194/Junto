import express from "express";
import multer from "multer";
import {
  listFiles,
  uploadFile,
  replaceFile,
  deleteFile,
  previewFile,
  recordView,
} from "../../controllers/workspace/workspaceFilesController.js";
import { checkWorkspaceAccess } from "../../middleware/auth/workspaceAuth.js";

const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 300 * 1024 * 1024 } });

const router = express.Router();

// List files with optional filters
router.get("/:id/files", checkWorkspaceAccess, listFiles);

// Upload new file
router.post("/:id/files", checkWorkspaceAccess, upload.single("file"), uploadFile);

// Replace existing file
router.put(
  "/:id/files/:fileId/replace",
  checkWorkspaceAccess,
  upload.single("file"),
  replaceFile
);

// Delete file
router.delete("/:id/files/:fileId", checkWorkspaceAccess, deleteFile);

// Generate preview/download signed url
router.get("/:id/files/:fileId/preview", checkWorkspaceAccess, previewFile);

// Record a view (when user opens file)
router.post("/:id/files/:fileId/view", checkWorkspaceAccess, recordView);

export default router;
