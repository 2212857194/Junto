import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const MediaSession = sequelize.define(
  "MediaSession",
  {
    session_id: {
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
    device_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "user_devices",
        key: "device_id",
      },
    },
    stream_id: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    peer_connection_id: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    audio_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    video_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    audio_constraints: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    video_constraints: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    audio_processing_settings: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    connection_state: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    updated_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "media_sessions",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
  }
);

MediaSession.associate = function (models) {
  MediaSession.belongsTo(models.UserProfile, {
    foreignKey: "user_id",
    as: "user",
  });

  MediaSession.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  MediaSession.belongsTo(models.UserDevice, {
    foreignKey: "device_id",
    as: "device",
  });
};

export default MediaSession;
