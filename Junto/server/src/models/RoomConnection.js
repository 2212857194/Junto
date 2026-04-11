import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const RoomConnection = sequelize.define(
  "RoomConnection",
  {
    connection_id: {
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
    peer_id: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    socket_id: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    connected_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    disconnected_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    connection_status: {
      type: DataTypes.ENUM(
        "connected",
        "disconnected",
        "failed",
        "reconnecting"
      ),
      defaultValue: "connected",
      allowNull: false,
    },
    updated_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "room_connections",
    timestamps: true,
    createdAt: "connected_at",
    updatedAt: "updated_at",
    underscored: true,
  }
);

RoomConnection.associate = function (models) {
  RoomConnection.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  RoomConnection.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default RoomConnection;
