export const languageMiddleware = (req, res, next) => {
  // الأولوية: query parameter -> cookie -> accept-language header
  let lang = req.query.lang || req.cookies?.lang;

  // إذا كان هناك معلمة lang في query، استخدمها وحدث الكوكي
  if (req.query.lang && ["en", "ar"].includes(req.query.lang)) {
    lang = req.query.lang;
    // تحديث الكوكي فوراً
    res.cookie("lang", lang, {
      maxAge: 30 * 24 * 60 * 60 * 1000,
      httpOnly: true,
    });
  }

  // إذا لم تكن اللغة محددة، استخدم accept-language header
  if (!lang) {
    const acceptedLang = req.acceptsLanguages(["en", "ar"]);
    lang = acceptedLang || "en";
  }

  // التأكد من أن اللغة مدعومة
  if (!["en", "ar"].includes(lang)) {
    lang = "en";
  }

  // تعيين اللغة في request object
  req.lang = lang;

  // تعيين اللغة في response locals للاستخدام في الـ views
  res.locals.lang = lang;
  res.locals.currentLang = lang;
  res.locals.htmlLang = lang;
  res.locals.dir = lang === "ar" ? "rtl" : "ltr";
  next();
};

export default languageMiddleware;
