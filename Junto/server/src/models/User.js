import { supabase } from "../config/database.js";
import bcrypt from "bcryptjs";

class User {
  // البحث بالمستخدم بالبريد الإلكتروني
  static async findByEmail(email) {
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("email", email)
      .single();

    if (error) return null;

    // إعادة هيكلة البيانات لتتوافق مع توقعات Passport
    return {
      ...data,
      user_metadata: {
        role: data.role || "user", // استخدام role مباشرة من الجدول
      },
    };
  }

  // البحث بالمستخدم بالمعرف
  static async findById(id) {
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("id", id)
      .single();

    if (error) return null;

    return {
      ...data,
      user_metadata: {
        role: data.role || "user",
      },
    };
  }

  // إنشاء مستخدم جديد - إصلاح هنا
  static async create(userData) {
    const hashedPassword = userData.password
      ? await bcrypt.hash(userData.password, 12)
      : null;

    // استخدام role مباشرة بدلاً من user_metadata
    const userToCreate = {
      name: userData.name,
      email: userData.email,
      password: hashedPassword,
      role: userData.role || "user", // استخدام role مباشرة
      created_at: new Date(),
      updated_at: new Date(),
    };

    const { data, error } = await supabase
      .from("users")
      .insert([userToCreate])
      .select()
      .single();

    if (error) throw error;

    // إعادة هيكلة البيانات المرتجعة
    return {
      ...data,
      user_metadata: {
        role: data.role || "user",
      },
    };
  }

  // التحقق من كلمة المرور
  static async verifyPassword(password, hashedPassword) {
    return await bcrypt.compare(password, hashedPassword);
  }

  // تحديث آخر دخول
  static async updateLastLogin(userId) {
    await supabase
      .from("users")
      .update({ last_login: new Date() })
      .eq("id", userId);
  }

  // تحديث بيانات المصادقة الاجتماعية
  static async updateSocialLogin(userId, socialData) {
    await supabase
      .from("users")
      .update({
        provider: socialData.provider,
        provider_id: socialData.provider_id,
        avatar: socialData.avatar,
        updated_at: new Date(),
      })
      .eq("id", userId);
  }
}

export default User;
