import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const RoomAiSetting = sequelize.define(
  "RoomAiSetting",
  {
    setting_id: {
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
    enabled_features: {
      type: DataTypes.JSONB,
      defaultValue: ["transcription", "translation", "copilot"],
      allowNull: false,
    },
    default_source_lang: {
      type: DataTypes.STRING(10),
      defaultValue: "ar",
      allowNull: false,
    },
    default_target_lang: {
      type: DataTypes.STRING(10),
      defaultValue: "en",
      allowNull: false,
    },
    auto_transcribe: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    auto_translate: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    copilot_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    sign_language_enabled: {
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
    translation_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    summary_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    transcription_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
  },
  {
    tableName: "room_ai_settings",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
  }
);

RoomAiSetting.associate = function (models) {
  RoomAiSetting.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });
};

export default RoomAiSetting;
