const redirectBasedOnRole = (req, res, next) => {
  if (!req.isAuthenticated()) {
    return next();
  }

  // الحصول على الدور من قاعدة البيانات مباشرة إذا لزم الأمر
  const userRole = req.user.role || req.user.user_metadata?.role;

  if (userRole === "admin") {
    // إذا كان المسار الحالي ليس مسار الأدمن، قم بالتوجيه
    if (!req.path.startsWith("/admin")) {
      return res.redirect("/admin/dashboard");
    }
  } else {
    // إذا كان المستخدم عادي وحاول الوصول لمسار الأدمن
    if (req.path.startsWith("/admin")) {
      req.flash("error", "ليس لديك صلاحية الوصول لهذه الصفحة");
      return res.redirect("/home");
    }
  }

  next();
};

const ensureAdmin = (req, res, next) => {
  if (req.isAuthenticated()) {
    const userRole = req.user.role || req.user.user_metadata?.role;
    if (userRole === "admin") {
      return next();
    }
  }

  req.flash("error", "صلاحية الأدمن مطلوبة للوصول لهذه الصفحة");
  res.redirect("/home");
};

export { redirectBasedOnRole, ensureAdmin };
