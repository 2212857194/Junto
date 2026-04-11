import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const FeatureFeedback = sequelize.define(
  "FeatureFeedback",
  {
    feedback_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    feature_name: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    feedback_type: {
      type: DataTypes.ENUM("suggestion", "bug", "compliment", "question"),
      defaultValue: "suggestion",
      allowNull: false,
    },
    rating: {
      type: DataTypes.INTEGER,
      allowNull: true,
      validate: {
        min: 1,
        max: 5,
      },
    },
    comment_text: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    urgency: {
      type: DataTypes.ENUM("low", "medium", "high", "critical"),
      defaultValue: "low",
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM(
        "new",
        "reviewed",
        "planned",
        "in_progress",
        "completed",
        "rejected"
      ),
      defaultValue: "new",
      allowNull: false,
    },
    admin_response: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    admin_responded_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "feature_feedback",
    timestamps: false,
    underscored: true,
  }
);

FeatureFeedback.associate = function (models) {
  FeatureFeedback.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default FeatureFeedback;
