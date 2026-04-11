import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const LMSIntegration = sequelize.define(
  "LMSIntegration",
  {
    lms_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    workspace_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "workspaces",
        key: "workspace_id",
      },
    },
    lms_type: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    api_key: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    oauth_token: {
      type: DataTypes.TEXT,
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
    auto_sync_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    sync_frequency: {
      type: DataTypes.ENUM("hourly", "daily", "weekly", "manual"),
      defaultValue: "daily",
      allowNull: false,
    },
    auto_upload_recordings: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    last_sync_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: "lms_integration",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
  }
);

LMSIntegration.associate = function (models) {
  LMSIntegration.belongsTo(models.Workspace, {
    foreignKey: "workspace_id",
    as: "workspace",
  });

  LMSIntegration.hasMany(models.LMSCourse, {
    foreignKey: "lms_id",
    as: "courses",
  });
};

export default LMSIntegration;
