import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const LMSCourse = sequelize.define(
  "LMSCourse",
  {
    course_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    lms_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "lms_integration",
        key: "lms_id",
      },
    },
    external_course_id: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    name: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "lms_courses",
    timestamps: false,
    underscored: true,
  }
);

LMSCourse.associate = function (models) {
  LMSCourse.belongsTo(models.LMSIntegration, {
    foreignKey: "lms_id",
    as: "lms",
  });

  LMSCourse.hasMany(models.LMSStudent, {
    foreignKey: "course_id",
    as: "students",
  });
};

export default LMSCourse;
