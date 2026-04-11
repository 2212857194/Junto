// const asyncHandler = require("express-async-handler");
// const { validationResult } = require("express-validator");

// // استيراد النماذج الديناميكية
// const getModel = (modelName) => {
//   try {
//     return require(`../models/${modelName}`);
//   } catch (error) {
//     throw new Error(`Model ${modelName} not found`);
//   }
// };

// // التحقق من صلاحيات الأدمن
// const checkAdminPermissions = (req, res, next) => {
//   if (!req.user || req.user.role !== "admin") {
//     return res.status(403).json({
//       success: false,
//       message: "غير مصرح بالوصول",
//     });
//   }
//   next();
// };

// // الحصول على قائمة البيانات
// exports.getList = asyncHandler(async (req, res) => {
//   const { model, page = 1, limit = 10, filters = {}, sort = {} } = req.body;

//   try {
//     const Model = getModel(model);

//     // بناء الاستعلام
//     let query = {};

//     // تطبيق الفلاتر
//     if (filters.status) {
//       query.status = filters.status;
//     }

//     if (filters.search) {
//       query.$or = [
//         { email: { $regex: filters.search, $options: "i" } },
//         { name: { $regex: filters.search, $options: "i" } },
//       ];
//     }

//     // الحصول على إجمالي البيانات
//     const total = await Model.countDocuments(query);

//     // بناء خيارات الترتيب
//     const sortOptions = {};
//     if (sort.column && sort.direction) {
//       sortOptions[sort.column] = sort.direction === "asc" ? 1 : -1;
//     } else {
//       sortOptions.createdAt = -1; // افتراضي: الأحدث أولاً
//     }

//     // الحصول على البيانات مع الترحيل
//     const data = await Model.find(query)
//       .sort(sortOptions)
//       .skip((page - 1) * limit)
//       .limit(parseInt(limit))
//       .select("-password -__v"); // استبعاد الحقول الحساسة

//     res.json({
//       success: true,
//       data,
//       total,
//       page: parseInt(page),
//       pages: Math.ceil(total / limit),
//       limit: parseInt(limit),
//     });
//   } catch (error) {
//     console.error("Error in getList:", error);
//     res.status(500).json({
//       success: false,
//       message: "حدث خطأ في الخادم",
//       error: process.env.NODE_ENV === "development" ? error.message : undefined,
//     });
//   }
// });

// // الحصول على إحصائيات
// exports.getStats = asyncHandler(async (req, res) => {
//   try {
//     // استيراد النماذج
//     const User = require("../models/User");
//     const Room = require("../models/Room");

//     // إحصائيات المستخدمين
//     const usersCount = await User.countDocuments();
//     const activeUsersCount = await User.countDocuments({ isActive: true });

//     // إحصائيات الغرف
//     const roomsCount = await Room.countDocuments();
//     const activeRoomsCount = await Room.countDocuments({ status: "active" });

//     // حساب النسب المئوية للتغير
//     const today = new Date();
//     const yesterday = new Date(today);
//     yesterday.setDate(yesterday.getDate() - 1);

//     const usersToday = await User.countDocuments({
//       createdAt: { $gte: today.setHours(0, 0, 0, 0) },
//     });

//     const usersYesterday = await User.countDocuments({
//       createdAt: {
//         $gte: yesterday.setHours(0, 0, 0, 0),
//         $lt: today.setHours(0, 0, 0, 0),
//       },
//     });

//     const usersTrend =
//       usersYesterday > 0
//         ? (((usersToday - usersYesterday) / usersYesterday) * 100).toFixed(1)
//         : 100;

//     // إحصائيات التخزين (افتراضية - يمكن دمجها مع Tebi Storage)
//     const storageUsed = 0; // سيتم ملؤها من خدمة Tebi
//     const storageLimit = 1073741824; // 1GB
//     const storagePercent = ((storageUsed / storageLimit) * 100).toFixed(1);

//     res.json({
//       success: true,
//       usersCount,
//       activeUsersCount,
//       roomsCount,
//       activeRoomsCount,
//       usersTrend: parseFloat(usersTrend),
//       roomsTrend: 5.2, // قيمة افتراضية
//       storageUsed,
//       storagePercent: parseFloat(storagePercent),
//       activeSessions: 42,
//       sessionsTrend: 3,
//     });
//   } catch (error) {
//     console.error("Error in getStats:", error);
//     res.status(500).json({
//       success: false,
//       message: "حدث خطأ في الخادم",
//     });
//   }
// });

