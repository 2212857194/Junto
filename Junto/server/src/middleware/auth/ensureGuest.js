const ensureGuest = (req, res, next) => {
  if (req.isAuthenticated()) {
    req.flash("info", "أنت مسجل الدخول بالفعل");
    return res.redirect("/home");
  }
  next();
};

export default ensureGuest;
