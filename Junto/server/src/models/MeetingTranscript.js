import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const MeetingTranscript = sequelize.define(
  "MeetingTranscript",
  {
    transcript_id: {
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
    speaker_name: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    text: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    language: {
      type: DataTypes.STRING(10),
      defaultValue: "ar",
      allowNull: false,
    },
    start_time: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    end_time: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    confidence: {
      type: DataTypes.DOUBLE,
      allowNull: true,
    },
    is_final: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    is_private: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
  },
  {
    tableName: "meeting_transcripts",
    timestamps: false,
    underscored: true,
  }
);

MeetingTranscript.associate = function (models) {
  MeetingTranscript.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  MeetingTranscript.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default MeetingTranscript;
