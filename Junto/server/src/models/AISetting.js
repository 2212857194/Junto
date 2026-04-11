import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const AISetting = sequelize.define(
  "AISetting",
  {
    ai_setting_id: {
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
    languages_enabled: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    summary_detail_level: {
      type: DataTypes.STRING,
      defaultValue: "short",
      allowNull: false,
    },
    translation_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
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
    auto_transcription_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    auto_summary_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    auto_agenda_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    detail_level: {
      type: DataTypes.ENUM("brief", "medium", "detailed"),
      defaultValue: "medium",
      allowNull: false,
    },
    default_translation_language: {
      type: DataTypes.STRING,
      defaultValue: "ar",
      allowNull: false,
    },
    realtime_translation_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    caption_language: {
      type: DataTypes.STRING,
      allowNull: true,
    },
  },
  {
    tableName: "ai_settings",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
  }
);

AISetting.associate = function (models) {
  AISetting.belongsTo(models.Workspace, {
    foreignKey: "workspace_id",
    as: "workspace",
  });
};

export default AISetting;
