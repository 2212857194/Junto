// import express from "express";
// const router = express.Router();

// // Middleware
// import { ensureAdmin, verifyAdminToken } from "../middleware/auth/adminAuth.js";
// import adminController from "../controllers/adminController.js";

// // === مسارات الواجهة ===

// // لوحة التحكم الرئيسية
// router.get("/dashboard", ensureAdmin, (req, res) => {
//   res.render("pages/admin/admin-master", {
//     user: req.user,
//     title: "لوحة التحكم - الأدمن",
//     adminPageTemplate: "dashboard",
//     isAdmin: true,
//     pageConfig: {
//       model: "dashboard",
//       showStats: true,
//     },
//   });
// });

// // إدارة المستخدمين
// router.get("/users", ensureAdmin, (req, res) => {
//   res.render("pages/admin/admin-master", {
//     user: req.user,
//     title: "إدارة المستخدمين",
//     adminPageTemplate: "users/users",
//     isAdmin: true,
//     pageConfig: {
//       model: "users",
//       columns: [
//         { key: "user_id", label: "ID", sortable: true },
//         { key: "email", label: "البريد الإلكتروني", sortable: true },
//         { key: "full_name", label: "الاسم الكامل", sortable: true },
//         { key: "user_role", label: "الدور", sortable: true },
//         { key: "status", label: "الحالة", sortable: true },
//         { key: "created_at", label: "تاريخ الإنشاء", sortable: true },
//       ],
//       filters: [
//         {
//           key: "user_role",
//           label: "الدور",
//           type: "select",
//           options: [
//             { value: "user", label: "مستخدم" },
//             { value: "admin", label: "مدير" },
//             { value: "guest", label: "ضيف" },
//           ],
//         },
//         {
//           key: "status",
//           label: "الحالة",
//           type: "select",
//           options: [
//             { value: "active", label: "نشط" },
//             { value: "inactive", label: "غير نشط" },
//             { value: "banned", label: "محظور" },
//           ],
//         },
//       ],
//       actions: ["view", "edit", "delete"],
//       formFields: [
//         {
//           name: "email",
//           label: "البريد الإلكتروني",
//           type: "email",
//           required: true,
//         },
//         {
//           name: "full_name",
//           label: "الاسم الكامل",
//           type: "text",
//           required: true,
//         },
//         {
//           name: "user_role",
//           label: "الدور",
//           type: "select",
//           options: [
//             { value: "user", label: "مستخدم" },
//             { value: "admin", label: "مدير" },
//           ],
//           required: true,
//         },
//         {
//           name: "status",
//           label: "الحالة",
//           type: "select",
//           options: [
//             { value: "active", label: "نشط" },
//             { value: "inactive", label: "غير نشط" },
//           ],
//         },
//       ],
//       searchableColumns: ["email", "full_name", "phone_number"],
//     },
//   });
// });

// // إدارة الغرف
// router.get("/rooms", ensureAdmin, (req, res) => {
//   res.render("pages/admin/admin-master", {
//     user: req.user,
//     title: "إدارة الغرف والاجتماعات",
//     adminPageTemplate: "meetings/meetings",
//     isAdmin: true,
//     pageConfig: {
//       model: "rooms",
//       columns: [
//         { key: "room_id", label: "ID", sortable: true },
//         { key: "title", label: "عنوان الاجتماع", sortable: true },
//         { key: "room_type", label: "النوع", sortable: true },
//         {
//           key: "is_active",
//           label: "نشط",
//           sortable: true,
//           formatter: (val) =>
//             val
//               ? '<span class="badge badge-success">نعم</span>'
//               : '<span class="badge badge-danger">لا</span>',
//         },
//         { key: "created_by", label: "المُنشئ", sortable: true },
//         { key: "participant_count", label: "المشاركين", sortable: true },
//         { key: "created_at", label: "تاريخ الإنشاء", sortable: true },
//       ],
//       filters: [
//         {
//           key: "room_type",
//           label: "نوع الغرفة",
//           type: "select",
//           options: [
//             { value: "quick", label: "سريع" },
//             { value: "scheduled", label: "مجدول" },
//             { value: "personal", label: "شخصي" },
//           ],
//         },
//         {
//           key: "is_active",
//           label: "الحالة",
//           type: "select",
//           options: [
//             { value: "true", label: "نشط" },
//             { value: "false", label: "غير نشط" },
//           ],
//         },
//       ],
//       actions: [
//         "view",
//         "edit",
//         "delete",
//         {
//           type: "custom",
//           name: "end_meeting",
//           title: "إنهاء الاجتماع",
//           icon: "fas fa-stop-circle",
//           class: "end-btn",
//           onclick: `adminEngine.endMeeting('{id}')`,
//         },
//       ],
//       searchableColumns: ["title", "slug", "description"],
//     },
//   });
// });

