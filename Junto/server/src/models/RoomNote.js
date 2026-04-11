import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const RoomNote = sequelize.define(
  "RoomNote",
  {
    note_id: {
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
    note_text: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    is_shared: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    time_in_recording: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    timestamp: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    note_type: {
      type: DataTypes.ENUM(
        "agenda",
        "key_points",
        "action_items",
        "general",
        "decision"
      ),
      defaultValue: "general",
      allowNull: false,
    },
    ai_generated: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    section_order: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    assigned_to: {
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
    priority: {
      type: DataTypes.ENUM("low", "medium", "high", "urgent"),
      allowNull: true,
    },
    is_completed: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
  },
  {
    tableName: "room_notes",
    timestamps: false,
    underscored: true,
  }
);

RoomNote.associate = function (models) {
  RoomNote.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  RoomNote.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });

  RoomNote.belongsTo(models.AuthUser, {
    foreignKey: "assigned_to",
    as: "assignee",
  });
};

export default RoomNote;
