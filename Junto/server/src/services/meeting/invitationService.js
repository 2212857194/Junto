// server/src/services/meeting/invitationService.js
// Minimal invitation creation helper (non-persistent stub)

import crypto from "crypto";

const InvitationService = {
  async createInvitation(roomId, userId, email, expiresInHours = 24) {
    // In a production implementation this would persist an invitation record
    const token = crypto.randomBytes(16).toString("hex");
    const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);

    return {
      token,
      roomId,
      invitedBy: userId,
      email,
      expiresAt: expiresAt.toISOString(),
    };
  },
};

export default InvitationService;