// // إدارة مساحات العمل
// router.get("/workspaces", ensureAdmin, (req, res) => {
//   res.render("pages/admin/admin-master", {
//     user: req.user,
//     title: "إدارة مساحات العمل",
//     adminPageTemplate: "workspaces/workspaces",
//     isAdmin: true,
//     pageConfig: {
//       model: "workspaces",
//       columns: [
//         { key: "workspace_id", label: "ID", sortable: true },
//         { key: "name", label: "الاسم", sortable: true },
//         { key: "type", label: "النوع", sortable: true },
//         { key: "access_mode", label: "الخصوصية", sortable: true },
//         { key: "total_members", label: "الأعضاء", sortable: true },
//         { key: "total_meetings", label: "الاجتماعات", sortable: true },
//         { key: "created_at", label: "تاريخ الإنشاء", sortable: true },
//       ],
//       filters: [
//         {
//           key: "type",
//           label: "النوع",
//           type: "select",
//           options: [
//             { value: "meeting", label: "اجتماعات" },
//             { value: "education", label: "تعليمي" },
//             { value: "team", label: "فريق" },
//           ],
//         },
//         {
//           key: "access_mode",
//           label: "الخصوصية",
//           type: "select",
//           options: [
//             { value: "public", label: "عام" },
//             { value: "private", label: "خاص" },
//             { value: "password_protected", label: "محمي بكلمة مرور" },
//           ],
//         },
//       ],
//       actions: ["view", "edit", "delete"],
//       searchableColumns: ["name", "description"],
//     },
//   });
// });

// // التقارير والإحصائيات
// router.get("/analytics", ensureAdmin, (req, res) => {
//   res.render("pages/admin/admin-master", {
//     user: req.user,
//     title: "التقارير والإحصائيات",
//     adminPageTemplate: "analytics",
//     isAdmin: true,
//   });
// });

// // سجل النشاط
// router.get("/activity", ensureAdmin, (req, res) => {
//   res.render("pages/admin/admin-master", {
//     user: req.user,
//     title: "سجل النشاط",
//     adminPageTemplate: "activity",
//     isAdmin: true,
//     pageConfig: {
//       model: "audit_logs",
//       columns: [
//         { key: "log_id", label: "ID" },
//         { key: "action_type", label: "نوع الإجراء" },
//         { key: "resource_type", label: "المورد" },
//         { key: "user_id", label: "المستخدم" },
//         { key: "ip_address", label: "عنوان IP" },
//         { key: "created_at", label: "التاريخ والوقت" },
//       ],
//       filters: [
//         {
//           key: "action_type",
//           label: "نوع الإجراء",
//           type: "select",
//           options: [
//             { value: "CREATE", label: "إنشاء" },
//             { value: "UPDATE", label: "تحديث" },
//             { value: "DELETE", label: "حذف" },
//             { value: "LOGIN", label: "تسجيل دخول" },
//           ],
//         },
//       ],
//     },
//   });
// });

// // إعدادات النظام
// router.get("/settings", ensureAdmin, (req, res) => {
//   res.render("pages/admin/admin-master", {
//     user: req.user,
//     title: "إعدادات النظام",
//     adminPageTemplate: "settings",
//     isAdmin: true,
//   });
// });

// === Active admin views (lightweight) ===
import express from "express";
import requireAuth from "../middleware/auth/requireAuth.js";
import AdminUsersRepository from "../infra/drizzle/repositories/AdminUsersRepository.js";

const router = express.Router();

async function ensureAdminView(req, res, next) {
  try {
    await requireAuth(req, res, () => {});
  } catch (e) {}

  if (!req.user || !req.user.id) {
    req.flash("error", "يرجى تسجيل الدخول");
    return res.redirect("/auth/login?redirect=/admin-dashboard");
  }

  const admins = await AdminUsersRepository.findByUserId(req.user.id);
  if (!admins || admins.length === 0) {
    req.flash("error", "ليس لديك صلاحية الوصول لوحة الأدمن");
    return res.redirect("/user-dashboard");
  }

  res.locals.adminUser = admins[0].user || null;
  res.locals.isAdmin = true;
  next();
}

// Dashboard (served at /admin-dashboard)
router.get("/", ensureAdminView, (req, res) => {
  res.render("pages/admin/admin-master", {
    user: req.user,
    adminUser: res.locals.adminUser,
    title: "لوحة التحكم - الأدمن",
    adminPageTemplate: "dashboard",
    isAdmin: true,
    currentPage: "dashboard",
    pageConfig: {
      model: "dashboard",
      showStats: true,
    },
  });
});

