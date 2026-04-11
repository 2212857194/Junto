import { db } from "../../index.js";
import { feature_feedback } from "../schema/feature_feedback.js";
import { eq } from "drizzle-orm";

export class FeatureFeedbackRepository {
  async findById(feedbackId) {
    return db
      .select()
      .from(feature_feedback)
      .where(eq(feature_feedback.feedback_id, feedbackId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(featureFeedback).where(filter);
  }

  async create(data) {
    return db.insert(featureFeedback).values(data).returning();
  }

  async update(feedbackId, data) {
    return db
      .update(featureFeedback)
      .set(data)
      .where(eq(featureFeedback.feedback_id, feedbackId))
      .returning();
  }

  async delete(feedbackId) {
    return db
      .delete(featureFeedback)
      .where(eq(featureFeedback.feedback_id, feedbackId))
      .returning();
  }
}
