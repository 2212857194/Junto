import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const Message = sequelize.define(
  "Message",
  {
    message_id: {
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
    sender_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "user_profile",
        key: "user_id",
      },
    },
    message_text: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    message_type: {
      type: DataTypes.ENUM("text", "file", "announcement", "system", "public"),
      defaultValue: "text",
      allowNull: false,
    },
    reply_to_message_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "messages",
        key: "message_id",
      },
    },
    is_pinned: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    is_edited: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    is_deleted: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    edited_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    deleted_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    has_attachments: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    attachments: {
      type: DataTypes.JSONB,
      defaultValue: [],
      allowNull: false,
    },
    mentioned_users: {
      type: DataTypes.ARRAY(DataTypes.UUID),
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    reactions: {
      type: DataTypes.JSONB,
      defaultValue: [],
      allowNull: false,
    },
    is_read: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    read_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: "messages",
    timestamps: false,
    underscored: true,
  }
);

Message.associate = function (models) {
  Message.belongsTo(models.Chat, {
    foreignKey: "chat_id",
    as: "chat",
  });

  Message.belongsTo(models.UserProfile, {
    foreignKey: "sender_id",
    as: "sender",
  });

  Message.belongsTo(models.Message, {
    foreignKey: "reply_to_message_id",
    as: "reply_to",
  });
};

export default Message;
