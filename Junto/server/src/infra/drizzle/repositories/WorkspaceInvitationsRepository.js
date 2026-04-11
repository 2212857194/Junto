import { db } from "../index.js";
import { workspace_invitations } from "../schema/workspace_invitations.js";
import { eq, and, desc } from "drizzle-orm";

const WorkspaceInvitationsRepository = {
  async findPendingByWorkspaceAndEmail(workspaceId, email) {
    const res = await db
      .select()
      .from(workspace_invitations)
      .where(
        and(
          eq(workspace_invitations.workspace_id, workspaceId),
          eq(workspace_invitations.invited_email, email),
          eq(workspace_invitations.status, "pending"),
        ),
      )
      .limit(1);
    return res && res[0];
  },

  async create(data) {
    const res = await db.insert(workspace_invitations).values(data).returning();
    return res && res[0];
  },

  async findByToken(token) {
    const res = await db
      .select()
      .from(workspace_invitations)
      .where(
        and(
          eq(workspace_invitations.invitation_token, token),
          eq(workspace_invitations.status, "pending"),
        ),
      )
      .limit(1);
    return res && res[0];
  },

  async findById(id) {
    const res = await db
      .select()
      .from(workspace_invitations)
      .where(eq(workspace_invitations.invitation_id, id))
      .limit(1);
    return res && res[0];
  },

  async markAccepted(token, userId) {
    const now = new Date();
    const res = await db
      .update(workspace_invitations)
      .set({
        status: "accepted",
        accepted_by: userId,
        accepted_at: now,
      })
      .where(eq(workspace_invitations.invitation_token, token))
      .returning();
    return res && res[0];
  },

  async resend(invitationId, token) {
    const res = await db
      .update(workspace_invitations)
      .set({
        token,
        status: "pending",
        invited_at: new Date(),
      })
      .where(eq(workspace_invitations.invitation_id, invitationId))
      .returning();
    return res && res[0];
  },

  async cancel(invitationId) {
    const res = await db
      .update(workspace_invitations)
      .set({ status: "cancelled" })
      .where(eq(workspace_invitations.invitation_id, invitationId))
      .returning();
    return res && res[0];
  },

  async findByWorkspaceId(workspaceId, status = "pending") {
    const res = await db
      .select()
      .from(workspace_invitations)
      .where(
        and(
          eq(workspace_invitations.workspace_id, workspaceId),
          eq(workspace_invitations.status, status),
        ),
      )
      .orderBy(desc(workspace_invitations.created_at));
    return res;
  },

  async deleteByWorkspaceId(workspaceId) {
    if (!workspaceId) return;
    await db
      .delete(workspace_invitations)
      .where(eq(workspace_invitations.workspace_id, workspaceId));
  },
};

export default WorkspaceInvitationsRepository;
