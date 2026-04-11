import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const ChatbotKnowledge = sequelize.define(
  "ChatbotKnowledge",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    category: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    question: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    answer: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    language: {
      type: DataTypes.TEXT,
      defaultValue: "ar",
      allowNull: false,
    },
    keywords: {
      type: DataTypes.ARRAY(DataTypes.TEXT),
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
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
  },
  {
    tableName: "chatbot_knowledge",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
  }
);

ChatbotKnowledge.associate = function (models) {
  // No associations needed for this model
};

export default ChatbotKnowledge;
