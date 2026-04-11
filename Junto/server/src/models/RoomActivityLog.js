import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const RoomActivityLog = sequelize.define(
  "RoomActivityLog",
  {
    log_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    room_id: {
      type: DataTypes.UUID,
      allowNull: false,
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
    activity_type: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    activity_details: {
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
    tableName: "room_activity_logs",
    timestamps: false,
    underscored: true,
  }
);

RoomActivityLog.associate = function (models) {
  RoomActivityLog.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  RoomActivityLog.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default RoomActivityLog;
