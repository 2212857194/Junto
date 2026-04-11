import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const MeetingCopilotLog = sequelize.define(
  "MeetingCopilotLog",
  {
    log_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    room_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "rooms",
        key: "room_id",
      },
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    query_type: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    user_query: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    ai_response: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    context: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    is_private: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    action_items: {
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
    tableName: "meeting_copilot_logs",
    timestamps: false,
    underscored: true,
  }
);

MeetingCopilotLog.associate = function (models) {
  MeetingCopilotLog.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  MeetingCopilotLog.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default MeetingCopilotLog;
