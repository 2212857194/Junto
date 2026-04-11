import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  jsonb,
  numeric,
  pgEnum,
} from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";
import { workspaces } from "./workspaces.js";
import { chats } from "./chats.js";
import { media_policies } from "./media_policies.js";

export const roomTypeEnum = pgEnum("room_type", [
  "quick",
  "scheduled",
  "personal",
]);
export const layoutModeEnum = pgEnum("layout_mode", [
  "grid",
  "speaker",
  "gallery",
]);
export const accessModeEnum = pgEnum("access_mode", [
  "open",
  "restricted",
  "approval_required",
]);
export const meetingTypeEnum = pgEnum("meeting_type", ["online", "in-person"]);
export const videoQualityEnum = pgEnum("video_quality", [
  "low",
  "medium",
  "high",
  "hd",
]);

export const rooms = pgTable("rooms", {
  room_id: uuid("room_id").primaryKey().defaultRandom(),
  created_by: uuid("created_by").references(() => auth_users.id),
  title: text("title"),
  room_type: roomTypeEnum("room_type").default("quick"),
  is_active: boolean("is_active").default(true),
  is_public: boolean("is_public").default(true),
  max_participants: integer("max_participants").default(100),
  start_time: timestamp("start_time", { withTimezone: true }),
  end_time: timestamp("end_time", { withTimezone: true }),
  video_quality: videoQualityEnum("video_quality").default("medium"),
  require_passcode: boolean("require_passcode").default(false),
  enable_recording: boolean("enable_recording").default(false),
  // Enable AI features by default for new rooms (transcription / summarization etc.)
  enable_ai_features: boolean("enable_ai_features").default(true),
  enable_chat: boolean("enable_chat").default(true),
  enable_whiteboard: boolean("enable_whiteboard").default(true),
  avg_session_rating: numeric("avg_session_rating", { precision: 3, scale: 2 }),
  total_feedback_count: integer("total_feedback_count").default(0),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  layout_mode: layoutModeEnum("layout_mode").default("grid"),
  is_personal_room: boolean("is_personal_room").default(false),
  meeting_type: meetingTypeEnum("meeting_type").default("online"),
  physical_location: text("physical_location"),
  access_mode: accessModeEnum("access_mode").default("open"),
  lock_after_start: boolean("lock_after_start").default(false),
  qr_code_url: text("qr_code_url"),
  has_agenda: boolean("has_agenda").default(false),
  agenda_data: jsonb("agenda_data"),
  recurrence_pattern: text("recurrence_pattern"),
  recurrence_end_date: timestamp("recurrence_end_date", { withTimezone: true }),
  calendar_event_id: text("calendar_event_id"),
  reminder_settings: jsonb("reminder_settings"),
  current_recording_status: text("current_recording_status"),
  host_video_on_join: boolean("host_video_on_join").default(true),
  participant_video_on_join: boolean("participant_video_on_join").default(true),
  workspace_id: uuid("workspace_id").references(() => workspaces.workspace_id),
  invitation_tokens: jsonb("invitation_tokens").default([]),
  invited_emails: text("invited_emails").array(),
  auto_admit_invited: boolean("auto_admit_invited").default(true),
  auto_admit_workspace_members: boolean("auto_admit_workspace_members").default(
    true
  ),
  allow_external_guests: boolean("allow_external_guests").default(true),
  grace_period_seconds: integer("grace_period_seconds").default(60),
  scheduled_start_time: timestamp("scheduled_start_time", {
    withTimezone: true,
  }),
  scheduled_end_time: timestamp("scheduled_end_time", { withTimezone: true }),
  is_scheduled: boolean("is_scheduled").default(false),
  retention_policy: text("retention_policy").default("delete_after_end"),
  slug: text("slug"),
  chat_id: uuid("chat_id").references(() => chats.chat_id),
  last_activity_at: timestamp("last_activity_at", {
    withTimezone: true,
  }).defaultNow(),
  allow_only_invited: boolean("allow_only_invited").default(false),
  media_policy_id: uuid("media_policy_id").references(
    () => media_policies.policy_id
  ),
  default_mic_enabled: boolean("default_mic_enabled").default(true),
  default_camera_enabled: boolean("default_camera_enabled").default(true),
  host_can_override_media: boolean("host_can_override_media").default(true),
});
