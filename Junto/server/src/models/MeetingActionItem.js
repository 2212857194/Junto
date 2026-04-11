import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const MeetingActionItem = sequelize.define(
  "MeetingActionItem",
  {
    item_id: {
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
    task_text: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    assigned_to: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    assigned_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    due_date: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM("pending", "in_progress", "completed", "cancelled"),
      defaultValue: "pending",
      allowNull: false,
    },
    priority: {
      type: DataTypes.ENUM("low", "medium", "high", "urgent"),
      defaultValue: "medium",
      allowNull: false,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    completed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: "meeting_action_items",
    timestamps: false,
    underscored: true,
  }
);

MeetingActionItem.associate = function (models) {
  MeetingActionItem.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  MeetingActionItem.belongsTo(models.AuthUser, {
    foreignKey: "assigned_to",
    as: "assignee",
  });

  MeetingActionItem.belongsTo(models.AuthUser, {
    foreignKey: "assigned_by",
    as: "assigner",
  });
};

export default MeetingActionItem;
