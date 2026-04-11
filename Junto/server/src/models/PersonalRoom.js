import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const PersonalRoom = sequelize.define(
  "PersonalRoom",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    room_slug: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
    },
    room_settings: {
      type: DataTypes.JSONB,
      defaultValue: {
        password: "",
        permissions: "open",
        mute_on_join: false,
        audio_enabled: true,
        video_enabled: true,
        password_enabled: false,
        hide_video_on_join: false,
        waiting_room_enabled: false,
      },
      allowNull: false,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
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
    participant_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
  },
  {
    tableName: "personal_rooms",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    underscored: true,
  }
);

PersonalRoom.associate = function (models) {
  PersonalRoom.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default PersonalRoom;
