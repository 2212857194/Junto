import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const RecurringEventException = sequelize.define(
  "RecurringEventException",
  {
    exception_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    pattern_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "recurring_event_patterns",
        key: "pattern_id",
      },
    },
    original_date: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    new_date: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    is_cancelled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    reason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "recurring_event_exceptions",
    timestamps: false,
    underscored: true,
  }
);

RecurringEventException.associate = function (models) {
  RecurringEventException.belongsTo(models.RecurringEventPattern, {
    foreignKey: "pattern_id",
    as: "pattern",
  });
};

export default RecurringEventException;