// AI settings (minimal UI)
router.get("/ai", ensureAdminView, (req, res) => {
  res.render("pages/admin/admin-master", {
    user: req.user,
    adminUser: res.locals.adminUser,
    title: "إعدادات الذكاء الاصطناعي",
    adminPageTemplate: "ai/ai-settings",
    isAdmin: true,
    currentPage: "ai",
    pageConfig: {
      model: "ai_settings",
    },
  });
});

// Integrations
router.get("/integrations", ensureAdminView, (req, res) => {
  res.render("pages/admin/admin-master", {
    user: req.user,
    adminUser: res.locals.adminUser,
    title: "التكاملات",
    adminPageTemplate: "integrations",
    isAdmin: true,
    currentPage: "integrations",
    pageConfig: {
      model: "integrations",
    },
  });
});

// Analytics
router.get("/analytics", ensureAdminView, (req, res) => {
  res.render("pages/admin/admin-master", {
    user: req.user,
    adminUser: res.locals.adminUser,
    title: "التحليلات",
    adminPageTemplate: "analytics",
    isAdmin: true,
    currentPage: "analytics",
    pageConfig: {
      model: "analytics",
    },
  });
});

// Activity (audit logs)
router.get("/activity", ensureAdminView, (req, res) => {
  res.render("pages/admin/admin-master", {
    user: req.user,
    adminUser: res.locals.adminUser,
    title: "سجل النشاط",
    adminPageTemplate: "activity",
    isAdmin: true,
    currentPage: "activity",
    pageConfig: {
      model: "audit_logs",
      columns: [
        { key: "log_id", label: "ID" },
        { key: "action_type", label: "نوع الإجراء" },
        { key: "resource_type", label: "المورد" },
        { key: "user_id", label: "المستخدم" },
        { key: "ip_address", label: "عنوان IP" },
        { key: "created_at", label: "التاريخ والوقت" },
      ],
    },
  });
});

// Users page
router.get("/users", ensureAdminView, (req, res) => {
  res.render("pages/admin/admin-master", {
    user: req.user,
    adminUser: res.locals.adminUser,
    title: "إدارة المستخدمين",
    adminPageTemplate: "users/users",
    isAdmin: true,
    currentPage: "users",
    pageConfig: {
      model: "users",
      columns: [
        { key: "id", label: "ID", sortable: true },
        { key: "email", label: "البريد الإلكتروني", sortable: true },
        { key: "name", label: "الاسم", sortable: true },
        { key: "role", label: "الدور", sortable: true },
        { key: "banned_until", label: "محظور حتى", sortable: true },
        { key: "created_at", label: "تاريخ الإنشاء", sortable: true },
      ],
      filters: [
        {
          key: "role",
          label: "الدور",
          type: "select",
          options: [
            { value: "user", label: "مستخدم" },
            { value: "admin", label: "مدير" },
          ],
        },
        {
          key: "status",
          label: "الحالة",
          type: "select",
          options: [
            { value: "active", label: "نشط" },
            { value: "banned", label: "محظور" },
            { value: "deleted", label: "محذوف" },
          ],
        },
      ],
      actions: [
        "view",
        "edit",
        "delete",
        {
          type: "custom",
          name: "sessions",
          title: "الجلسات",
          icon: "fas fa-user-clock",
          class: "sessions-btn",
          onclick: "adminEngine.openSessions('{id}')",
        },
        {
          type: "custom",
          name: "ban",
          title: "حظر",
          icon: "fas fa-user-slash",
          class: "ban-btn",
          onclick: "adminEngine.openBan('{id}')",
        },
        {
          type: "custom",
          name: "reset",
          title: "إعادة كلمة المرور",
          icon: "fas fa-key",
          class: "reset-btn",
          onclick: "adminEngine.openReset('{id}')",
        },
      ],
      searchableColumns: ["email", "name", "phone"],
    },
  });
});

// Roles page
router.get("/roles", ensureAdminView, (req, res) => {
  res.render("pages/admin/admin-master", {
    user: req.user,
    adminUser: res.locals.adminUser,
    title: "إدارة الأدوار",
    adminPageTemplate: "users/roles",
    isAdmin: true,
    currentPage: "roles",
    pageConfig: {
      model: "roles",
      columns: [
        { key: "id", label: "ID", sortable: true },
        { key: "name", label: "الاسم", sortable: true },
        { key: "description", label: "الوصف", sortable: false },
        { key: "is_active", label: "نشط", sortable: true },
        { key: "created_at", label: "تاريخ الإنشاء", sortable: true },
      ],
      actions: [
        "view",
        "edit",
        "delete",
        {
          type: "custom",
          name: "assign",
          title: "تعيين",
          icon: "fas fa-user-plus",
          class: "assign-btn",
          onclick: "adminEngine.openAssign('{id}')",
        },
      ],
      searchableColumns: ["name", "description"],
    },
  });
});

