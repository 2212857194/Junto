import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const ChatMember = sequelize.define(
  "ChatMember",
  {
    member_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    chat_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "chats",
        key: "chat_id",
      },
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "user_profile",
        key: "user_id",
      },
    },
    role: {
      type: DataTypes.ENUM("admin", "moderator", "member", "guest"),
      defaultValue: "member",
      allowNull: false,
    },
    joined_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    left_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    is_muted: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    notifications_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    last_read_at: {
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
    tableName: "chat_members",
    timestamps: false,
    underscored: true,
  }
);

ChatMember.associate = function (models) {
  ChatMember.belongsTo(models.Chat, {
    foreignKey: "chat_id",
    as: "chat",
  });

  ChatMember.belongsTo(models.UserProfile, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default ChatMember;
