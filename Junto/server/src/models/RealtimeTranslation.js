import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const RealtimeTranslation = sequelize.define(
  "RealtimeTranslation",
  {
    translation_id: {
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
    original_text: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    translated_text: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    source_lang: {
      type: DataTypes.STRING(10),
      defaultValue: "ar",
      allowNull: false,
    },
    target_lang: {
      type: DataTypes.STRING(10),
      defaultValue: "en",
      allowNull: false,
    },
    speaker_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    timestamp: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    is_synthesized: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    audio_url: {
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
    tableName: "realtime_translations",
    timestamps: false,
    underscored: true,
  }
);

RealtimeTranslation.associate = function (models) {
  RealtimeTranslation.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  RealtimeTranslation.belongsTo(models.AuthUser, {
    foreignKey: "speaker_id",
    as: "speaker",
  });
};

export default RealtimeTranslation;
