import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const LMSStudent = sequelize.define(
  "LMSStudent",
  {
    lms_student_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    course_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "lms_courses",
        key: "course_id",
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
    external_student_ref: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    enrolled_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "lms_students",
    timestamps: false,
    underscored: true,
  }
);

LMSStudent.associate = function (models) {
  LMSStudent.belongsTo(models.LMSCourse, {
    foreignKey: "course_id",
    as: "course",
  });

  LMSStudent.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default LMSStudent;
