import fs from "fs";
import path from "path";
import nodemailer from "nodemailer";

// Nodemailer configuration using environment variables from .env
// EMAIL_SERVICE (e.g. 'gmail'), EMAIL_USER, EMAIL_PASS
const EMAIL_SERVICE = process.env.EMAIL_SERVICE || "gmail";
const EMAIL_USER = process.env.EMAIL_USER
  ? String(process.env.EMAIL_USER).trim()
  : null;
// Allow users to paste Gmail App Password with spaces (e.g. "abcd efgh ijkl mnop").
// Normalize by removing whitespace so authentication succeeds.
const EMAIL_PASS = process.env.EMAIL_PASS
  ? String(process.env.EMAIL_PASS).replace(/\s+/g, "")
  : null;
const SENDER_EMAIL =
  process.env.SENDER_EMAIL || EMAIL_USER || `juntowebsite@gmail.com`;

// Create a transporter for sending mails via SMTP. Support explicit SMTP_HOST/PORT or simple 'service' mode.
let transporter = null;

const createTransporter = () => {
  try {
    const SMTP_HOST = process.env.SMTP_HOST || null;
    const SMTP_PORT = process.env.SMTP_PORT
      ? Number(process.env.SMTP_PORT)
      : null;
    const SMTP_SECURE = process.env.SMTP_SECURE === "true" || false;

    if (SMTP_HOST && SMTP_PORT) {
      // Use explicit SMTP host/port configuration (preferred for custom SMTP providers)
      return nodemailer.createTransport({
        host: SMTP_HOST,
        port: SMTP_PORT,
        secure: SMTP_SECURE,
        auth:
          EMAIL_USER && EMAIL_PASS
            ? { user: EMAIL_USER, pass: EMAIL_PASS }
            : undefined,
      });
    }

    // Fallback: if using Gmail, prefer explicit SMTP settings which are more
    // reliable than the `service: 'gmail'` shorthand (avoids some auth flow surprises).
    if (EMAIL_SERVICE && EMAIL_SERVICE.toLowerCase() === "gmail") {
      return nodemailer.createTransport({
        host: process.env.SMTP_HOST || "smtp.gmail.com",
        port: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587,
        secure: process.env.SMTP_SECURE === "true" || false, // use STARTTLS
        requireTLS: true,
        authMethod: "LOGIN",
        auth:
          EMAIL_USER && EMAIL_PASS
            ? { user: EMAIL_USER, pass: EMAIL_PASS }
            : undefined,
      });
    }

    // Generic service shorthand fallback
    return nodemailer.createTransport({
      service: EMAIL_SERVICE,
      auth:
        EMAIL_USER && EMAIL_PASS
          ? { user: EMAIL_USER, pass: EMAIL_PASS }
          : undefined,
    });
  } catch (e) {
    console.error("EmailService: failed to create transporter", e && e.message);
    return null;
  }
};

// initialize transporter at module load
transporter = createTransporter();

