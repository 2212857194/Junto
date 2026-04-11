import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const PollOption = sequelize.define(
  "PollOption",
  {
    option_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    poll_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "polls",
        key: "poll_id",
      },
    },
    option_text: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    is_correct: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
  },
  {
    tableName: "poll_options",
    timestamps: false,
    underscored: true,
  }
);

PollOption.associate = function (models) {
  PollOption.belongsTo(models.Poll, {
    foreignKey: "poll_id",
    as: "poll",
  });

  PollOption.hasMany(models.PollVote, {
    foreignKey: "option_id",
    as: "votes",
  });
};

export default PollOption;