// Rooms page
router.get("/rooms", ensureAdminView, (req, res) => {
  res.render("pages/admin/admin-master", {
    user: req.user,
    adminUser: res.locals.adminUser,
    title: "إدارة الغرف",
    adminPageTemplate: "rooms",
    isAdmin: true,
    currentPage: "rooms",
    pageConfig: {
      model: "rooms",
    },
  });
});

// Storage page
router.get("/storage", ensureAdminView, (req, res) => {
  res.render("pages/admin/admin-master", {
    user: req.user,
    adminUser: res.locals.adminUser,
    title: "التخزين",
    adminPageTemplate: "storage",
    isAdmin: true,
    currentPage: "storage",
    pageConfig: {
      model: "storage",
    },
  });
});

// Workspaces page (admin)
router.get("/workspaces", ensureAdminView, (req, res) => {
  res.render("pages/admin/admin-master", {
    user: req.user,
    adminUser: res.locals.adminUser,
    title: "إدارة مساحات العمل",
    adminPageTemplate: "workspaces/workspaces",
    isAdmin: true,
    currentPage: "workspaces",
    pageConfig: {
      model: "workspaces",
      columns: [
        { key: "workspace_id", label: "ID", sortable: true },
        { key: "name", label: "الاسم", sortable: true },
        { key: "type", label: "النوع", sortable: true },
        { key: "access_mode", label: "الخصوصية", sortable: true },
        { key: "total_members", label: "الأعضاء", sortable: true },
        { key: "total_meetings", label: "الاجتماعات", sortable: true },
        { key: "created_at", label: "تاريخ الإنشاء", sortable: true },
      ],
      searchableColumns: ["name", "description"],
    },
  });
});

// Settings page
router.get("/settings", ensureAdminView, (req, res) => {
  res.render("pages/admin/admin-master", {
    user: req.user,
    adminUser: res.locals.adminUser,
    title: "الإعدادات",
    adminPageTemplate: "settings",
    isAdmin: true,
    currentPage: "settings",
    pageConfig: {
      model: "system_settings",
    },
  });
});

export default router;
// // === واجهات برمجة التطبيقات (API) ===

// // الحصول على البيانات
// router.post("/api/:model/list", verifyAdminToken, adminController.getList);

// // الإحصائيات
// router.get("/api/stats", verifyAdminToken, adminController.getStats);

// // CRUD عمليات
// router.post("/api/:model", verifyAdminToken, adminController.createItem);
// router.put("/api/:model/:id", verifyAdminToken, adminController.updateItem);
// router.delete("/api/:model/:id", verifyAdminToken, adminController.deleteItem);
// router.get("/api/:model/:id", verifyAdminToken, adminController.getItem);

// // التصدير
// router.post("/api/:model/export", verifyAdminToken, adminController.exportData);

// // تحليل الذكاء الاصطناعي
// router.post("/api/ai/analyze", verifyAdminToken, adminController.analyzeWithAI);

// // سجل النشاط
// router.get(
//   "/api/activity/logs",
//   verifyAdminToken,
//   adminController.getActivityLogs
// );

// // إدارة النظام
// router.post(
//   "/api/system/manage",
//   verifyAdminToken,
//   adminController.systemManagement
// );

// // إدارة الملفات
// router.get("/api/files", verifyAdminToken, async (req, res) => {
//   try {
//     const files = await repositories.WorkspaceFilesRepository.findMany({
//       limit: 100,
//       orderBy: { created_at: "desc" },
//     });

//     res.json({
//       success: true,
//       data: files,
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: "حدث خطأ في جلب الملفات",
//     });
//   }
// });

// // حذف ملف
// router.delete("/api/files/:id", verifyAdminToken, async (req, res) => {
//   try {
//     await repositories.WorkspaceFilesRepository.delete(req.params.id);
//     res.json({
//       success: true,
//       message: "تم حذف الملف",
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: "حدث خطأ في حذف الملف",
//     });
//   }
// });

// // إدارة البلاغات
// router.get("/api/reports", verifyAdminToken, async (req, res) => {
//   try {
//     const reports = await repositories.AbuseReportsRepository.findMany({
//       where: { status: "pending" },
//       orderBy: { created_at: "desc" },
//     });

//     res.json({
//       success: true,
//       data: reports,
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: "حدث خطأ في جلب البلاغات",
//     });
//   }
// });

// // معالجة بلاغ
// router.post("/api/reports/:id/resolve", verifyAdminToken, async (req, res) => {
//   try {
//     await repositories.AbuseReportsRepository.update(req.params.id, {
//       status: "resolved",
//       resolved_by: req.user.id,
//       resolved_at: new Date(),
//       admin_notes: req.body.notes,
//     });

//     res.json({
//       success: true,
//       message: "تم معالجة البلاغ",
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: "حدث خطأ في معالجة البلاغ",
//     });
//   }
// });

// // تصدير التقرير
// export default router;
