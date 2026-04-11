import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  pgEnum,
} from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const videoQualityPreferenceEnum = pgEnum("video_quality_preference", [
  "sd",
  "hd",
  "full_hd",
  "auto",
]);
export const fontSizeEnum = pgEnum("font_size", [
  "small",
  "medium",
  "large",
  "x-large",
]);

export const user_settings = pgTable("user_settings", {
  setting_id: uuid("setting_id").primaryKey().defaultRandom(),
  user_id: uuid("user_id")
    .references(() => auth_users.id)
    .unique(),
  language: text("language").default("ar"),
  theme: text("theme").default("light"),
  timezone: text("timezone").default("UTC"),
  default_mic: text("default_mic"),
  default_camera: text("default_camera"),
  auto_mute_on_join: boolean("auto_mute_on_join").default(false),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  video_quality_preference: videoQualityPreferenceEnum(
    "video_quality_preference"
  ).default("hd"),
  virtual_background_enabled: boolean("virtual_background_enabled").default(
    false
  ),
  virtual_background_url: text("virtual_background_url"),
  mirror_video: boolean("mirror_video").default(true),
  noise_cancellation_enabled: boolean("noise_cancellation_enabled").default(
    false
  ),
  notification_email: boolean("notification_email").default(true),
  notification_push: boolean("notification_push").default(true),
  notification_sound: boolean("notification_sound").default(true),
  default_layout_mode: text("default_layout_mode").default("grid"),
  default_speakers: text("default_speakers"),
  auto_adjust_mic_volume: boolean("auto_adjust_mic_volume").default(true),
  echo_cancellation: boolean("echo_cancellation").default(true),
  hd_video_enabled: boolean("hd_video_enabled").default(true),
  auto_video_off_on_join: boolean("auto_video_off_on_join").default(false),
  show_meeting_preview: boolean("show_meeting_preview").default(true),
  always_show_controls: boolean("always_show_controls").default(false),
  hardware_acceleration_enabled: boolean(
    "hardware_acceleration_enabled"
  ).default(true),
  font_size: fontSizeEnum("font_size").default("medium"),
  high_contrast_mode: boolean("high_contrast_mode").default(false),
  reduced_motion: boolean("reduced_motion").default(false),
  noise_cancellation: boolean("noise_cancellation").default(true),
  auto_gain_control: boolean("auto_gain_control").default(true),
  default_mic_enabled: boolean("default_mic_enabled").default(true),
  default_camera_enabled: boolean("default_camera_enabled").default(true),
});
