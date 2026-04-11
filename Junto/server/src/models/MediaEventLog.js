import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const MediaEventLog = sequelize.define(
  "MediaEventLog",
  {
    event_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "user_profile",
        key: "user_id",
      },
    },
    room_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "rooms",
        key: "room_id",
      },
    },
    event_type: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    old_state: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    new_state: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    triggered_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "user_profile",
        key: "user_id",
      },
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
    tableName: "media_events_log",
    timestamps: false,
    underscored: true,
  }
);

MediaEventLog.associate = function (models) {
  MediaEventLog.belongsTo(models.UserProfile, {
    foreignKey: "user_id",
    as: "user",
  });

  MediaEventLog.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  MediaEventLog.belongsTo(models.UserProfile, {
    foreignKey: "triggered_by",
    as: "triggerer",
  });
};

export default MediaEventLog;
