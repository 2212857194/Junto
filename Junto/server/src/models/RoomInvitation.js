import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const RoomInvitation = sequelize.define(
  "RoomInvitation",
  {
    invitation_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    room_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "rooms",
        key: "room_id",
      },
    },
    invited_by: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    invited_email: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    invitation_token: {
      type: DataTypes.TEXT,
      allowNull: false,
      unique: true,
    },
    status: {
      type: DataTypes.ENUM("pending", "accepted", "declined", "expired"),
      defaultValue: "pending",
      allowNull: false,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    expires_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    used_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    role: {
      type: DataTypes.ENUM(
        "host",
        "co_host",
        "presenter",
        "participant",
        "guest"
      ),
      defaultValue: "participant",
      allowNull: false,
    },
  },
  {
    tableName: "room_invitations",
    timestamps: false,
    underscored: true,
  }
);

RoomInvitation.associate = function (models) {
  RoomInvitation.belongsTo(models.Room, {
    foreignKey: "room_id",
    as: "room",
  });

  RoomInvitation.belongsTo(models.AuthUser, {
    foreignKey: "invited_by",
    as: "inviter",
  });
};

export default RoomInvitation;
