import express from "express";
import tebiService from "../../services/tebiStorageService.js";
import { RoomWhiteboardsRepository } from "../../infra/drizzle/repositories/RoomWhiteboardsRepository.js";
import { buffer } from "stream/consumers";

const router = express.Router();
const repo = new RoomWhiteboardsRepository();

// Save whiteboard PNG sent as base64 payload: { imageData: 'data:image/png;base64,...' }
router.post("/:roomId/save", async (req, res) => {
  try {
    const { roomId } = req.params;
    const { imageData } = req.body;
    if (!imageData)
      return res.status(400).json({ error: "imageData required" });

    // strip data URI
    const match = /^data:(image\/png|image\/jpeg);base64,(.+)$/.exec(imageData);
    if (!match) return res.status(400).json({ error: "invalid imageData" });
    const mime = match[1];
    const b64 = match[2];
    const bufferData = Buffer.from(b64, "base64");

    // upload to tebi
    const fileUrl = await tebiService.uploadFileFromData({
      buffer: bufferData,
      name: `whiteboard_${roomId}_${Date.now()}.png`,
      type: mime,
      folder: `whiteboards/${roomId}`,
    });

    // create DB record linking to room_whiteboards table
    try {
      const created = await repo.create({
        room_id: roomId,
        whiteboard_data: { url: fileUrl, saved_at: new Date() },
        created_by: req.user ? req.user.id : null,
      });
      return res.json({ ok: true, url: fileUrl, db: created });
    } catch (e) {
      // still return URL if DB save failed
      return res.json({ ok: true, url: fileUrl, dbError: e?.message || e });
    }
  } catch (e) {
    console.error("whiteboard save failed", e?.message || e);
    res.status(500).json({ error: "save failed" });
  }
});

export default router;
