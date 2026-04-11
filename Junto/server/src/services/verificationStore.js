import { v4 as uuidv4 } from "uuid";
import EmailVerificationTokensRepository from "../infra/drizzle/repositories/EmailVerificationTokensRepository.js";

class VerificationStore {
  async createToken(userId, email, expiryMinutes = 24 * 60) {
    try {
      const token = uuidv4();
      const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);

      const data = await EmailVerificationTokensRepository.create({
        user_id: userId,
        email,
        token,
        // Pass Date object so Drizzle's PgTimestamp mapper can handle it
        expires_at: expiresAt,
      });

      return data;
    } catch (error) {
      throw error;
    }
  }

  async findByToken(token) {
    try {
      const data = await EmailVerificationTokensRepository.findByToken(token);
      if (!data) return { data: null, error: new Error("Not found") };
      return { data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }

  async deleteById(id) {
    try {
      await EmailVerificationTokensRepository.delete(id);
      return true;
    } catch (error) {
      return false;
    }
  }

  async cleanupExpiredTokens() {
    try {
      await EmailVerificationTokensRepository.deleteExpired(
        new Date().toISOString()
      );
      return true;
    } catch (error) {
      return false;
    }
  }
}

export default new VerificationStore();
