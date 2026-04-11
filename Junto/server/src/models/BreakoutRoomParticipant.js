import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const BreakoutRoomParticipant = sequelize.define(
  "BreakoutRoomParticipant",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    breakout_room_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "breakout_rooms",
        key: "breakout_room_id",
      },
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    joined_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    left_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: "breakout_room_participants",
    timestamps: false,
    underscored: true,
  }
);

BreakoutRoomParticipant.associate = function (models) {
  BreakoutRoomParticipant.belongsTo(models.BreakoutRoom, {
    foreignKey: "breakout_room_id",
    as: "breakout_room",
  });

  BreakoutRoomParticipant.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default BreakoutRoomParticipant;
