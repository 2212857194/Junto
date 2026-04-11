import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const MediaPolicy = sequelize.define(
  "MediaPolicy",
  {
    policy_id: {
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
    host_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "user_profile",
        key: "user_id",
      },
    },
    mic_enabled_for_all: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    camera_enabled_for_all: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    allow_participant_override: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    host_override_allowed: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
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
    tableName: "media_policies",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
  }
);

MediaPolicy.associate = function (models) {
  MediaPolicy.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  MediaPolicy.belongsTo(models.UserProfile, {
    foreignKey: "host_id",
    as: "host",
  });
};

export default MediaPolicy;
