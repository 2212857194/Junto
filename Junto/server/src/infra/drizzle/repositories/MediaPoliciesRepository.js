import { db } from "../../index.js";
import { media_policies as mediaPolicies } from "../schema/media_policies.js";
import { eq } from "drizzle-orm";

export class MediaPoliciesRepository {
  async findById(policyId) {
    return db
      .select()
      .from(mediaPolicies)
      .where(eq(mediaPolicies.policy_id, policyId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(mediaPolicies).where(filter);
  }

  async create(data) {
    return db.insert(mediaPolicies).values(data).returning();
  }

  async update(policyId, data) {
    return db
      .update(mediaPolicies)
      .set(data)
      .where(eq(mediaPolicies.policy_id, policyId))
      .returning();
  }

  async delete(policyId) {
    return db
      .delete(mediaPolicies)
      .where(eq(mediaPolicies.policy_id, policyId))
      .returning();
  }

  // Find policy by room id
  async findByRoomId(roomId) {
    const res = await db
      .select()
      .from(mediaPolicies)
      .where(eq(mediaPolicies.room_id, roomId))
      .limit(1);
    return res[0] || null;
  }

  // Update by room id
  async updateByRoomId(roomId, data) {
    const res = await db
      .update(mediaPolicies)
      .set(data)
      .where(eq(mediaPolicies.room_id, roomId))
      .returning();
    return res[0] || null;
  }
}

// Provide a default export instance to match existing import usage
export default new MediaPoliciesRepository();
