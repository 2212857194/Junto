import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const RoomAccessLog = sequelize.define(
  "RoomAccessLog",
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
    guest_name: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    access_decision: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    denial_reason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    invitation_token: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    ip_address: {
      type: DataTypes.INET,
      allowNull: true,
    },
    user_agent: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "room_access_logs",
    timestamps: false,
    underscored: true,
  }
);

RoomAccessLog.associate = function (models) {
  RoomAccessLog.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  RoomAccessLog.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default RoomAccessLog;
