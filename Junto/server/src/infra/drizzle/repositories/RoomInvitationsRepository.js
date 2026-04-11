import { db } from "../index.js";
import { room_invitations } from "../schema/room_invitations.js";
import { eq } from "drizzle-orm";

const RoomInvitationsRepository = {
  async createMany(invitations) {
    if (!invitations || invitations.length === 0) return [];
    const res = await db
      .insert(room_invitations)
      .values(invitations)
      .returning();
    return res;
  },

  async findByToken(roomId, token) {
    const res = await db
      .select()
      .from(room_invitations)
      .where(eq(room_invitations.room_id, roomId))
      .where(eq(room_invitations.invitation_token, token))
      .where(eq(room_invitations.status, "pending"))
      .limit(1);
    return res[0] || null;
  },

  async findById(id) {
    const res = await db
      .select()
      .from(room_invitations)
      .where(eq(room_invitations.invitation_id, id))
      .limit(1);
    return res[0] || null;
  },

  async findPendingByRoom(roomId) {
    const res = await db
      .select()
      .from(room_invitations)
      .where(eq(room_invitations.room_id, roomId))
      .where(eq(room_invitations.status, "pending"));
    return res;
  },

  async findPendingByEmail(roomId, email) {
    if (!email) return null;
    const res = await db
      .select()
      .from(room_invitations)
      .where(eq(room_invitations.room_id, roomId))
      .where(eq(room_invitations.invited_email, String(email).toLowerCase()))
      .where(eq(room_invitations.status, "pending"))
      .limit(1);
    return res[0] || null;
  },

  async markAsUsed(roomId, token) {
    const res = await db
      .update(room_invitations)
      .set({ status: "used", used_at: new Date() })
      .where(eq(room_invitations.room_id, roomId))
      .where(eq(room_invitations.invitation_token, token))
      .returning();
    return res[0] || null;
  },

  async expirePendingByRoom(roomId) {
    const res = await db
      .update(room_invitations)
      .set({ status: "expired", updated_at: new Date() })
      .where(eq(room_invitations.room_id, roomId))
      .where(eq(room_invitations.status, "pending"))
      .returning();
    return res;
  },

  async create(data) {
    const res = await db.insert(room_invitations).values(data).returning();
    return res[0] || null;
  },
};

export default RoomInvitationsRepository;
