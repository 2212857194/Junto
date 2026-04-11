import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const DirectMessage = sequelize.define(
  "DirectMessage",
  {
    message_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    sender_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    recipient_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    message_text: {
      type: DataTypes.TEXT,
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
    has_attachments: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    attachments: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    is_deleted: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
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
  },
  {
    tableName: "direct_messages",
    timestamps: false,
    underscored: true,
  }
);

DirectMessage.associate = function (models) {
  DirectMessage.belongsTo(models.AuthUser, {
    foreignKey: "sender_id",
    as: "sender",
  });

  DirectMessage.belongsTo(models.AuthUser, {
    foreignKey: "recipient_id",
    as: "recipient",
  });

  DirectMessage.belongsTo(models.Chat, {
    foreignKey: "chat_id",
    as: "chat",
  });
};

export default DirectMessage;
