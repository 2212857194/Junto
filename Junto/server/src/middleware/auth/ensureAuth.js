const ensureAuthenticated = (req, res, next) => {
  if (req.isAuthenticated()) {
    return next();
  }
  req.flash("error", "الرجاء تسجيل الدخول أولاً.");
  res.redirect("/auth/login");
};

export default ensureAuthenticated;
