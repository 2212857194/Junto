import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const CalendarSetting = sequelize.define(
  "CalendarSetting",
  {
    user_id: {
      type: DataTypes.UUID,
      primaryKey: true,
      allowNull: false,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    default_view: {
      type: DataTypes.STRING(20),
      defaultValue: "month",
      allowNull: false,
    },
    first_day_of_week: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    working_hours_start: {
      type: DataTypes.TIME,
      defaultValue: "09:00:00",
      allowNull: false,
    },
    working_hours_end: {
      type: DataTypes.TIME,
      defaultValue: "17:00:00",
      allowNull: false,
    },
    timezone: {
      type: DataTypes.STRING(50),
      defaultValue: "Africa/Tripoli",
      allowNull: false,
    },
    enable_notifications: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    notification_before: {
      type: DataTypes.INTEGER,
      defaultValue: 15,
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
    tableName: "calendar_settings",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
  }
);

CalendarSetting.associate = function (models) {
  CalendarSetting.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default CalendarSetting;
