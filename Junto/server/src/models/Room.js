import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const Room = sequelize.define(
  "Room",
  {
    room_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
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
    title: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    room_type: {
      type: DataTypes.ENUM("quick", "scheduled", "personal"),
      defaultValue: "quick",
      allowNull: false,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    is_public: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    max_participants: {
      type: DataTypes.INTEGER,
      defaultValue: 100,
      allowNull: true,
    },
    start_time: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    end_time: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    video_quality: {
      type: DataTypes.ENUM("low", "medium", "high", "hd"),
      defaultValue: "medium",
      allowNull: true,
    },
    require_passcode: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    enable_recording: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    enable_ai_features: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    enable_chat: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    enable_whiteboard: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    avg_session_rating: {
      type: DataTypes.DECIMAL(3, 2),
      allowNull: true,
    },
    total_feedback_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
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
    layout_mode: {
      type: DataTypes.ENUM("grid", "speaker", "gallery"),
      defaultValue: "grid",
      allowNull: false,
    },
    is_personal_room: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    meeting_type: {
      type: DataTypes.ENUM("online", "in-person"),
      defaultValue: "online",
      allowNull: false,
    },
    physical_location: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    access_mode: {
      type: DataTypes.ENUM("open", "restricted", "approval_required"),
      defaultValue: "open",
      allowNull: false,
    },
    lock_after_start: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    qr_code_url: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    has_agenda: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    agenda_data: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    recurrence_pattern: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    recurrence_end_date: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    calendar_event_id: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    reminder_settings: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    current_recording_status: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    host_video_on_join: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    participant_video_on_join: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    workspace_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "workspaces",
        key: "workspace_id",
      },
    },
    invitation_tokens: {
      type: DataTypes.JSONB,
      defaultValue: [],
      allowNull: false,
    },
    invited_emails: {
      type: DataTypes.ARRAY(DataTypes.TEXT),
      defaultValue: [],
      allowNull: false,
    },
    auto_admit_invited: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    auto_admit_workspace_members: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    allow_external_guests: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    grace_period_seconds: {
      type: DataTypes.INTEGER,
      defaultValue: 60,
      allowNull: false,
    },
    scheduled_start_time: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    scheduled_end_time: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    is_scheduled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    retention_policy: {
      type: DataTypes.STRING,
      defaultValue: "delete_after_end",
      allowNull: false,
    },
    slug: {
      type: DataTypes.TEXT,
      allowNull: true,
      unique: true,
    },
    chat_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "chats",
        key: "chat_id",
      },
    },
    last_activity_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    allow_only_invited: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    media_policy_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "media_policies",
        key: "policy_id",
      },
    },
    default_mic_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    default_camera_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    host_can_override_media: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
  },
  {
    tableName: "rooms",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
  }
);

// علاقات النموذج
Room.associate = function (models) {
  Room.belongsTo(models.AuthUser, {
    foreignKey: "created_by",
    as: "creator",
  });

  Room.belongsTo(models.Workspace, {
    foreignKey: "workspace_id",
    as: "workspace",
  });

  Room.hasMany(models.RoomParticipant, {
    foreignKey: "room_id",
    as: "participants",
  });

  Room.hasMany(models.RoomRecording, {
    foreignKey: "room_id",
    as: "recordings",
  });

  Room.hasMany(models.Message, {
    foreignKey: "room_id",
    as: "messages",
  });

  Room.hasMany(models.RoomInvitation, {
    foreignKey: "room_id",
    as: "invitations",
  });

  Room.belongsTo(models.Chat, {
    foreignKey: "chat_id",
    as: "chat",
  });

  Room.belongsTo(models.MediaPolicy, {
    foreignKey: "media_policy_id",
    as: "media_policy",
  });
};

export default Room;
