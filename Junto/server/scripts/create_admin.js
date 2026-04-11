"use strict";
// 1. استيراد dotenv وتفعيله في أعلى الملف
import "dotenv/config";
import bcrypt from "bcryptjs";
import AuthUsersRepository from "../src/infra/drizzle/repositories/AuthUsersRepository.js";
import AuthCredentialsRepository from "../src/infra/drizzle/repositories/AuthCredentialsRepository.js";
import AdminUsersRepository from "../src/infra/drizzle/repositories/AdminUsersRepository.js";

async function run() {
  try {
    const email = process.env.ADMIN_EMAIL || "admin@example.com";
    const password = process.env.ADMIN_PASSWORD || "Admin@12345";
    const name = process.env.ADMIN_NAME || "Administrator";

    console.log(`Creating admin user ${email}`);

    // التأكد من أن متغير البيئة الخاص بقاعدة البيانات متاح
    if (!process.env.DATABASE_URL && !process.env.PG_CONNECTION_STRING) {
      throw new Error(
        "DATABASE_URL or PG_CONNECTION_STRING is missing in .env file"
      );
    }

    // 1. Create auth user
    const existing = await AuthUsersRepository.findByEmail(email);
    if (existing) {
      console.log("User already exists:", existing.id);
      // ensure admin record exists
      const admins = await AdminUsersRepository.findByUserId(existing.id);
      if (admins && admins.length) {
        console.log("Admin record already present.");
        process.exit(0);
      }
      // create admin record
      const admin = await AdminUsersRepository.create({
        user_id: existing.id,
        role: "admin",
        permissions: [
          "view_users",
          "edit_users",
          "delete_users",
          "ban_users",
          "system_settings",
          "view_logs",
          "manage_ai",
        ],
      });
      console.log("Created admin record for existing user:", admin.admin_id);
      process.exit(0);
    }

    const user = await AuthUsersRepository.create({
      email,
      name,
      role: "admin",
    });

    const hashed = await bcrypt.hash(password, 10);
    await AuthCredentialsRepository.create({
      user_id: user.id,
      password_hash: hashed,
    });

    const admin = await AdminUsersRepository.create({
      user_id: user.id,
      role: "admin",
      permissions: [
        "view_users",
        "edit_users",
        "delete_users",
        "ban_users",
        "system_settings",
        "view_logs",
        "manage_ai",
      ],
    });

    console.log("Admin user created:", {
      user: user.id,
      admin: admin.admin_id,
    });
    console.log("Email:", email);
    console.log("Password:", password);
    process.exit(0);
  } catch (err) {
    console.error("Failed to create admin:", err);
    process.exit(1);
  }
}

run();
