import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const FileViewsLog = sequelize.define(
  "FileViewsLog",
  {
    log_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    file_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "workspace_files",
        key: "file_id",
      },
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "auth_users",
        key: "id",
      },
    },
    viewed_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "file_views_log",
    timestamps: false,
    underscored: true,
  }
);

FileViewsLog.associate = function (models) {
  FileViewsLog.belongsTo(models.WorkspaceFile, {
    foreignKey: "file_id",
    as: "file",
  });

  FileViewsLog.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default FileViewsLog;
