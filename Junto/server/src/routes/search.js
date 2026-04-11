// server/src/routes/search.js

import express from "express";
import SearchController from "../controllers/searchController.js";
import requireAuth from "../middleware/auth/requireAuth.js";

const router = express.Router();

// البحث الشامل
router.get("/global", requireAuth, SearchController.globalSearch);

// حذف عنصر واحد من سجل البحث (المخزن على الخادم) — يتطلب body { query }
router.delete("/history", requireAuth, SearchController.deleteHistory);
// مسح كامل سجل البحث للمستخدم
router.delete("/history/clear", requireAuth, SearchController.clearHistory);
// احضار سجل البحث الأخير للمستخدم
router.get("/history", requireAuth, SearchController.getHistory);

// البحث السريع في نوع محدد
router.get("/quick/:type", requireAuth, SearchController.quickSearch);

export default router;
