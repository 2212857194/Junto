import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const FileDownload = sequelize.define(
  "FileDownload",
  {
    download_id: {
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
    downloaded_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    download_count: {
      type: DataTypes.INTEGER,
      defaultValue: 1,
      allowNull: false,
    },
  },
  {
    tableName: "file_downloads",
    timestamps: false,
    underscored: true,
  }
);

FileDownload.associate = function (models) {
  FileDownload.belongsTo(models.WorkspaceFile, {
    foreignKey: "file_id",
    as: "file",
  });

  FileDownload.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default FileDownload;
