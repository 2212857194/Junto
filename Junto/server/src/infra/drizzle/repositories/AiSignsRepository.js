import { pgPool } from "../index.js";

const AiSignsRepository = {
  async findById(id) {
    const res = await pgPool.query(
      "SELECT * FROM ai_signs WHERE sign_id = $1 LIMIT 1",
      [id]
    );
    return res.rows[0] || null;
  },

  async findByRoom(roomId, { limit = 200 } = {}) {
    if (!roomId) {
      const res = await pgPool.query(
        `SELECT * FROM ai_signs ORDER BY created_at DESC LIMIT $1`,
        [limit]
      );
      return res.rows || [];
    }
    const res = await pgPool.query(
      `SELECT * FROM ai_signs WHERE room_id = $1 ORDER BY created_at DESC LIMIT $2`,
      [roomId, limit]
    );
    return res.rows || [];
  },

  async findRecentExamples({ limit = 500 } = {}) {
    const res = await pgPool.query(
      `SELECT * FROM ai_signs ORDER BY created_at DESC LIMIT $1`,
      [limit]
    );
    return res.rows || [];
  },

  async create(data) {
    const cols = [];
    const vals = [];
    const placeholders = [];
    let i = 1;
    for (const [k, v] of Object.entries(data || {})) {
      cols.push(k);
      vals.push(v);
      placeholders.push(`$${i}`);
      i++;
    }
    if (cols.length === 0) return null;
    const q = `INSERT INTO ai_signs (${cols.join(
      ","
    )}) VALUES (${placeholders.join(",")}) RETURNING *`;
    const res = await pgPool.query(q, vals);
    return res.rows[0] || null;
  },

  async deleteById(id) {
    const res = await pgPool.query(
      `DELETE FROM ai_signs WHERE sign_id = $1 RETURNING *`,
      [id]
    );
    return res.rows[0] || null;
  },
};

export default AiSignsRepository;
