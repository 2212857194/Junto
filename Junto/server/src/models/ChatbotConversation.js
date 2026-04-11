import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const ChatbotConversation = sequelize.define(
  "ChatbotConversation",
  {
    id: {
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
    user_message: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    bot_response: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    source: {
      type: DataTypes.ENUM("knowledge_base", "ai_model"),
      allowNull: true,
    },
    topic: {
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
  },
  {
    tableName: "chatbot_conversations",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
  }
);

ChatbotConversation.associate = function (models) {
  ChatbotConversation.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default ChatbotConversation;
