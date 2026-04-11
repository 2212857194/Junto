import { db } from "../index.js";
import { room_connections } from "../schema/room_connections.js";
import { eq, inArray } from "drizzle-orm";

const RoomConnectionsRepository = {
  async findBySocket(roomId, socketId) {
    const res = await db
      .select()
      .from(room_connections)
      .where(eq(room_connections.room_id, roomId))
      .where(eq(room_connections.socket_id, socketId))
      .limit(1);
    return res[0] || null;
  },

  async findByPeerId(roomId, peerId) {
    const res = await db
      .select()
      .from(room_connections)
      .where(eq(room_connections.room_id, roomId))
      .where(eq(room_connections.peer_id, peerId))
      .limit(1);
    return res[0] || null;
  },

  async findBySocketId(socketId) {
    const res = await db
      .select()
      .from(room_connections)
      .where(eq(room_connections.socket_id, socketId))
      .limit(1);
    return res[0] || null;
  },

  async updateByUserId(roomId, userId, data) {
    const res = await db
      .update(room_connections)
      .set(data)
      .where(eq(room_connections.room_id, roomId))
      .where(eq(room_connections.user_id, userId))
      .returning();
    return res;
  },

  async upsert(entry) {
    // try update by user_id first (prefer authenticated mapping)
    if (entry.user_id) {
      const updated = await this.updateByUserId(
        entry.room_id,
        entry.user_id,
        entry,
      );
      if (updated && updated.length) return updated[0];
    }

    // fallback: try update by socket_id
    // NOTE: don't overwrite existing user_id with null/undefined when updating by socket
    const setData = { ...entry };
    if (setData.user_id === null || setData.user_id === undefined) {
      delete setData.user_id;
    }
    const updatedSocket = await db
      .update(room_connections)
      .set(setData)
      .where(eq(room_connections.socket_id, entry.socket_id))
      .returning();

    if (updatedSocket && updatedSocket.length) return updatedSocket[0];

    // otherwise insert
    if (!entry.peer_id) {
      console.error(
        "RoomConnectionsRepository.upsert: attempted insert without peer_id",
        entry,
      );
      throw new Error(
        "RoomConnectionsRepository.upsert: peer_id is required for new connections",
      );
    }
    const ins = await db.insert(room_connections).values(entry).returning();
    return ins[0] || null;
  },

  async markDisconnectedBySocket(socketId) {
    const res = await db
      .update(room_connections)
      .set({
        connection_status: "disconnected",
        disconnected_at: new Date(),
      })
      .where(eq(room_connections.socket_id, socketId))
      .returning();
    return res;
  },

  // Find any CONNECTED rows for a given user in a room
  async findActiveByUser(roomId, userId) {
    const res = await db
      .select()
      .from(room_connections)
      .where(eq(room_connections.room_id, roomId))
      .where(eq(room_connections.user_id, userId))
      .where(eq(room_connections.connection_status, "connected"));
    return res || [];
  },

  async findActiveByPeer(roomId, peerId) {
    const res = await db
      .select()
      .from(room_connections)
      .where(eq(room_connections.room_id, roomId))
      .where(eq(room_connections.peer_id, peerId))
      .where(eq(room_connections.connection_status, "connected"));
    return res || [];
  },

  async markDuplicates(roomId, userId, exceptSocketId) {
    // mark other active connections for a user as duplicate
    const rows = await db
      .select()
      .from(room_connections)
      .where(eq(room_connections.room_id, roomId))
      .where(eq(room_connections.user_id, userId))
      .where(eq(room_connections.connection_status, "connected"));

    const toMark = rows
      .filter((r) => r.socket_id !== exceptSocketId)
      .map((r) => r.connection_id);
    if (toMark.length) {
      await db
        .update(room_connections)
        .set({
          connection_status: "disconnected",
          disconnected_at: new Date(),
          updated_at: new Date(),
        })
        .where(inArray(room_connections.connection_id, toMark));
    }
    return true;
  },

  async updateBySocketId(roomId, socketId, data) {
    // allow updating by socketId alone if roomId is not provided
    const q = db.update(room_connections).set(data);
    if (roomId) q.where(eq(room_connections.room_id, roomId));
    if (socketId) q.where(eq(room_connections.socket_id, socketId));
    const res = await q.returning();
    return res[0] || null;
  },
};

export default RoomConnectionsRepository;
