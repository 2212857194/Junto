import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const CalendarSyncLog = sequelize.define(
  "CalendarSyncLog",
  {
    log_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    integration_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "calendar_integrations",
        key: "integration_id",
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
    sync_direction: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    events_synced: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    events_failed: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    status: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    error_details: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    started_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    completed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    duration_seconds: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "calendar_sync_log",
    timestamps: false,
    underscored: true,
  }
);

CalendarSyncLog.associate = function (models) {
  CalendarSyncLog.belongsTo(models.CalendarIntegration, {
    foreignKey: "integration_id",
    as: "integration",
  });

  CalendarSyncLog.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default CalendarSyncLog;
