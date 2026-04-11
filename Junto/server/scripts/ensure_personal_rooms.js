#!/usr/bin/env node
// Ensure every active user has a personal room and corresponding rooms entry.
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, "..", ".env") });

import AuthUsersRepository from "../src/infra/drizzle/repositories/AuthUsersRepository.js";
import { personalRoomController } from "../src/controllers/personalRoomController.js";

async function ensureAll() {
  console.log(
    "[ensure_personal_rooms] Starting... Will ensure each active user has a personal room.",
  );
  let page = 1;
  const limit = 100;
  while (true) {
    const users = await AuthUsersRepository.findActiveUsers({ page, limit });
    if (!users || users.length === 0) break;
    for (const u of users) {
      try {
        const meta = {
          username: u.name || u.email.split("@")[0],
          full_name: u.name,
          email: u.email,
        };
        const res = await personalRoomController.getOrCreatePersonalRoom(
          u.id,
          meta,
        );
        if (res && res.isNew)
          console.log(
            `[ensure_personal_rooms] Created personal room for user ${u.email}`,
          );
      } catch (e) {
        console.warn(
          `[ensure_personal_rooms] Failed for user ${u.email}:`,
          e?.message || e,
        );
      }
    }
    if (users.length < limit) break;
    page++;
  }
  console.log("[ensure_personal_rooms] Done");
  process.exit(0);
}

ensureAll().catch((e) => {
  console.error("[ensure_personal_rooms] Fatal error:", e?.message || e);
  process.exit(1);
});
