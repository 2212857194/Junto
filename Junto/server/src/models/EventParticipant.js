import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const EventParticipant = sequelize.define(
  "EventParticipant",
  {
    participant_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    event_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "user_calendar_events",
        key: "event_id",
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
    guest_email: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    participant_role: {
      type: DataTypes.TEXT,
      defaultValue: "attendee",
      allowNull: false,
    },
    invitation_status: {
      type: DataTypes.ENUM(
        "pending",
        "accepted",
        "declined",
        "tentative",
        "none"
      ),
      defaultValue: "pending",
      allowNull: false,
    },
    invitation_sent_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    response_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    can_modify_event: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    attended: {
      type: DataTypes.BOOLEAN,
      allowNull: true,
    },
    join_time: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    leave_time: {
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
    tableName: "event_participants",
    timestamps: false,
    underscored: true,
  }
);

EventParticipant.associate = function (models) {
  EventParticipant.belongsTo(models.UserCalendarEvent, {
    foreignKey: "event_id",
    as: "event",
  });

  EventParticipant.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default EventParticipant;
