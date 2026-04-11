import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const RecurringEventPattern = sequelize.define(
  "RecurringEventPattern",
  {
    pattern_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    event_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "user_calendar_events",
        key: "event_id",
      },
    },
    frequency: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    interval: {
      type: DataTypes.INTEGER,
      defaultValue: 1,
      allowNull: false,
    },
    by_week_day: {
      type: DataTypes.ARRAY(DataTypes.STRING(10)),
      defaultValue: [],
      allowNull: false,
    },
    until_date: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    count: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    exclusion_dates: {
      type: DataTypes.ARRAY(DataTypes.DATE),
      defaultValue: [],
      allowNull: false,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "recurring_event_patterns",
    timestamps: false,
    underscored: true,
  }
);

RecurringEventPattern.associate = function (models) {
  RecurringEventPattern.belongsTo(models.UserCalendarEvent, {
    foreignKey: "event_id",
    as: "event",
  });

  RecurringEventPattern.hasMany(models.RecurringEventException, {
    foreignKey: "pattern_id",
    as: "exceptions",
  });
};

export default RecurringEventPattern;
