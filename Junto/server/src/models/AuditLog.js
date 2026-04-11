import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const AuditLog = sequelize.define(
  "AuditLog",
  {
    log_id: {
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
    action_type: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    resource_type: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    resource_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    action_details: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    ip_address: {
      type: DataTypes.INET,
      allowNull: true,
    },
    user_agent: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "audit_logs",
    timestamps: false,
    underscored: true,
  }
);

AuditLog.associate = function (models) {
  AuditLog.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default AuditLog;
