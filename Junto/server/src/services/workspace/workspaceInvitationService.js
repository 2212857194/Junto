import crypto from "crypto";
import emailService from "../../services/emailService.js";
import {
  WorkspaceInvitationsRepository,
  WorkspacesRepository,
} from "../../infra/drizzle/repositories/index.js";

const generateToken = () => crypto.randomUUID();

const sendInvitationEmail = async (
  email,
  { workspace_id, token, workspace_name }
) => {
  try {
    const joinUrl = `${
      process.env.CLIENT_URL || "http://localhost:3000"
    }/workspace/invite/${token}`;

    // الحصول على اسم المساحة إذا لم يتم توفيره
    let actualWorkspaceName = workspace_name;
    if (!actualWorkspaceName) {
      const workspace = await WorkspacesRepository.findById(workspace_id);
      actualWorkspaceName = workspace?.name || "Workspace";
    }

    const emailContent = {
      subject: `Invitation to join ${actualWorkspaceName} on Junto`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: #ea9836; color: white; padding: 20px; text-align: center; border-radius: 10px 10px 0 0; }
            .content { background: #f9f9f9; padding: 20px; border-radius: 0 0 10px 10px; }
            .button { display: inline-block; padding: 12px 24px; background: #ea9836; color: white; 
                     text-decoration: none; border-radius: 5px; margin: 15px 0; }
            .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Junto Workspace Invitation</h1>
            </div>
            <div class="content">
              <h2>You've been invited!</h2>
              <p>You've been invited to join the workspace: <strong>${actualWorkspaceName}</strong></p>
              <p>Click the button below to accept the invitation:</p>
              <div style="text-align: center;">
                <a href="${joinUrl}" class="button">Accept Invitation</a>
              </div>
              <p>Or copy and paste this link in your browser:</p>
              <p style="background: #eee; padding: 10px; border-radius: 5px; word-break: break-all;">
                ${joinUrl}
              </p>
              <p>If you didn't request this invitation, you can safely ignore this email.</p>
            </div>
            <div class="footer">
              <p>© 2025 Junto. All rights reserved.</p>
            </div>
          </div>
        </body>
        </html>
      `,
    };

    await emailService.sendEmail(
      email,
      emailContent.subject,
      emailContent.html
    );
    console.log(`✅ Invitation email sent to: ${email}`);
    return true;
  } catch (error) {
    console.error("❌ Failed to send invitation email:", error);
    // لا ترمي الخطأ، فقط سجله
    return false;
  }
};

export const createInvitation = async ({
  workspace_id,
  invited_by,
  invited_email,
  role = "member",
}) => {
  // prevent duplicates: same workspace + email + pending
  const existing =
    await WorkspaceInvitationsRepository.findPendingByWorkspaceAndEmail(
      workspace_id,
      invited_email
    );

  if (existing) return existing;

  const token = generateToken();

  const data = await WorkspaceInvitationsRepository.create({
    workspace_id,
    invited_by,
    invited_email,
    role,
    token,
    status: "pending",
    invited_at: new Date().toISOString(),
  });

  // الحصول على اسم المساحة للإرسال في البريد
  const workspace = await WorkspacesRepository.findById(workspace_id);

  // إرسال البريد الإلكتروني
  try {
    await sendInvitationEmail(invited_email, {
      workspace_id: data.workspace_id,
      token: data.token,
      workspace_name: workspace?.name,
    });
  } catch (e) {
    console.warn("Failed to send invitation email:", e?.message || e);
  }

  return data;
};

export const validateInvitation = async (token) => {
  const data = await WorkspaceInvitationsRepository.findByToken(token);
  return data || null;
};

export const acceptInvitation = async (token, userId) => {
  const invitation = await validateInvitation(token);
  if (!invitation) throw new Error("Invalid or expired invitation");

  // mark invitation accepted
  const data = await WorkspaceInvitationsRepository.markAccepted(token, userId);
  return data;
};

export const resendInvitation = async (invitationId) => {
  const data = await WorkspaceInvitationsRepository.findById(invitationId);

  if (!data) throw new Error("Invitation not found");

  // regenerate token
  const token = generateToken();
  const updated = await WorkspaceInvitationsRepository.resend(
    invitationId,
    token
  );

  // attempt to resend email
  try {
    await sendInvitationEmail(updated.invited_email, {
      workspace_id: updated.workspace_id,
      token,
    });
  } catch (e) {
    console.warn("Failed to resend invitation email:", e?.message || e);
  }

  return updated;
};

export const cancelInvitation = async (invitationId) => {
  await WorkspaceInvitationsRepository.cancel(invitationId);
  return true;
};

export const getInvitationByToken = async (token) => {
  const data = await WorkspaceInvitationsRepository.findByToken(token);
  if (!data) throw new Error("Invitation not found");
  const workspace = await WorkspacesRepository.findById(data.workspace_id);
  return { ...data, workspace };
};
