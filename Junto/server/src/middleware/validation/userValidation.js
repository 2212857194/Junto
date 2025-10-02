const validateRegistration = (req, res, next) => {
  const { name, email, password, confirmPassword } = req.body;
  const errors = [];

  // Name validation
  if (!name || name.trim().length < 2) {
    errors.push("الاسم يجب أن يكون على الأقل حرفين");
  }

  // Email validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email)) {
    errors.push("البريد الإلكتروني غير صالح");
  }

  // Password validation
  if (!password || password.length < 6) {
    errors.push("كلمة المرور يجب أن تكون 6 أحرف على الأقل");
  }

  // Confirm password validation
  if (password !== confirmPassword) {
    errors.push("كلمات المرور غير متطابقة");
  }

  if (errors.length > 0) {
    req.flash("error", errors);
    return res.redirect("/auth/register");
  }

  next();
};

// Validation rules for login
const validateLogin = (req, res, next) => {
  const { email, password } = req.body;
  const errors = [];

  if (!email) {
    errors.push("البريد الإلكتروني مطلوب");
  }

  if (!password) {
    errors.push("كلمة المرور مطلوبة");
  }

  if (errors.length > 0) {
    req.flash("error", errors);
    return res.redirect("/auth/login");
  }

  next();
};

// Validation for forgot password
const validateForgotPassword = (req, res, next) => {
  const { email } = req.body;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!email || !emailRegex.test(email)) {
    req.flash("error", "البريد الإلكتروني غير صالح");
    return res.redirect("/auth/forgot-password");
  }

  next();
};

// Validation for reset password
const validateResetPassword = (req, res, next) => {
  const { password, confirmPassword } = req.body;
  const errors = [];

  if (!password || password.length < 6) {
    errors.push("كلمة المرور يجب أن تكون 6 أحرف على الأقل");
  }

  if (password !== confirmPassword) {
    errors.push("كلمات المرور غير متطابقة");
  }

  if (errors.length > 0) {
    req.flash("error", errors);
    return res.redirect(`/auth/reset-password/${req.params.token}`);
  }

  next();
};

export default {
  validateRegistration,
  validateLogin,
  validateForgotPassword,
  validateResetPassword,
};
