import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const Poll = sequelize.define(
  "Poll",
  {
    poll_id: {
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
    question: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    show_results_mode: {
      type: DataTypes.ENUM("realtime", "after_close", "hidden"),
      defaultValue: "realtime",
      allowNull: false,
    },
    export_format: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    total_votes: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    allow_multiple_choice: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    is_quiz_mode: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    explanation: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    chat_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "chats",
        key: "chat_id",
      },
    },
    is_anonymous: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
  },
  {
    tableName: "polls",
    timestamps: false,
    underscored: true,
  }
);

Poll.associate = function (models) {
  Poll.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  Poll.belongsTo(models.AuthUser, {
    foreignKey: "created_by",
    as: "creator",
  });

  Poll.belongsTo(models.Chat, {
    foreignKey: "chat_id",
    as: "chat",
  });

  Poll.hasMany(models.PollOption, {
    foreignKey: "poll_id",
    as: "options",
  });

  Poll.hasMany(models.PollVote, {
    foreignKey: "poll_id",
    as: "votes",
  });
};

export default Poll;
