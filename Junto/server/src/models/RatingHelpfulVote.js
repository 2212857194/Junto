import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

const RatingHelpfulVote = sequelize.define(
  "RatingHelpfulVote",
  {
    vote_id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    rating_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "app_ratings",
        key: "rating_id",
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
    is_helpful: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
  },
  {
    tableName: "rating_helpful_votes",
    timestamps: false,
    underscored: true,
  }
);

RatingHelpfulVote.associate = function (models) {
  RatingHelpfulVote.belongsTo(models.AppRating, {
    foreignKey: "rating_id",
    as: "rating",
  });

  RatingHelpfulVote.belongsTo(models.AuthUser, {
    foreignKey: "user_id",
    as: "user",
  });
};

export default RatingHelpfulVote;