// sendEmail: sends a transactional email via SendGrid. Attachments may be
// an array of { filename, path } or { filename, content } (content utf8 or Buffer)
const sendEmail = async (email, subject, html, attachments = []) => {
  if (!transporter) {
    const err = new Error("Email transporter not configured");
    console.error("EmailService:", err.message);
    throw err;
  }

  if (!email) {
    const err = new Error("No recipients defined");
    console.error("EmailService:", err.message);
    throw err;
  }

  const mailOptions = {
    from: SENDER_EMAIL,
    to: Array.isArray(email) ? email.join(",") : String(email),
    subject: subject,
    html: html,
    attachments: [],
  };

  // Ensure explicit SMTP envelope is set (some providers validate envelope separately)
  try {
    mailOptions.envelope = {
      from: SENDER_EMAIL,
      to: Array.isArray(email) ? email : [String(email)],
    };
    // Provide a plain-text fallback
    mailOptions.text = String(html)
      .replace(/<[^>]+>/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  } catch (e) {}

  if (attachments && Array.isArray(attachments) && attachments.length) {
    for (const a of attachments) {
      try {
        if (a.path) {
          const abs = path.isAbsolute(a.path)
            ? a.path
            : path.join(process.cwd(), a.path);
          mailOptions.attachments.push({
            filename: a.filename || path.basename(a.path),
            path: abs,
            contentType: a.contentType || undefined,
            cid: a.cid || undefined,
          });
        } else if (a.content) {
          const content = Buffer.isBuffer(a.content)
            ? a.content
            : Buffer.from(String(a.content));
          mailOptions.attachments.push({
            filename: a.filename || "attachment",
            content: content,
            contentType: a.contentType || undefined,
            cid: a.cid || undefined,
          });
        }
      } catch (e) {
        console.warn(
          "EmailService: failed to prepare attachment",
          a,
          e && e.message,
        );
      }
    }
  } else {
    delete mailOptions.attachments;
  }

  try {
    // Debugging: log envelope info to help diagnose provider rejections (avoid logging full html in prod)
    try {
      console.debug("EmailService: sending mail", {
        from: mailOptions.from,
        to: mailOptions.to,
        subject: mailOptions.subject,
      });
    } catch (e) {}
    // Ensure transporter is healthy/authenticated before attempting send.
    try {
      await transporter.verify();
    } catch (verifyErr) {
      console.error(
        "EmailService: transporter verify failed",
        verifyErr && (verifyErr.message || verifyErr),
      );

      // Try to recreate transporter once (in case env vars changed after module load)
      try {
        console.info(
          "EmailService: recreating transporter and retrying verification",
        );
        transporter = createTransporter();
        if (!transporter) throw new Error("createTransporter returned null");
        await transporter.verify();
      } catch (retryErr) {
        // Provide actionable guidance for common Gmail 530 errors
        const guidance =
          "SMTP authentication failed. If you are using Gmail, ensure you created an App Password and set EMAIL_USER/EMAIL_PASS (or SMTP credentials) in your environment. See https://support.google.com/accounts/answer/185833";
        const err = new Error(
          `Email transporter verification failed: ${retryErr && retryErr.message}. ${guidance}`,
        );
        console.error("EmailService:", err.message);
        throw err;
      }
    }

    const result = await transporter.sendMail(mailOptions);
    console.info(`EmailService: sent email to ${email}`);
    return result;
  } catch (error) {
    // If auth error looks like 530 Authentication Required, try one recreate+retry
    const msg = String(error && (error.message || "")).toLowerCase();
    const resp =
      error && error.response && String(error.response || "").toLowerCase();
    const isAuthError =
      msg.includes("authentication required") ||
      resp.includes("authentication required") ||
      msg.includes("530");
    if (isAuthError) {
      try {
        console.warn(
          "EmailService: detected auth error, attempting one recreate+retry",
        );
        transporter = createTransporter();
        if (transporter) await transporter.verify();
        const retryResult = await transporter.sendMail(mailOptions);
        console.info(`EmailService: sent email (retry) to ${email}`);
        return retryResult;
      } catch (retryErr) {
        console.error(
          "EmailService: retry send failed",
          retryErr && (retryErr.message || retryErr),
        );
        // If a SendGrid API key is available, try SMTP relay fallback via SendGrid
        const SG_KEY = process.env.SENDGRID_API_KEY;
        if (SG_KEY) {
          try {
            console.warn("EmailService: attempting SendGrid SMTP fallback");
            const sgTransporter = nodemailer.createTransport({
              host: process.env.SENDGRID_SMTP_HOST || "smtp.sendgrid.net",
              port: process.env.SENDGRID_SMTP_PORT
                ? Number(process.env.SENDGRID_SMTP_PORT)
                : 587,
              secure: process.env.SENDGRID_SMTP_SECURE === "true" || false,
              auth: { user: "apikey", pass: SG_KEY },
            });
            // verify then send
            await sgTransporter.verify();
            const sgRes = await sgTransporter.sendMail(mailOptions);
            console.info(`EmailService: sent email via SendGrid to ${email}`);
            return sgRes;
          } catch (sgErr) {
            console.error(
              "EmailService: SendGrid fallback failed",
              sgErr && (sgErr.message || sgErr),
            );
          }
        }
      }
    }
    // Log detailed SMTP error to aid configuration debugging
    console.error(
      "EmailService: failed to send email",
      error && (error.message || error),
    );
    if (error && error.response)
      console.error("SMTP response:", error.response);
    // If this looks like Gmail's 530 Authentication Required response, augment the message
    const fullMsg = String(error && (error.message || ""));
    if (
      fullMsg.includes("Authentication Required") ||
      (error &&
        error.response &&
        String(error.response).includes("Authentication Required"))
    ) {
      console.error(
        "EmailService: detected SMTP Authentication Required. Please verify EMAIL_USER and EMAIL_PASS (App Password for Gmail) are set and correct in your environment.",
      );
    }
    throw error;
  }
};

const sendAccountConfirmation = async (
  email,
  confirmUrl,
  language = "ar",
  attachments = [],
) => {
  const emailContent = {
    ar: {
      subject: "Junto - تأكيد الحساب",
      html: `<!doctype html>
        <html lang="ar" dir="rtl">
          <head>
            <meta charset="utf-8" />
            <meta name="viewport" content="width=device-width, initial-scale=1" />
            <title>تأكيد الحساب</title>
            <style>
              body { font-family: Arial, sans-serif; background: #f6f7fb; color: #222; margin: 0; padding: 20px; }
              .container { max-width: 700px; margin: 0 auto; background: #fff; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,0.06); overflow: hidden; }
              .header { background: linear-gradient(135deg, #ea9836, #f0b55a); padding: 18px 20px; color: #fff; text-align: center; }
              .header h1 { margin: 0; font-size: 18px; }
              .content { padding: 18px 20px; }
              .button { display: inline-block; padding: 12px 30px; background: #ea9836; color: white; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 15px; }
              .url-box { background: #f8f9fa; padding: 12px; border-radius: 6px; margin: 12px 0; word-break: break-all; font-family: monospace; font-size: 14px; border: 1px solid #eee; }
              .footer { padding: 12px 20px; background: #fafafa; font-size: 12px; color: #777; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header"><h1>تأكيد الحساب</h1></div>
              <div class="content">
                <p>مرحباً،</p>
                <p>شكراً لتسجيلك في <strong style="color:#ea9836">Junto</strong>. لتفعيل حسابك اضغط على الزر أدناه:</p>
                <p style="text-align:center"><a href="${confirmUrl}" class="button">تأكيد الحساب</a></p>
                <p>أو انسخ الرابط التالي والصقه في متصفحك:</p>
                <div class="url-box">${confirmUrl}</div>
                <p style="margin-top:12px">إذا لم تقم بتسجيل حساب، يمكنك تجاهل هذا البريد.</p>
                <p style="margin-top:12px">مع التحية،<br/>فريق <strong>Junto</strong></p>
              </div>
              <div class="footer">هذا البريد مُرسل تلقائياً من نظام Junto</div>
            </div>
          </body>
        </html>`,
    },
    en: {
      subject: "Junto - Account Confirmation",
      html: `<!doctype html>
        <html lang="ar" dir="rtl">
          <head><meta charset="utf-8"/></head>
          <body>لطفاً راجع بريدك لتأكيد الحساب: ${confirmUrl}</body>
        </html>`,
    },
  };

  const content = emailContent[language] || emailContent.ar;

  try {
    // Ensure the confirmation link redirects the user to the login page after confirmation.
    // If confirmUrl is supplied inside the HTML template string, it has already been
    // interpolated above; to be safe, replace any occurrences of the raw confirmUrl
    // with a version that includes a redirect parameter to /login.
    const redirectPath = "/login";
    let html = content.html;
    if (confirmUrl && typeof confirmUrl === "string") {
      const sep = confirmUrl.includes("?") ? "&" : "?";
      const confirmHref = `${confirmUrl}${sep}redirect=${encodeURIComponent(
        redirectPath,
      )}`;
      // Replace both plain occurrences and those wrapped in placeholders
      html = html.split(confirmUrl).join(confirmHref);
      // Also replace common placeholder %CONFIRM_URL% if present
      html = html.split("%CONFIRM_URL%").join(confirmHref);
    }

    await sendEmail(email, content.subject, html, attachments);
    return true;
  } catch (error) {
    if (attachments && Array.isArray(attachments) && attachments.length > 0) {
      try {
        await sendEmail(email, content.subject, content.html, []);
        return true;
      } catch (retryError) {
        console.error(
          "EmailService: retry without attachments failed",
          retryError,
        );
        throw retryError;
      }
    }
    console.error("EmailService: sendAccountConfirmation failed", error);
    throw error;
  }
};

const sendPasswordReset = async (
  email,
  resetUrl,
  language = "en",
  attachments = [],
) => {
  // Unified Arabic-first template (design matches meeting-summary with Junto colors)
  const emailContent = {
    ar: {
      subject: "Junto - إعادة تعيين كلمة المرور",
      html: `<!doctype html>
        <html lang="ar" dir="rtl">
          <head>
            <meta charset="utf-8" />
            <meta name="viewport" content="width=device-width, initial-scale=1" />
            <title>إعادة تعيين كلمة المرور</title>
            <style>
              body { font-family: Arial, sans-serif; background: #f6f7fb; color: #222; margin: 0; padding: 20px; }
              .container { max-width: 700px; margin: 0 auto; background: #fff; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,0.06); overflow: hidden; }
              .header { background: linear-gradient(135deg, #ea9836, #f0b55a); padding: 18px 20px; color: #fff; text-align: center; }
              .header h1 { margin: 0; font-size: 18px; }
              .content { padding: 18px 20px; }
              .summary { background: #f8f9fb; padding: 12px; border-radius: 6px; white-space: pre-wrap; }
              .meta { margin-top: 12px; color: #666; font-size: 13px; }
              .button { display: inline-block; padding: 12px 30px; background: #ea9836; color: white; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 15px; }
              .url-box { background: #f8f9fa; padding: 12px; border-radius: 6px; margin: 12px 0; word-break: break-all; font-family: monospace; font-size: 14px; border: 1px solid #eee; }
              .warning { background: #fff7e6; border: 1px solid #ffe7c7; padding: 12px; border-radius: 6px; margin: 12px 0; color: #7a5b2b; }
              .footer { padding: 12px 20px; background: #fafafa; font-size: 12px; color: #777; }
              .text-center { text-align: center; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header"><h1>إعادة تعيين كلمة المرور</h1></div>
              <div class="content">
                <p>مرحباً،</p>
                <p>لقد تلقينا طلباً لإعادة تعيين كلمة المرور لحسابك في <strong style="color:#ea9836">Junto</strong>.</p>
                <p class="text-center"><a href="${resetUrl}" class="button">إعادة تعيين كلمة المرور</a></p>
                <p>أو انسخ الرابط التالي والصقه في متصفحك:</p>
                <div class="url-box">${resetUrl}</div>
                <div class="warning"><strong>ملاحظة:</strong> الرابط صالح لمدة ساعة واحدة فقط. إذا لم تطلب ذلك، يمكنك تجاهل هذا البريد.</div>
                <p style="margin-top:12px">مع أطيب التحيات،<br/>فريق <strong>Junto</strong></p>
              </div>
              <div class="footer">هذا البريد مُرسل تلقائياً من نظام Junto</div>
            </div>
          </body>
        </html>`,
    },
    en: {
      subject: "Junto - Password Reset",
      // keep the content Arabic to ensure recipients see Arabic UI as requested
      html: `<!doctype html>
        <html lang="ar" dir="rtl">
          <head>
            <meta charset="utf-8" />
            <meta name="viewport" content="width=device-width, initial-scale=1" />
            <title>إعادة تعيين كلمة المرور</title>
            <style>
              body { font-family: Arial, sans-serif; background: #f6f7fb; color: #222; margin: 0; padding: 20px; }
              .container { max-width: 700px; margin: 0 auto; background: #fff; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,0.06); overflow: hidden; }
              .header { background: linear-gradient(135deg, #ea9836, #f0b55a); padding: 18px 20px; color: #fff; text-align: center; }
              .header h1 { margin: 0; font-size: 18px; }
              .content { padding: 18px 20px; }
              .summary { background: #f8f9fb; padding: 12px; border-radius: 6px; white-space: pre-wrap; }
              .meta { margin-top: 12px; color: #666; font-size: 13px; }
              .button { display: inline-block; padding: 12px 30px; background: #ea9836; color: white; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 15px; }
              .url-box { background: #f8f9fa; padding: 12px; border-radius: 6px; margin: 12px 0; word-break: break-all; font-family: monospace; font-size: 14px; border: 1px solid #eee; }
              .warning { background: #fff7e6; border: 1px solid #ffe7c7; padding: 12px; border-radius: 6px; margin: 12px 0; color: #7a5b2b; }
              .footer { padding: 12px 20px; background: #fafafa; font-size: 12px; color: #777; }
              .text-center { text-align: center; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header"><h1>إعادة تعيين كلمة المرور</h1></div>
              <div class="content">
                <p>مرحباً،</p>
                <p>لقد تلقينا طلباً لإعادة تعيين كلمة المرور لحسابك في <strong style="color:#ea9836">Junto</strong>.</p>
                <p class="text-center"><a href="${resetUrl}" class="button">إعادة تعيين كلمة المرور</a></p>
                <p>أو انسخ الرابط التالي والصقه في متصفحك:</p>
                <div class="url-box">${resetUrl}</div>
                <div class="warning"><strong>ملاحظة:</strong> الرابط صالح لمدة ساعة واحدة فقط. إذا لم تطلب ذلك، يمكنك تجاهل هذا البريد.</div>
                <p style="margin-top:12px">مع أطيب التحيات،<br/>فريق <strong>Junto</strong></p>
              </div>
              <div class="footer">هذا البريد مُرسل تلقائياً من نظام Junto</div>
            </div>
          </body>
        </html>`,
    },
  };

  const content = emailContent[language] || emailContent.ar;

  try {
    await sendEmail(email, content.subject, content.html, attachments);
    return true;
  } catch (error) {
    // If sending failed and attachments were present, retry without attachments
    if (attachments && Array.isArray(attachments) && attachments.length > 0) {
      try {
        await sendEmail(email, content.subject, content.html, []);
        return true;
      } catch (retryError) {
        console.error(
          "EmailService: retry without attachments failed",
          retryError,
        );
        throw retryError;
      }
    }
    console.error("EmailService: sendPasswordReset failed", error);
    throw error;
  }
};

// دالة للتحقق من إعدادات البريد الإلكتروني
const verifyEmailConfig = async () => {
  if (!transporter) return false;
  try {
    const info = await transporter.verify();
    return !!info;
  } catch (err) {
    console.error("EmailService: verifyEmailConfig failed", err && err.message);
    return false;
  }
};

// sendSummary: non-throwing wrapper used by background summary service
const sendSummary = async (email, subject, html, attachments = []) => {
  try {
    await sendEmail(email, subject, html, attachments);
    return true;
  } catch (err) {
    console.warn("EmailService: sendSummary failed", err && err.message);
    // Do not rethrow — summary sending should not block other flows
    return false;
  }
};

// تصدير جميع الدوال
export default {
  sendEmail,
  sendPasswordReset,
  sendAccountConfirmation,
  verifyEmailConfig,
  sendSummary,
};
