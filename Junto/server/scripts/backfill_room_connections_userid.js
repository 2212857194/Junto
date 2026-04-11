import { db } from "../src/infra/drizzle/index.js";
import { room_connections } from "../src/infra/drizzle/schema/room_connections.js";
import { room_participants } from "../src/infra/drizzle/schema/room_participants.js";
import { eq } from "drizzle-orm";

// Safe backfill script: maps room_connections.socket_id -> room_participants.guest_session_id
// Usage:
//  node scripts/backfill_room_connections_userid.js            # dry-run (preview only)
//  node scripts/backfill_room_connections_userid.js --apply    # perform updates

const args = process.argv.slice(2);
const APPLY = args.includes("--apply");

async function run() {
  console.log(
    "[backfill] Starting room_connections.user_id backfill (socket->guest mapping)",
  );
  console.log("[backfill] APPLY mode:", APPLY);

  // find all connections with null user_id
  const conns = await db
    .select()
    .from(room_connections)
    .where(eq(room_connections.user_id, null));
  console.log(
    `[backfill] Found ${conns.length} room_connections rows with NULL user_id`,
  );

  const candidates = [];

  for (const c of conns) {
    try {
      const match = await db
        .select()
        .from(room_participants)
        .where(eq(room_participants.room_id, c.room_id))
        .where(eq(room_participants.guest_session_id, c.socket_id))
        .where(room_participants.user_id.notEq(null))
        .limit(1);
      const p = match && match.length ? match[0] : null;
      if (p) {
        candidates.push({ connection: c, participant: p });
      }
    } catch (e) {
      console.warn(
        "[backfill] query error for connection",
        c.connection_id,
        e?.message || e,
      );
    }
  }

  console.log(
    `[backfill] Candidate matches by socket<->guest_session: ${candidates.length}`,
  );
  if (candidates.length) {
    console.log("[backfill] Sample candidates (up to 10):");
    candidates.slice(0, 10).forEach((row, i) => {
      console.log(i + 1, {
        connection_id: row.connection.connection_id,
        room_id: row.connection.room_id,
        socket_id: row.connection.socket_id,
        connected_at: row.connection.connected_at,
        matched_user_id: row.participant.user_id,
        participant_join_time: row.participant.join_time,
      });
    });

    if (APPLY) {
      let updated = 0;
      for (const row of candidates) {
        try {
          const res = await db
            .update(room_connections)
            .set({ user_id: row.participant.user_id, updated_at: new Date() })
            .where(
              eq(room_connections.connection_id, row.connection.connection_id),
            )
            .returning();
          if (res && res.length) updated++;
        } catch (e) {
          console.warn(
            "[backfill] failed to update connection",
            row.connection.connection_id,
            e?.message || e,
          );
        }
      }
      console.log(`[backfill] Applied updates: ${updated}`);
    } else {
      console.log(
        "[backfill] Dry-run: no updates applied. Re-run with --apply to persist changes.",
      );
    }
  }

  console.log("[backfill] Done.");
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[backfill] Fatal error", err);
    process.exit(1);
  });
