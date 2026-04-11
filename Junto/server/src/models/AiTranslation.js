import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const AiTranslation = sequelize.define(
  "AiTranslation",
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
    user_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    source_lang: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    target_lang: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    original_text: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    translated_text: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    is_realtime: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    translation_quality: {
      type: DataTypes.DECIMAL(3, 2),
      allowNull: true,
    },
    is_auto_generated: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
  },
  {
    tableName: "ai_translations",
    timestamps: false,
    underscored: true,
  }
);

AiTranslation.associate = function (models) {
  AiTranslation.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  AiTranslation.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default AiTranslation;
