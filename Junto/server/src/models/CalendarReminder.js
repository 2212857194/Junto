import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const CalendarReminder = sequelize.define(
  "CalendarReminder",
  {
    reminder_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    event_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "user_calendar_events",
        key: "event_id",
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
    reminder_type: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    minutes_before: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    remind_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM("pending", "sent", "failed", "cancelled"),
      defaultValue: "pending",
      allowNull: false,
    },
    sent_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    message_template: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    delivery_metadata: {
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
    tableName: "calendar_reminders",
    timestamps: false,
    underscored: true,
  }
);

CalendarReminder.associate = function (models) {
  CalendarReminder.belongsTo(models.UserCalendarEvent, {
    foreignKey: "event_id",
    as: "event",
  });

  CalendarReminder.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default CalendarReminder;
