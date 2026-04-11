import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const RoomGracePeriod = sequelize.define(
  "RoomGracePeriod",
  {
    id: {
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
      type: DataTypes.TEXT,
      allowNull: false,
    },
    grace_period_end: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "room_grace_periods",
    timestamps: false,
    underscored: true,
  }
);

RoomGracePeriod.associate = function (models) {
  RoomGracePeriod.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });
};

export default RoomGracePeriod;
