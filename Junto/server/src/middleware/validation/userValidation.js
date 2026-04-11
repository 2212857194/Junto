import { body, validationResult } from "express-validator";

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) {
    return next();
  }
  const extractedErrors = [];
  errors.array().map((err) => extractedErrors.push({ [err.param]: err.msg }));

  const msg = extractedErrors;
  if (req.accepts("html")) {
    return res.status(400).render("pages/errors/400", { user: req.user, message: msg });
  }
  return res.status(422).json({ errors: extractedErrors });
};

export const updateProfileValidation = [
  body("full_name")
    .optional()
    .isLength({ min: 3 })
    .withMessage("الاسم الكامل يجب أن يحتوي على 3 أحرف على الأقل."),
  body("job_title")
    .optional()
    .isLength({ max: 100 })
    .withMessage("المنصب الوظيفي طويل جداً."),
  body("bio")
    .optional()
    .isLength({ max: 500 })
    .withMessage("السيرة الذاتية طويلة جداً."),
  validate,
];

export const updateSettingsValidation = [
  body("language")
    .optional()
    .isIn(["ar", "en"])
    .withMessage("اللغة غير صالحة."),
  body("theme")
    .optional()
    .isIn(["light", "dark"])
    .withMessage("السمة غير صالحة."),
  // يمكن إضافة المزيد من التحقق للحقول الأخرى
  validate,
];
