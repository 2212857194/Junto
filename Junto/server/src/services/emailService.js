import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});
const sendPasswordReset = async (email, resetUrl) => {
  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: email,
    subject: "Junto - طلب إعادة تعيين كلمة المرور",
    html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; direction: rtl;">
                <h2 style="color: #ea9836; text-align: center;">إعادة تعيين كلمة المرور</h2>
                <p>لقد طلبت إعادة تعيين كلمة المرور لحسابك في Junto.</p>
                <p>انقر على الرابط أدناه لإعادة تعيين كلمة المرور:</p>
                <div style="text-align: center; margin: 20px 0;">
                    <a href="${resetUrl}" style="background-color: #ea9836; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">
                        إعادة تعيين كلمة المرور
                    </a>
                </div>
                <p>هذا الرابط سينتهي خلال ساعة واحدة.</p>
                <p>إذا لم تطلب هذا الإجراء، يرجى تجاهل هذا البريد.</p>
                <hr>
                <p style="color: #666; font-size: 12px; text-align: center;">
                    Junto Team
                </p>
            </div>
        `,
  };

  try {
    await transporter.sendMail(mailOptions);
  } catch (error) {
    console.error("Error sending password reset email:", error);
    throw error;
  }
};

// تصدير كـ default
export default { sendPasswordReset };
