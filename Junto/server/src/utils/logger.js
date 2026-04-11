const winston = require("winston");
require("winston-daily-rotate-file");

// تعريف مستويات الأولوية
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
};

const logger = winston.createLogger({
  levels,
  format: winston.format.combine(
    winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
    winston.format.json()
  ),
  transports: [
    // حفظ الأخطاء فقط في ملف منفصل
    new winston.transports.DailyRotateFile({
      filename: "logs/error-%DATE%.log",
      level: "error",
      maxFiles: "14d", // يحتفظ بسجلات آخر 14 يوم فقط
    }),
    // حفظ كل شيء في ملف عام
    new winston.transports.DailyRotateFile({
      filename: "logs/combined-%DATE%.log",
      maxFiles: "14d",
    }),
  ],
});

// إذا كنت في وضع التطوير، اطبع في الكونسول بشكل ملون
if (process.env.NODE_ENV !== "production") {
  logger.add(
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      ),
    })
  );
}

module.exports = logger;
