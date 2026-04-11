import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const Workspace = sequelize.define(
  "Workspace",
  {
    workspace_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    name: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    type: {
      type: DataTypes.ENUM("meeting", "education", "business", "community"),
      defaultValue: "meeting",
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
    updated_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    color: {
      type: DataTypes.STRING,
      defaultValue: "#4F46E5",
      allowNull: false,
    },
    image_url: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    access_mode: {
      type: DataTypes.ENUM("public", "private", "password_protected"),
      defaultValue: "private",
      allowNull: false,
    },
    default_recording_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    default_ai_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    retention_days: {
      type: DataTypes.INTEGER,
      defaultValue: 90,
      allowNull: false,
    },
    calendar_integrated: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    calendar_type: {
      type: DataTypes.ENUM("google", "outlook"),
      allowNull: true,
    },
    max_storage_gb: {
      type: DataTypes.INTEGER,
      defaultValue: 10,
      allowNull: false,
    },
    current_storage_gb: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0,
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    password_hash: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    join_code: {
      type: DataTypes.TEXT,
      allowNull: true,
      unique: true,
    },
    is_archived: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    archived_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    total_meetings: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    upcoming_meetings_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    past_meetings_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    total_members: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    settings: {
      type: DataTypes.JSONB,
      defaultValue: {},
      allowNull: false,
    },
    features_enabled: {
      type: DataTypes.JSONB,
      defaultValue: { ai: true, chat: true, calendar: true, recording: true },
      allowNull: false,
    },
    access_code: {
      type: DataTypes.STRING(10),
      allowNull: true,
    },
    ai_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    auto_recording: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    chat_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "chats",
        key: "chat_id",
      },
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    auto_organize_files: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    auto_archive_days: {
      type: DataTypes.INTEGER,
      defaultValue: 30,
      allowNull: false,
    },
  },
  {
    tableName: "workspaces",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
  }
);

// علاقات النموذج
Workspace.associate = function (models) {
  Workspace.belongsTo(models.AuthUser, {
    foreignKey: "created_by",
    as: "creator",
  });

  Workspace.hasMany(models.Room, {
    foreignKey: "workspace_id",
    as: "rooms",
  });

  Workspace.hasMany(models.WorkspaceMember, {
    foreignKey: "workspace_id",
    as: "members",
  });

  Workspace.hasMany(models.WorkspaceFile, {
    foreignKey: "workspace_id",
    as: "files",
  });

  Workspace.hasMany(models.WorkspaceCalendarEvent, {
    foreignKey: "workspace_id",
    as: "calendar_events",
  });

  Workspace.hasMany(models.WorkspaceInvitation, {
    foreignKey: "workspace_id",
    as: "invitations",
  });

  Workspace.belongsTo(models.Chat, {
    foreignKey: "chat_id",
    as: "chat",
  });
};

export default Workspace;
