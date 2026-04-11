// server/src/services/meeting/accessDecisionEngine.js
// Minimal access decision engine for personal rooms

const AccessDecisionEngine = {
  async determineAccess(roomId, userId, invitationToken, opts = {}, guestName) {
    // Very simple default: allow immediate join
    // Return object structure expected by personalRoomController
    return {
      action: "JOIN_IMMEDIATELY",
      permissions: { canShareScreen: true, canChat: true },
      userType: "guest",
    };
  },
};

export default AccessDecisionEngine;
