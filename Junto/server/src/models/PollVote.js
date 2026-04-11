import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const PollVote = sequelize.define(
  "PollVote",
  {
    vote_id: {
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
    option_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "poll_options",
        key: "option_id",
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
    voted_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "poll_votes",
    timestamps: false,
    underscored: true,
  }
);

PollVote.associate = function (models) {
  PollVote.belongsTo(models.Poll, {
    foreignKey: "poll_id",
    as: "poll",
  });

  PollVote.belongsTo(models.PollOption, {
    foreignKey: "option_id",
    as: "option",
  });

  PollVote.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default PollVote;
