import { db } from "../index.js";
import { room_participants } from "../schema/room_participants.js";
import { eq, sql } from "drizzle-orm";

const RoomParticipantsRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(room_participants)
      .where(eq(room_participants.participant_id, id))
      .limit(1);
    return res[0] || null;
  },

  async findByPeerId(roomId, peerId) {
    const res = await db
      .select()
      .from(room_participants)
      .where(eq(room_participants.room_id, roomId))
      .where(sql`(last_media_state->> 'peerId') = ${peerId}`)
      .limit(1);
    return res[0] || null;
  },

  async findByRoomId(roomId, { page = 1, limit = 100, where = {} } = {}) {
    const offset = (page - 1) * limit;
    let q = db
      .select()
      .from(room_participants)
      .where(eq(room_participants.room_id, roomId))
      .limit(limit)
      .offset(offset);
    if (where && Object.keys(where).length) {
      for (const [k, v] of Object.entries(where)) {
        q = q.where(eq(room_participants[k], v));
      }
    }
    const res = await q;
    return res;
  },

  async updateByRoom(roomId, data) {
    const res = await db
      .update(room_participants)
      .set(data)
      .where(eq(room_participants.room_id, roomId))
      .returning();
    return res;
  },

  async findByUserId(userId, { page = 1, limit = 100, where = {} } = {}) {
    const offset = (page - 1) * limit;
    let q = db
      .select()
      .from(room_participants)
      .where(eq(room_participants.user_id, userId))
      .limit(limit)
      .offset(offset);
    if (where && Object.keys(where).length) {
      for (const [k, v] of Object.entries(where)) {
        q = q.where(eq(room_participants[k], v));
      }
    }
    const res = await q;
    return res;
  },

  async findByRoomAndUser(roomId, userId) {
    const res = await db
      .select()
      .from(room_participants)
      .where(eq(room_participants.room_id, roomId))
      .where(eq(room_participants.user_id, userId))
      .limit(1);
    return res[0] || null;
  },

  async upsertByRoomAndUser(participant) {
    const existing = await this.findByRoomAndUser(
      participant.room_id,
      participant.user_id,
    );
    if (existing) {
      const updated = await this.update(existing.participant_id, {
        ...existing,
        ...participant,
        updated_at: new Date(),
      });
      return updated;
    }
    const created = await this.add({
      ...participant,
      created_at: new Date(),
    });
    return created;
  },

  async add(participant) {
    if (!participant.user_id && !participant.guest_session_id) {
      throw new Error(
        "RoomParticipantsRepository.add: participant must have either user_id or guest_session_id",
      );
    }

    // If guest_session_id looks like a UUID and corresponds to an existing auth user,
    // promote the participant to a registered user to avoid writing duplicate guest rows
    // when clients mistakenly supply a session-like id that is actually a user id.
    try {
      if (!participant.user_id && participant.guest_session_id) {
        const isUuid =
          typeof participant.guest_session_id === "string" &&
          /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/.test(
            participant.guest_session_id,
          );
        if (isUuid) {
          const AuthUsersRepository = (await import("./AuthUsersRepository.js"))
            .default;
          const maybeUser = await AuthUsersRepository.findById(
            participant.guest_session_id,
          );
          if (maybeUser && maybeUser.id) {
            // promote
            participant.user_id = maybeUser.id;
            participant.guest_session_id = null;
            participant.user_type = participant.user_type || "registered";
            participant.display_name =
              participant.display_name ||
              maybeUser.name ||
              maybeUser.email ||
              "User";
          }
        }
      }
    } catch (e) {
      // ignore promotion errors and continue with original data
    }

    // Guard: if user_id is provided, ensure the user exists and has essential identity fields
    if (participant.user_id) {
      try {
        const AuthUsersRepository = (await import("./AuthUsersRepository.js"))
          .default;
        const u = await AuthUsersRepository.findById(participant.user_id);
        if (!u) {
          console.error(
            "RoomParticipantsRepository.add: referenced user_id does not exist:",
            participant.user_id,
          );
          throw new Error(
            "RoomParticipantsRepository.add: referenced user_id does not exist",
          );
        }
        // For registered users, ALWAYS prefer server-side profile values over any
        // client-provided display_name (client may send polluted values like
        // document.title or 'Guest_xxx'). Fetch profile if available and use
        // canonical name. Only fall back to client-provided name as last resort.
        try {
          const UserProfileRepository = (
            await import("./UserProfileRepository.js")
          ).default;
          const profile = await UserProfileRepository.findByUserId(u.id);
          participant.display_name =
            (profile && (profile.full_name || profile.display_name)) ||
            u.name ||
            u.full_name ||
            u.email ||
            participant.display_name ||
            "User";
        } catch (e) {
          // If profile lookup fails, still prefer auth user fields over client data
          participant.display_name =
            u.name ||
            u.full_name ||
            u.email ||
            participant.display_name ||
            "User";
        }

        // Force user_type to registered for known users
        participant.user_type = "registered";
      } catch (e) {
        // rethrow to make repository fail fast; higher-level handlers should re-fetch and retry
        throw e;
      }
    }

    try {
      console.log(
        "[RoomParticipantsRepository.add] inserting participant:",
        participant,
      );
    } catch (e) {}
    const res = await db
      .insert(room_participants)
      .values(participant)
      .returning();
    return res[0] || null;
  },

  async findOrphans() {
    const { sql } = await import("drizzle-orm");
    const res = await db
      .select()
      .from(room_participants)
      .where(sql`${room_participants.user_id} IS NULL`)
      .where(sql`${room_participants.guest_session_id} IS NULL`);
    return res || [];
  },

  async updateByParticipantId(participantId, data) {
    const res = await db
      .update(room_participants)
      .set(data)
      .where(eq(room_participants.participant_id, participantId))
      .returning();
    return res[0] || null;
  },

  async updateByRoomAndGuestSession(roomId, guestSessionId, data) {
    const res = await db
      .update(room_participants)
      .set(data)
      .where(eq(room_participants.room_id, roomId))
      // guest_session_id can be stored as uuid in DB; compare as text to accept non-UUID transient ids
      .where(
        sql`${room_participants.guest_session_id}::text = ${guestSessionId}`,
      )
      .returning();
    return res[0] || null;
  },

  async findByRoomAndGuestSession(roomId, guestSessionId) {
    const res = await db
      .select()
      .from(room_participants)
      .where(eq(room_participants.room_id, roomId))
      // compare guest_session_id as text to avoid UUID parsing errors if value isn't a UUID
      .where(
        sql`${room_participants.guest_session_id}::text = ${guestSessionId}`,
      )
      .where(eq(room_participants.is_active, true))
      .limit(1);
    return res[0] || null;
  },

  async update(id, data) {
    const res = await db
      .update(room_participants)
      .set(data)
      .where(eq(room_participants.participant_id, id))
      .returning();
    return res[0] || null;
  },

  async updateByRoomAndUser(roomId, userId, data) {
    const res = await db
      .update(room_participants)
      .set(data)
      .where(eq(room_participants.room_id, roomId))
      .where(eq(room_participants.user_id, userId))
      .returning();
    return res[0] || null;
  },

  async updateByRoomExceptUser(roomId, exceptUserId, data) {
    const res = await db
      .update(room_participants)
      .set(data)
      .where(eq(room_participants.room_id, roomId))
      .where(room_participants.user_id.notEq(exceptUserId))
      .returning();
    return res;
  },

  async countActiveByRoom(roomId) {
    const { count } = await import("drizzle-orm");
    const res = await db
      .select({ count: count() })
      .from(room_participants)
      .where(eq(room_participants.room_id, roomId))
      .where(eq(room_participants.is_active, true));
    return Number(res[0]?.count || 0);
  },

  // Count active participants for multiple rooms in one grouped query
  async countActiveByRooms(roomIds = []) {
    if (!roomIds || roomIds.length === 0) return {};
    const { count, inArray } = await import("drizzle-orm");
    const res = await db
      .select({ room_id: room_participants.room_id, total: count() })
      .from(room_participants)
      .where(inArray(room_participants.room_id, roomIds))
      .where(eq(room_participants.is_active, true))
      .groupBy(room_participants.room_id);

    // convert to map {roomId: total}
    const map = {};
    for (const r of res) {
      map[String(r.room_id)] = Number(r.total || 0);
    }
    return map;
  },

  async remove(id) {
    const res = await db
      .delete(room_participants)
      .where(eq(room_participants.participant_id, id))
      .returning();
    return res[0] || null;
  },
};

export default RoomParticipantsRepository;
