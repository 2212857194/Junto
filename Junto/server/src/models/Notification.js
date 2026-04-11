import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const Notification = sequelize.define(
  "Notification",
  {
    notification_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    type: {
      type: DataTypes.ENUM(
        "info",
        "success",
        "warning",
        "error",
        "invitation",
        "reminder"
      ),
      defaultValue: "info",
      allowNull: false,
    },
    related_entity_type: {
      type: DataTypes.ENUM("room", "workspace", "user", "file", "message"),
      allowNull: true,
    },
    related_entity_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    is_read: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    action_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    scheduled_for: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    sent_at: {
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
    tableName: "notifications",
    timestamps: false,
    underscored: true,
  }
);

Notification.associate = function (models) {
  Notification.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default Notification;
