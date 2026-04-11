// server/src/routes/room.js
import express from "express";
import RoomsRepository from "../infra/drizzle/repositories/RoomsRepository.js";
import { PersonalRoomsRepository } from "../infra/drizzle/repositories/index.js";

const isUuid = (s) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

const router = express.Router();

// GET /room/:id - render the meeting room page
router.get("/room/:id", async (req, res) => {
  try {
    const roomParam = req.params.id;
    if (!roomParam) return res.status(400).send("Room id required");

    let room = null;

    // If looks like a UUID try findById
    if (isUuid(roomParam)) {
      room = await RoomsRepository.findById(roomParam);
    }

    // Fallback: try slug column in rooms table
    if (!room) {
      room = await RoomsRepository.findBySlug(roomParam);
    }

    // Fallback: try personal rooms table (room_slug) -> find the associated room
    if (!room) {
      const personalRooms = await PersonalRoomsRepository.findMany({
        where: { room_slug: roomParam },
        limit: 1,
      });
      if (personalRooms && personalRooms[0]) {
        const personalRoom = personalRooms[0];
        const roomsArr = await RoomsRepository.findMany({
          where: { created_by: personalRoom.user_id, is_personal_room: true },
          limit: 1,
        });
        room = roomsArr && roomsArr[0];
      }
    }

    if (!room) return res.status(404).send("Room not found");

    // Render client view from client/views/pages/meeting/room.ejs
    return res.render("pages/meeting/room", { room, user: req.user || null });
  } catch (err) {
    console.error("Error rendering /room/:id", err);
    return res.status(500).send("Internal server error");
  }
});

export default router;
