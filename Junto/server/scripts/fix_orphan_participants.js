import dotenv from "dotenv";
dotenv.config();
import { db } from "../src/infra/index.js";
import { room_participants } from "../src/infra/drizzle/schema/room_participants.js";
import { eq } from "drizzle-orm";
import crypto from "crypto";

(async () => {
  try {
    console.log(
      "Scanning for orphan room_participants (no user_id, no guest_session_id)"
    );
    const { sql } = await import("drizzle-orm");
    const orphans = await db
      .select()
      .from(room_participants)
      .where(sql`${room_participants.user_id} IS NULL`)
      .where(sql`${room_participants.guest_session_id} IS NULL`);

    if (!orphans || orphans.length === 0) {
      console.log("No orphan participants found.");
      process.exit(0);
    }

    for (const p of orphans) {
      const newGuest = crypto.randomUUID();
      await db
        .update(room_participants)
        .set({
          guest_session_id: newGuest,
          is_active: false,
          updated_at: new Date(),
        })
        .where(eq(room_participants.participant_id, p.participant_id));
      console.log(
        `Patched orphan ${p.participant_id} -> guest_session_id ${newGuest}`
      );
    }

    console.log(`Patched ${orphans.length} orphan participant(s).`);
    process.exit(0);
  } catch (err) {
    console.error("Failed to clean orphan participants:", err);
    process.exit(1);
  }
})();
