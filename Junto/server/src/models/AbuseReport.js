import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const AbuseReport = sequelize.define(
  "AbuseReport",
  {
    report_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    reporter_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    reported_user_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    room_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "rooms",
        key: "room_id",
      },
    },
    report_type: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    report_details: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM("pending", "investigating", "resolved", "dismissed"),
      defaultValue: "pending",
      allowNull: false,
    },
    priority: {
      type: DataTypes.ENUM("low", "medium", "high", "critical"),
      defaultValue: "medium",
      allowNull: false,
    },
    admin_notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    resolved_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    resolved_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "abuse_reports",
    timestamps: false,
    underscored: true,
  }
);

AbuseReport.associate = function (models) {
  AbuseReport.belongsTo(models.AuthUser, {
    foreignKey: "reporter_id",
    as: "reporter",
  });

  AbuseReport.belongsTo(models.AuthUser, {
    foreignKey: "reported_user_id",
    as: "reported_user",
  });

  AbuseReport.belongsTo(models.AuthUser, {
    foreignKey: "resolved_by",
    as: "resolver",
  });

  AbuseReport.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });
};

export default AbuseReport;
