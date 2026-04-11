import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const Attendance = sequelize.define(
  "Attendance",
  {
    attendance_id: {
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
    join_time: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    leave_time: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    total_duration: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    join_duration: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    attention_score: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: true,
    },
    camera_on_duration: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    participation_level: {
      type: DataTypes.ENUM("none", "low", "medium", "high"),
      allowNull: true,
    },
    questions_asked: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    messages_sent: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    user_name: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    user_email: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    user_type: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: "attendance",
    timestamps: false,
    underscored: true,
  }
);

Attendance.associate = function (models) {
  Attendance.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  Attendance.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default Attendance;
