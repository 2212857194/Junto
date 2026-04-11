import emailService from "./emailService.js";
import AuthUsersRepository from "../infra/drizzle/repositories/AuthUsersRepository.js";
import verificationStore from "./verificationStore.js";

class EmailVerificationService {
  async sendVerificationEmail(email, verificationUrl, name, lang = "en") {
    try {
      const subject =
        lang === "ar"
          ? "تأكيد بريدك الإلكتروني - Junto"
          : "Verify Your Email - Junto";

      const htmlContent =
        lang === "ar"
          ? this.getArabicVerificationEmail(name, verificationUrl)
          : this.getEnglishVerificationEmail(name, verificationUrl);

      // emailService.sendEmail expects (email, subject, html, attachments)
      await emailService.sendEmail(email, subject, htmlContent);

      return true;
    } catch (error) {
      return false;
    }
  }

  getArabicVerificationEmail(name, verificationUrl) {
    return `
      <div dir="rtl" style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #4F46E5;">مرحباً ${name}!</h2>
        <p>شكراً للتسجيل في Junto. يرجى تأكيد بريدك الإلكتروني بالنقر على الرابط أدناه:</p>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${verificationUrl}" 
             style="background-color: #4F46E5; color: white; padding: 12px 24px; 
                    text-decoration: none; border-radius: 6px; display: inline-block;">
            تأكيد البريد الإلكتروني
          </a>
        </div>
        <p>إذا لم تطلب هذا الرابط، يمكنك تجاهل هذه الرسالة.</p>
        <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 20px 0;">
        <p style="color: #666; font-size: 12px;">
          فريق Junto
        </p>
      </div>
    `;
  }

  getEnglishVerificationEmail(name, verificationUrl) {
    return `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #4F46E5;">Hello ${name}!</h2>
        <p>Thank you for registering with Junto. Please confirm your email address by clicking the link below:</p>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${verificationUrl}" 
             style="background-color: #4F46E5; color: white; padding: 12px 24px; 
                    text-decoration: none; border-radius: 6px; display: inline-block;">
            Verify Email Address
          </a>
        </div>
        <p>If you didn't request this link, you can safely ignore this email.</p>
        <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 20px 0;">
        <p style="color: #666; font-size: 12px;">
          The Junto Team
        </p>
      </div>
    `;
  }

  // Create token and send verification email to a single user record
  async sendVerificationToUser(user, lang = "en") {
    try {
      if (!user || !user.email) return false;
      const tokenRecord = await verificationStore.createToken(
        user.id,
        user.email,
        24 * 60,
      );
      const verificationUrl = `${
        process.env.BASE_URL || `http://localhost:3000`
      }/auth/verify-email?token=${tokenRecord.token}`;
      const name = user.name || user.email || "";
      return await this.sendVerificationEmail(
        user.email,
        verificationUrl,
        name,
        lang,
      );
    } catch (e) {
      console.error(
        "EmailVerificationService: sendVerificationToUser failed",
        e && e.message,
      );
      return false;
    }
  }

  // Resend verification emails to unconfirmed users in batches
  async resendVerificationToUnconfirmed({
    page = 1,
    limit = 100,
    lang = "en",
  } = {}) {
    try {
      const users = await AuthUsersRepository.findMany({ page, limit });
      let count = 0;
      for (const u of users) {
        if (!u.email) continue;
        if (u.email_confirmed_at) continue; // already confirmed
        const sent = await this.sendVerificationToUser(u, lang);
        if (sent) count++;
      }
      return { success: true, sent: count };
    } catch (e) {
      console.error(
        "EmailVerificationService: resendVerificationToUnconfirmed failed",
        e && e.message,
      );
      return { success: false, error: e && e.message };
    }
  }
}

export default new EmailVerificationService();
