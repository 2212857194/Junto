import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const CalendarIntegration = sequelize.define(
  "CalendarIntegration",
  {
    integration_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    provider: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    access_token: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    refresh_token: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    token_expires_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    sync_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    sync_direction: {
      type: DataTypes.ENUM("both", "to_calendar", "from_calendar"),
      defaultValue: "both",
      allowNull: false,
    },
    last_sync_at: {
      type: DataTypes.DATE,
      allowNull: true,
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
    tableName: "calendar_integrations",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
  }
);

CalendarIntegration.associate = function (models) {
  CalendarIntegration.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });

  CalendarIntegration.hasMany(models.CalendarSyncLog, {
    foreignKey: "integration_id",
    as: "sync_logs",
  });
};

export default CalendarIntegration;
