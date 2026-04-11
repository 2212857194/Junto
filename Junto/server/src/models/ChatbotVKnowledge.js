import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const ChatbotVKnowledge = sequelize.define(
  "ChatbotVKnowledge",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    embedding: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: "chatbot_v_knowledge",
    timestamps: false,
    underscored: true,
  }
);

ChatbotVKnowledge.associate = function (models) {
  // No associations needed for this model
};

export default ChatbotVKnowledge;
