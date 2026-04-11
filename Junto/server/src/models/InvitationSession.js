import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const InvitationSession = sequelize.define(
  "InvitationSession",
  {
    session_id: {
      type: DataTypes.STRING(255),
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
    invitation_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "room_invitations",
        key: "invitation_id",
      },
    },
    invited_email: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    temp_user_id: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "invitation_sessions",
    timestamps: false,
    underscored: true,
  }
);

InvitationSession.associate = function (models) {
  InvitationSession.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  InvitationSession.belongsTo(models.RoomInvitation, {
    foreignKey: "invitation_id",
    as: "invitation",
  });
};

export default InvitationSession;
