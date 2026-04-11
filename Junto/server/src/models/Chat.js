import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const Chat = sequelize.define(
  "Chat",
  {
    chat_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    chat_type: {
      type: DataTypes.ENUM("direct", "group", "room", "workspace"),
      allowNull: false,
    },
    name: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "user_profile",
        key: "user_id",
      },
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    is_archived: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    chat_identifier: {
      type: DataTypes.TEXT,
      allowNull: true,
      unique: true,
    },
  },
  {
    tableName: "chats",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
  }
);

Chat.associate = function (models) {
  Chat.belongsTo(models.UserProfile, {
    foreignKey: "created_by",
    as: "creator",
  });

  Chat.hasMany(models.Message, {
    foreignKey: "chat_id",
    as: "messages",
  });

  Chat.hasMany(models.ChatMember, {
    foreignKey: "chat_id",
    as: "members",
  });

  Chat.hasOne(models.Room, {
    foreignKey: "chat_id",
    as: "room",
  });

  Chat.hasOne(models.Workspace, {
    foreignKey: "chat_id",
    as: "workspace",
  });
};

export default Chat;