// // إنشاء عنصر جديد
// exports.createItem = asyncHandler(async (req, res) => {
//   const { model } = req.params;
//   const data = req.body;

//   try {
//     const Model = getModel(model);

//     // التحقق من البيانات
//     const errors = validationResult(req);
//     if (!errors.isEmpty()) {
//       return res.status(400).json({
//         success: false,
//         errors: errors.array(),
//       });
//     }

//     // إنشاء العنصر
//     const item = new Model(data);
//     await item.save();

//     res.status(201).json({
//       success: true,
//       message: "تم الإنشاء بنجاح",
//       data: item,
//       id: item._id,
//     });
//   } catch (error) {
//     console.error("Error in createItem:", error);
//     res.status(500).json({
//       success: false,
//       message: "حدث خطأ في الخادم",
//       error: error.message,
//     });
//   }
// });

// // تحديث عنصر
// exports.updateItem = asyncHandler(async (req, res) => {
//   const { model, id } = req.params;
//   const data = req.body;

//   try {
//     const Model = getModel(model);

//     // التحقق من البيانات
//     const errors = validationResult(req);
//     if (!errors.isEmpty()) {
//       return res.status(400).json({
//         success: false,
//         errors: errors.array(),
//       });
//     }

//     // تحديث العنصر
//     const item = await Model.findByIdAndUpdate(
//       id,
//       { $set: data },
//       { new: true, runValidators: true }
//     );

//     if (!item) {
//       return res.status(404).json({
//         success: false,
//         message: "العنصر غير موجود",
//       });
//     }

//     res.json({
//       success: true,
//       message: "تم التحديث بنجاح",
//       data: item,
//     });
//   } catch (error) {
//     console.error("Error in updateItem:", error);
//     res.status(500).json({
//       success: false,
//       message: "حدث خطأ في الخادم",
//       error: error.message,
//     });
//   }
// });

// // حذف عنصر
// exports.deleteItem = asyncHandler(async (req, res) => {
//   const { model, id } = req.params;

//   try {
//     const Model = getModel(model);

//     const item = await Model.findByIdAndDelete(id);

//     if (!item) {
//       return res.status(404).json({
//         success: false,
//         message: "العنصر غير موجود",
//       });
//     }

//     res.json({
//       success: true,
//       message: "تم الحذف بنجاح",
//     });
//   } catch (error) {
//     console.error("Error in deleteItem:", error);
//     res.status(500).json({
//       success: false,
//       message: "حدث خطأ في الخادم",
//       error: error.message,
//     });
//   }
// });

// // الحصول على عنصر محدد
// exports.getItem = asyncHandler(async (req, res) => {
//   const { model, id } = req.params;

//   try {
//     const Model = getModel(model);

//     const item = await Model.findById(id).select("-password -__v");

//     if (!item) {
//       return res.status(404).json({
//         success: false,
//         message: "العنصر غير موجود",
//       });
//     }

//     res.json({
//       success: true,
//       data: item,
//     });
//   } catch (error) {
//     console.error("Error in getItem:", error);
//     res.status(500).json({
//       success: false,
//       message: "حدث خطأ في الخادم",
//     });
//   }
// });

// // تحليل البيانات بالذكاء الاصطناعي
// exports.analyzeWithAI = asyncHandler(async (req, res) => {
//   const { model, data, context } = req.body;

//   try {
//     // هنا يمكنك دمج شات بوت الذكاء الاصطناعي الموجود
//     // هذا تنفيذ بسيط للتوضيح

//     const analysis = {
//       summary: `تم تحليل ${data.length} عنصر من ${model}`,
//       insights: [
//         `إجمالي العناصر: ${data.length}`,
//         `آخر عنصر تم إضافته: ${
//           data[0]
//             ? new Date(data[0].createdAt).toLocaleDateString("ar-SA")
//             : "غير متوفر"
//         }`,
//         `عدد العناصر النشطة: ${
//           data.filter((item) => item.isActive !== false).length
//         }`,
//       ],
//       recommendations: [
//         "تفقد العناصر غير النشطة",
//         "راجع التحديثات الأخيرة",
//         "حافظ على نسخة احتياطية من البيانات",
//       ],
//     };

//     res.json({
//       success: true,
//       analysis,
//     });
//   } catch (error) {
//     console.error("Error in analyzeWithAI:", error);
//     res.status(500).json({
//       success: false,
//       message: "حدث خطأ في تحليل البيانات",
//     });
//   }
// });

// // Middleware للتحقق من الأدمن
// exports.requireAdmin = checkAdminPermissions;
// export default adminController;
