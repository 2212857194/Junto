import { db } from "../index.js";
import { shared_documents } from "../schema/shared_documents.js";
import { eq } from "drizzle-orm";

const SharedDocumentsRepository = {
  async create(data) {
    const res = await db.insert(shared_documents).values(data).returning();
    return res[0] || null;
  },

  async findById(id) {
    const res = await db
      .select()
      .from(shared_documents)
      .where(eq(shared_documents.document_id, id))
      .limit(1);
    return res[0] || null;
  },

  async listByRoom(
    roomId,
    { limit = 50, page = 1, active = true, direction = "desc" } = {}
  ) {
    const offset = (page - 1) * limit;

    let q = db
      .select()
      .from(shared_documents)
      .where(eq(shared_documents.room_id, roomId));

    if (active !== undefined) {
      q = q.where(eq(shared_documents.is_active, !!active));
    }

    const res = await q
      .orderBy(
        shared_documents.created_at,
        direction === "asc" ? "asc" : "desc"
      )
      .limit(limit)
      .offset(offset);

    return res;
  },

  async update(id, data) {
    const res = await db
      .update(shared_documents)
      .set(data)
      .where(eq(shared_documents.document_id, id))
      .returning();
    return res[0] || null;
  },
};

export default SharedDocumentsRepository;
