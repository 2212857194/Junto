import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const BreakoutRoom = sequelize.define(
  "BreakoutRoom",
  {
    breakout_room_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    parent_room_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "rooms",
        key: "room_id",
      },
    },
    room_name: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    room_number: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    duration_minutes: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    auto_return_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    allow_switching: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    ended_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
  },
  {
    tableName: "breakout_rooms",
    timestamps: false,
    underscored: true,
  }
);

BreakoutRoom.associate = function (models) {
  BreakoutRoom.belongsTo(models.Room, {
    foreignKey: "parent_room_id",
    as: "parent_room",
  });

  BreakoutRoom.belongsTo(models.AuthUser, {
    foreignKey: "created_by",
    as: "creator",
  });

  BreakoutRoom.hasMany(models.BreakoutRoomParticipant, {
    foreignKey: "breakout_room_id",
    as: "participants",
  });
};

export default BreakoutRoom;
