-- supabase database schema 

create table public.abuse_reports (
  report_id uuid not null default gen_random_uuid (),
  reporter_id uuid null,
  reported_user_id uuid null,
  room_id uuid null,
  report_type text not null,
  report_details text not null,
  status text null default 'pending'::text,
  priority text null default 'medium'::text,
  admin_notes text null,
  resolved_by uuid null,
  resolved_at timestamp with time zone null,
  created_at timestamp with time zone null default now(),
  constraint abuse_reports_pkey primary key (report_id),
  constraint abuse_reports_reported_user_id_fkey foreign KEY (reported_user_id) references auth.users (id) on delete set null,
  constraint abuse_reports_reporter_id_fkey foreign KEY (reporter_id) references auth.users (id) on delete CASCADE,
  constraint abuse_reports_resolved_by_fkey foreign KEY (resolved_by) references auth.users (id),
  constraint abuse_reports_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE
) TABLESPACE pg_default;

create table public.ai_settings (
  ai_setting_id uuid not null default gen_random_uuid (),
  workspace_id uuid null,
  languages_enabled jsonb null,
  summary_detail_level text null default 'short'::text,
  translation_enabled boolean null default false,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  auto_transcription_enabled boolean null default false,
  auto_summary_enabled boolean null default false,
  auto_agenda_enabled boolean null default false,
  detail_level text null default 'medium'::text,
  default_translation_language text null default 'ar'::text,
  realtime_translation_enabled boolean null default false,
  caption_language text null,
  constraint ai_settings_pkey primary key (ai_setting_id),
  constraint ai_settings_workspace_id_fkey foreign KEY (workspace_id) references workspaces (workspace_id) on delete CASCADE,
  constraint ai_settings_detail_level_check check (
    (
      detail_level = any (
        array['brief'::text, 'medium'::text, 'detailed'::text]
      )
    )
  )
) TABLESPACE pg_default;

create table public.ai_summaries (
  summary_id uuid not null default gen_random_uuid (),
  recording_id uuid null,
  summary_text text null,
  detail_level text null default 'short'::text,
  created_at timestamp with time zone null default now(),
  summary_type text null default 'auto'::text,
  decisions_made jsonb null,
  tasks_assigned jsonb null,
  questions_raised jsonb null,
  action_items jsonb null,
  export_format text null,
  key_topics text[] null,
  participants_summary jsonb null,
  constraint ai_summaries_pkey primary key (summary_id),
  constraint ai_summaries_recording_id_fkey foreign KEY (recording_id) references room_recordings (recording_id) on delete CASCADE,
  constraint ai_summaries_summary_type_check check (
    (
      summary_type = any (array['auto'::text, 'manual'::text])
    )
  )
) TABLESPACE pg_default;

create table public.ai_translations (
  translation_id uuid not null default gen_random_uuid (),
  room_id uuid null,
  user_id uuid null,
  source_lang text null,
  target_lang text null,
  original_text text null,
  translated_text text null,
  created_at timestamp with time zone null default now(),
  is_realtime boolean null default false,
  translation_quality numeric(3, 2) null,
  is_auto_generated boolean null default true,
  constraint ai_translations_pkey primary key (translation_id),
  constraint ai_translations_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE,
  constraint ai_translations_user_id_fkey foreign KEY (user_id) references auth.users (id)
) TABLESPACE pg_default;

create index IF not exists idx_ai_translations_realtime on public.ai_translations using btree (room_id, is_realtime) TABLESPACE pg_default
where
  (is_realtime = true);

  create table public.app_ratings (
  rating_id uuid not null default gen_random_uuid (),
  user_id uuid null,
  rating_value integer not null,
  review_title text null,
  review_text text null,
  review_type text null default 'general'::text,
  is_approved boolean null default true,
  is_featured boolean null default false,
  helpful_count integer null default 0,
  tags text[] null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint app_ratings_pkey primary key (rating_id),
  constraint app_ratings_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE,
  constraint app_ratings_rating_value_check check (
    (
      (rating_value >= 1)
      and (rating_value <= 5)
    )
  )
) TABLESPACE pg_default;

create table public.attendance (
  attendance_id uuid not null default gen_random_uuid (),
  room_id uuid null,
  user_id uuid null,
  join_time timestamp with time zone null default now(),
  leave_time timestamp with time zone null,
  total_duration interval null,
  created_at timestamp with time zone null default now(),
  join_duration integer null,
  attention_score numeric(5, 2) null,
  camera_on_duration interval null,
  participation_level text null,
  questions_asked integer null default 0,
  messages_sent integer null default 0,
  user_name text null,
  user_email text null,
  user_type text null,
  constraint attendance_pkey primary key (attendance_id),
  constraint attendance_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE,
  constraint attendance_user_id_fkey foreign KEY (user_id) references auth.users (id),
  constraint fk_user_id foreign KEY (user_id) references auth.users (id) on delete CASCADE,
  constraint attendance_participation_level_check check (
    (
      participation_level = any (
        array[
          'none'::text,
          'low'::text,
          'medium'::text,
          'high'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_attendance_participation on public.attendance using btree (room_id, participation_level) TABLESPACE pg_default;

create index IF not exists idx_attendance_active_users on public.attendance using btree (room_id, user_id) TABLESPACE pg_default
where
  (leave_time is null);

create index IF not exists idx_attendance_room_id on public.attendance using btree (room_id) TABLESPACE pg_default;

create index IF not exists idx_attendance_room_user on public.attendance using btree (room_id, user_id) TABLESPACE pg_default;

create trigger trg_calculate_duration BEFORE
update on attendance for EACH row
execute FUNCTION fn_calculate_attendance_duration ();

create trigger trg_sync_attendance_user_details BEFORE INSERT on attendance for EACH row
execute FUNCTION fn_sync_user_details ();

create table public.audit_logs (
  log_id uuid not null default gen_random_uuid (),
  user_id uuid null,
  action_type text not null,
  resource_type text null,
  resource_id uuid null,
  action_details jsonb null,
  ip_address inet null,
  user_agent text null,
  created_at timestamp with time zone null default now(),
  constraint audit_logs_pkey primary key (log_id),
  constraint audit_logs_user_id_fkey foreign KEY (user_id) references auth.users (id)
) TABLESPACE pg_default;

create index IF not exists idx_audit_logs_user on public.audit_logs using btree (user_id, created_at desc) TABLESPACE pg_default;

create index IF not exists idx_audit_logs_action on public.audit_logs using btree (action_type, created_at desc) TABLESPACE pg_default;

create index IF not exists idx_audit_logs_resource on public.audit_logs using btree (resource_type, resource_id) TABLESPACE pg_default;

create index IF not exists idx_audit_logs_date on public.audit_logs using btree (created_at desc) TABLESPACE pg_default;

create table public.breakout_room_participants (
  id uuid not null default gen_random_uuid (),
  breakout_room_id uuid not null,
  user_id uuid not null,
  joined_at timestamp with time zone null default now(),
  left_at timestamp with time zone null,
  constraint breakout_room_participants_pkey primary key (id),
  constraint breakout_room_participants_breakout_room_id_fkey foreign KEY (breakout_room_id) references breakout_rooms (breakout_room_id) on delete CASCADE,
  constraint breakout_room_participants_user_id_fkey foreign KEY (user_id) references auth.users (id)
) TABLESPACE pg_default;

create index IF not exists idx_breakout_participants_room on public.breakout_room_participants using btree (breakout_room_id) TABLESPACE pg_default;

create index IF not exists idx_breakout_participants_user on public.breakout_room_participants using btree (user_id) TABLESPACE pg_default;

create table public.breakout_rooms (
  breakout_room_id uuid not null default gen_random_uuid (),
  parent_room_id uuid not null,
  room_name text null,
  room_number integer not null,
  duration_minutes integer null,
  auto_return_enabled boolean null default true,
  allow_switching boolean null default false,
  is_active boolean null default true,
  created_at timestamp with time zone null default now(),
  ended_at timestamp with time zone null,
  created_by uuid null,
  constraint breakout_rooms_pkey primary key (breakout_room_id),
  constraint breakout_rooms_created_by_fkey foreign KEY (created_by) references auth.users (id),
  constraint breakout_rooms_parent_room_id_fkey foreign KEY (parent_room_id) references rooms (room_id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_breakout_rooms_parent on public.breakout_rooms using btree (parent_room_id, is_active) TABLESPACE pg_default;

create index IF not exists idx_breakout_rooms_active on public.breakout_rooms using btree (parent_room_id) TABLESPACE pg_default
where
  (is_active = true);

  create table public.calendar_integrations (
  integration_id uuid not null default gen_random_uuid (),
  user_id uuid null,
  provider character varying(50) not null,
  access_token text null,
  refresh_token text null,
  token_expires_at timestamp with time zone null,
  is_active boolean null default true,
  sync_enabled boolean null default true,
  sync_direction character varying(20) null default 'both'::character varying,
  last_sync_at timestamp with time zone null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint calendar_integrations_pkey primary key (integration_id),
  constraint user_provider_unique unique (user_id, provider),
  constraint calendar_integrations_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE
) TABLESPACE pg_default;

create table public.calendar_reminders (
  reminder_id uuid not null default gen_random_uuid (),
  event_id uuid not null,
  user_id uuid not null,
  reminder_type text not null,
  minutes_before integer not null,
  remind_at timestamp with time zone not null,
  status text null default 'pending'::text,
  sent_at timestamp with time zone null,
  message_template text null,
  delivery_metadata jsonb null,
  created_at timestamp with time zone null default now(),
  constraint calendar_reminders_pkey primary key (reminder_id),
  constraint calendar_reminders_event_id_fkey foreign KEY (event_id) references user_calendar_events (event_id) on delete CASCADE,
  constraint calendar_reminders_user_id_fkey foreign KEY (user_id) references auth.users (id)
) TABLESPACE pg_default;

create index IF not exists idx_reminders_pending on public.calendar_reminders using btree (remind_at, status) TABLESPACE pg_default
where
  (status = 'pending'::text);

  create table public.calendar_settings (
  user_id uuid not null,
  default_view character varying(20) null default 'month'::character varying,
  first_day_of_week integer null default 0,
  working_hours_start time without time zone null default '09:00:00'::time without time zone,
  working_hours_end time without time zone null default '17:00:00'::time without time zone,
  timezone character varying(50) null default 'Africa/Tripoli'::character varying,
  enable_notifications boolean null default true,
  notification_before integer null default 15,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint calendar_settings_pkey primary key (user_id),
  constraint calendar_settings_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE
) TABLESPACE pg_default;

create table public.calendar_sync_log (
  log_id uuid not null default gen_random_uuid (),
  integration_id uuid not null,
  user_id uuid not null,
  sync_direction text not null,
  events_synced integer null default 0,
  events_failed integer null default 0,
  status text not null,
  error_details jsonb null,
  started_at timestamp with time zone not null,
  completed_at timestamp with time zone null,
  duration_seconds integer null,
  created_at timestamp with time zone null default now(),
  constraint calendar_sync_log_pkey primary key (log_id),
  constraint calendar_sync_log_integration_id_fkey foreign KEY (integration_id) references calendar_integrations (integration_id) on delete CASCADE,
  constraint calendar_sync_log_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE
) TABLESPACE pg_default;

create table public.chatbot_conversations (
  id uuid not null default gen_random_uuid (),
  user_id uuid null,
  user_message text not null,
  bot_response text not null,
  source text null,
  topic text null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint chatbot_conversations_pkey primary key (id),
  constraint chatbot_conversations_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE,
  constraint chatbot_conversations_source_check check (
    (
      source = any (array['knowledge_base'::text, 'ai_model'::text])
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_chatbot_user_id on public.chatbot_conversations using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_chatbot_created_at on public.chatbot_conversations using btree (created_at desc) TABLESPACE pg_default;

create table public.chatbot_knowledge (
  id uuid not null default gen_random_uuid (),
  category text null,
  question text not null,
  answer text not null,
  language text null default 'ar'::text,
  keywords text[] null,
  is_active boolean null default true,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint chatbot_knowledge_pkey primary key (id)
) TABLESPACE pg_default;

create index IF not exists idx_chatbot_question_search on public.chatbot_knowledge using gin (to_tsvector('arabic'::regconfig, question)) TABLESPACE pg_default;

create table public.chatbot_v_knowledge (
  id uuid not null default gen_random_uuid (),
  content text not null,
  metadata jsonb null,
  embedding public.vector null,
  constraint chatbot_v_knowledge_pkey primary key (id)
) TABLESPACE pg_default;

create table public.chats (
  chat_id uuid not null default gen_random_uuid (),
  chat_type text not null,
  name text not null,
  created_by uuid null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null,
  is_archived boolean null default false,
  chat_identifier text null,
  constraint chats_pkey primary key (chat_id),
  constraint chats_chat_identifier_key unique (chat_identifier),
  constraint chats_created_by_fkey foreign KEY (created_by) references user_profile (user_id)
) TABLESPACE pg_default;

create index IF not exists idx_chats_type on public.chats using btree (chat_type) TABLESPACE pg_default;

create table public.direct_messages (
  message_id uuid not null default gen_random_uuid (),
  sender_id uuid not null,
  recipient_id uuid not null,
  message_text text not null,
  is_read boolean null default false,
  read_at timestamp with time zone null,
  has_attachments boolean null default false,
  attachments jsonb null,
  created_at timestamp with time zone null default now(),
  is_deleted boolean null default false,
  chat_id uuid not null,
  constraint direct_messages_pkey primary key (message_id),
  constraint direct_messages_chat_id_fkey foreign KEY (chat_id) references chats (chat_id),
  constraint direct_messages_recipient_id_fkey foreign KEY (recipient_id) references auth.users (id),
  constraint direct_messages_sender_id_fkey foreign KEY (sender_id) references auth.users (id)
) TABLESPACE pg_default;

create index IF not exists idx_direct_messages_conversation on public.direct_messages using btree (sender_id, recipient_id, created_at desc) TABLESPACE pg_default;

create index IF not exists idx_direct_messages_unread on public.direct_messages using btree (recipient_id, is_read) TABLESPACE pg_default
where
  (is_read = false);

  create table public.email_verification_tokens (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  email text not null,
  token text not null,
  expires_at timestamp with time zone not null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint email_verification_tokens_pkey primary key (id),
  constraint email_verification_tokens_token_key unique (token),
  constraint email_verification_tokens_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_email_verification_tokens_token on public.email_verification_tokens using btree (token) TABLESPACE pg_default;

create index IF not exists idx_email_verification_tokens_user_id on public.email_verification_tokens using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_email_verification_tokens_expires_at on public.email_verification_tokens using btree (expires_at) TABLESPACE pg_default;

create table public.event_participants (
  participant_id uuid not null default gen_random_uuid (),
  event_id uuid not null,
  user_id uuid null,
  guest_email text null,
  participant_role text null default 'attendee'::text,
  invitation_status text null default 'pending'::text,
  invitation_sent_at timestamp with time zone null,
  response_at timestamp with time zone null,
  can_modify_event boolean null default false,
  attended boolean null,
  join_time timestamp with time zone null,
  leave_time timestamp with time zone null,
  created_at timestamp with time zone null default now(),
  constraint event_participants_pkey primary key (participant_id),
  constraint event_participants_event_id_guest_email_key unique (event_id, guest_email),
  constraint event_participants_event_id_user_id_key unique (event_id, user_id),
  constraint event_participants_event_id_fkey foreign KEY (event_id) references user_calendar_events (event_id) on delete CASCADE,
  constraint event_participants_user_id_fkey foreign KEY (user_id) references auth.users (id)
) TABLESPACE pg_default;

create table public.feature_feedback (
  feedback_id uuid not null default gen_random_uuid (),
  user_id uuid null,
  feature_name text not null,
  feedback_type text null default 'suggestion'::text,
  rating integer null,
  comment_text text not null,
  urgency text null default 'low'::text,
  status text null default 'new'::text,
  admin_response text null,
  admin_responded_at timestamp with time zone null,
  metadata jsonb null,
  created_at timestamp with time zone null default now(),
  constraint feature_feedback_pkey primary key (feedback_id),
  constraint feature_feedback_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE,
  constraint feature_feedback_rating_check check (
    (
      (rating >= 1)
      and (rating <= 5)
    )
  )
) TABLESPACE pg_default;

create table public.file_views_log (
  log_id uuid not null default gen_random_uuid (),
  file_id uuid not null,
  user_id uuid not null,
  viewed_at timestamp with time zone not null default now(),
  constraint file_views_log_pkey primary key (log_id),
  constraint file_views_log_file_id_user_id_key unique (file_id, user_id),
  constraint file_views_log_file_id_fkey foreign KEY (file_id) references workspace_files (file_id) on delete CASCADE,
  constraint file_views_log_user_id_fkey foreign KEY (user_id) references auth.users (id)
) TABLESPACE pg_default;

create table public.invitation_sessions (
  session_id character varying(255) not null,
  room_id uuid null,
  invitation_id uuid null,
  invited_email character varying(255) not null,
  temp_user_id character varying(255) null,
  expires_at timestamp with time zone not null,
  created_at timestamp with time zone null default now(),
  constraint invitation_sessions_pkey primary key (session_id),
  constraint invitation_sessions_invitation_id_fkey foreign KEY (invitation_id) references room_invitations (invitation_id) on delete CASCADE,
  constraint invitation_sessions_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE
) TABLESPACE pg_default;

create table public.lms_courses (
  course_id uuid not null default gen_random_uuid (),
  lms_id uuid null,
  external_course_id text null,
  name text not null,
  created_at timestamp with time zone null default now(),
  constraint lms_courses_pkey primary key (course_id),
  constraint lms_courses_lms_id_fkey foreign KEY (lms_id) references lms_integration (lms_id) on delete CASCADE
) TABLESPACE pg_default;

create table public.lms_integration (
  lms_id uuid not null default gen_random_uuid (),
  workspace_id uuid null,
  lms_type text not null,
  api_key text null,
  oauth_token text null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  auto_sync_enabled boolean null default false,
  sync_frequency text null default 'daily'::text,
  auto_upload_recordings boolean null default false,
  last_sync_at timestamp with time zone null,
  constraint lms_integration_pkey primary key (lms_id),
  constraint lms_integration_workspace_id_fkey foreign KEY (workspace_id) references workspaces (workspace_id) on delete CASCADE,
  constraint lms_integration_sync_frequency_check check (
    (
      sync_frequency = any (
        array[
          'hourly'::text,
          'daily'::text,
          'weekly'::text,
          'manual'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create table public.lms_students (
  lms_student_id uuid not null default gen_random_uuid (),
  course_id uuid null,
  user_id uuid null,
  external_student_ref text null,
  enrolled_at timestamp with time zone null default now(),
  constraint lms_students_pkey primary key (lms_student_id),
  constraint lms_students_course_id_fkey foreign KEY (course_id) references lms_courses (course_id) on delete CASCADE,
  constraint lms_students_user_id_fkey foreign KEY (user_id) references auth.users (id)
) TABLESPACE pg_default;

create table public.media_events_log (
  event_id uuid not null default gen_random_uuid (),
  user_id uuid null,
  room_id uuid null,
  event_type text null,
  old_state jsonb null,
  new_state jsonb null,
  triggered_by uuid null,
  metadata jsonb null,
  created_at timestamp with time zone null default now(),
  constraint media_events_log_pkey primary key (event_id),
  constraint media_events_log_room_id_fkey foreign KEY (room_id) references rooms (room_id),
  constraint media_events_log_triggered_by_fkey foreign KEY (triggered_by) references user_profile (user_id),
  constraint media_events_log_user_id_fkey foreign KEY (user_id) references user_profile (user_id)
) TABLESPACE pg_default;

create table public.media_policies (
  policy_id uuid not null default gen_random_uuid (),
  room_id uuid null,
  host_id uuid null,
  mic_enabled_for_all boolean null default true,
  camera_enabled_for_all boolean null default true,
  allow_participant_override boolean null default true,
  host_override_allowed boolean null default true,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint media_policies_pkey primary key (policy_id),
  constraint media_policies_host_id_fkey foreign KEY (host_id) references user_profile (user_id),
  constraint media_policies_room_id_fkey foreign KEY (room_id) references rooms (room_id)
) TABLESPACE pg_default;

create table public.media_sessions (
  session_id uuid not null default gen_random_uuid (),
  user_id uuid null,
  room_id uuid null,
  device_id uuid null,
  stream_id text null,
  peer_connection_id text null,
  audio_enabled boolean null default false,
  video_enabled boolean null default false,
  audio_constraints jsonb null,
  video_constraints jsonb null,
  audio_processing_settings jsonb null,
  connection_state text null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint media_sessions_pkey primary key (session_id),
  constraint media_sessions_device_id_fkey foreign KEY (device_id) references user_devices (device_id),
  constraint media_sessions_room_id_fkey foreign KEY (room_id) references rooms (room_id),
  constraint media_sessions_user_id_fkey foreign KEY (user_id) references user_profile (user_id)
) TABLESPACE pg_default;

create table public.meeting_action_items (
  item_id uuid not null default gen_random_uuid (),
  room_id uuid null,
  task_text text not null,
  assigned_to uuid null,
  assigned_by uuid null,
  due_date timestamp with time zone null,
  status character varying(20) null default 'pending'::character varying,
  priority character varying(20) null default 'medium'::character varying,
  created_at timestamp with time zone null default now(),
  completed_at timestamp with time zone null,
  constraint meeting_action_items_pkey primary key (item_id),
  constraint meeting_action_items_assigned_by_fkey foreign KEY (assigned_by) references auth.users (id),
  constraint meeting_action_items_assigned_to_fkey foreign KEY (assigned_to) references auth.users (id),
  constraint meeting_action_items_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE
) TABLESPACE pg_default;

create table public.meeting_copilot_logs (
  log_id uuid not null default gen_random_uuid (),
  room_id uuid null,
  user_id uuid null,
  query_type character varying(50) null,
  user_query text not null,
  ai_response text not null,
  context jsonb null,
  is_private boolean null default true,
  action_items jsonb null,
  created_at timestamp with time zone null default now(),
  constraint meeting_copilot_logs_pkey primary key (log_id),
  constraint meeting_copilot_logs_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE,
  constraint meeting_copilot_logs_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE
) TABLESPACE pg_default;

create table public.meeting_transcripts (
  transcript_id uuid not null default gen_random_uuid (),
  room_id uuid null,
  user_id uuid null,
  speaker_name character varying(255) null,
  text text not null,
  language character varying(10) null default 'ar'::character varying,
  start_time timestamp with time zone null,
  end_time timestamp with time zone null,
  confidence double precision null,
  is_final boolean null default false,
  created_at timestamp with time zone null default now(),
  is_private boolean null default false,
  constraint meeting_transcripts_pkey primary key (transcript_id),
  constraint meeting_transcripts_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE,
  constraint meeting_transcripts_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE
) TABLESPACE pg_default;

create table public.messages (
  message_id uuid not null default gen_random_uuid (),
  chat_id uuid not null,
  sender_id uuid null,
  message_text text null,
  message_type text not null default 'text'::text,
  reply_to_message_id uuid null,
  is_pinned boolean null default false,
  is_edited boolean null default false,
  is_deleted boolean null default false,
  edited_at timestamp with time zone null,
  deleted_at timestamp with time zone null,
  has_attachments boolean null default false,
  attachments jsonb null default '[]'::jsonb,
  mentioned_users uuid[] null,
  created_at timestamp with time zone not null default now(),
  reactions jsonb null default '[]'::jsonb,
  is_read boolean null default false,
  read_at timestamp with time zone null,
  constraint messages_pkey primary key (message_id),
  constraint messages_chat_id_fkey foreign KEY (chat_id) references chats (chat_id) on delete CASCADE,
  constraint messages_reply_to_message_id_fkey foreign KEY (reply_to_message_id) references messages (message_id),
  constraint messages_sender_id_fkey foreign KEY (sender_id) references user_profile (user_id),
  constraint messages_message_type_check check (
    (
      message_type = any (
        array[
          'text'::text,
          'file'::text,
          'announcement'::text,
          'system'::text,
          'public'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_messages_chat_id on public.messages using btree (chat_id) TABLESPACE pg_default;

create index IF not exists idx_messages_sender_id on public.messages using btree (sender_id) TABLESPACE pg_default;

create index IF not exists idx_messages_chat_created on public.messages using btree (chat_id, created_at desc) TABLESPACE pg_default;

create index IF not exists idx_messages_pinned on public.messages using btree (chat_id, is_pinned) TABLESPACE pg_default
where
  (is_pinned = true);

create index IF not exists idx_messages_mentions on public.messages using gin (mentioned_users) TABLESPACE pg_default;

create table public.notifications (
  notification_id uuid not null default gen_random_uuid (),
  user_id uuid null,
  title character varying(255) not null,
  message text not null,
  type character varying(50) null default 'info'::character varying,
  related_entity_type character varying(50) null,
  related_entity_id uuid null,
  is_read boolean null default false,
  action_url character varying(500) null,
  scheduled_for timestamp with time zone null,
  sent_at timestamp with time zone null,
  created_at timestamp with time zone null default now(),
  constraint notifications_pkey primary key (notification_id),
  constraint notifications_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE
) TABLESPACE pg_default;

create table public.personal_rooms (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  room_slug character varying not null,
  room_settings jsonb null default '{"password": "", "permissions": "open", "mute_on_join": false, "audio_enabled": true, "video_enabled": true, "password_enabled": false, "hide_video_on_join": false, "waiting_room_enabled": false}'::jsonb,
  is_active boolean null default true,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  participant_count integer null default 0,
  constraint personal_rooms_pkey primary key (id),
  constraint personal_rooms_room_slug_key unique (room_slug),
  constraint personal_rooms_user_id_key unique (user_id),
  constraint personal_rooms_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_personal_rooms_user_id on public.personal_rooms using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_personal_rooms_slug on public.personal_rooms using btree (room_slug) TABLESPACE pg_default;

create index IF not exists idx_personal_rooms_active on public.personal_rooms using btree (is_active) TABLESPACE pg_default;

create table public.poll_options (
  option_id uuid not null default gen_random_uuid (),
  poll_id uuid null,
  option_text text not null,
  created_at timestamp with time zone null default now(),
  is_correct boolean not null default false,
  constraint poll_options_pkey primary key (option_id),
  constraint poll_options_poll_id_fkey foreign KEY (poll_id) references polls (poll_id) on delete CASCADE
) TABLESPACE pg_default;

create table public.poll_votes (
  vote_id uuid not null default gen_random_uuid (),
  poll_id uuid null,
  option_id uuid null,
  user_id uuid null,
  voted_at timestamp with time zone null default now(),
  constraint poll_votes_pkey primary key (vote_id),
  constraint poll_votes_poll_id_user_id_key unique (poll_id, user_id),
  constraint poll_votes_option_id_fkey foreign KEY (option_id) references poll_options (option_id) on delete CASCADE,
  constraint poll_votes_poll_id_fkey foreign KEY (poll_id) references polls (poll_id) on delete CASCADE,
  constraint poll_votes_user_id_fkey foreign KEY (user_id) references auth.users (id)
) TABLESPACE pg_default;

create table public.polls (
  poll_id uuid not null default gen_random_uuid (),
  room_id uuid null,
  question text not null,
  created_by uuid null,
  created_at timestamp with time zone null default now(),
  show_results_mode text null default 'realtime'::text,
  export_format text null,
  total_votes integer null default 0,
  allow_multiple_choice boolean null default false,
  is_quiz_mode boolean not null default false,
  explanation text null,
  chat_id uuid null,
  is_anonymous boolean not null default false,
  constraint polls_pkey primary key (poll_id),
  constraint polls_chat_id_fkey foreign KEY (chat_id) references chats (chat_id),
  constraint polls_created_by_fkey foreign KEY (created_by) references auth.users (id),
  constraint polls_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE,
  constraint polls_show_results_mode_check check (
    (
      show_results_mode = any (
        array[
          'realtime'::text,
          'after_close'::text,
          'hidden'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create table public.rating_helpful_votes (
  vote_id uuid not null default gen_random_uuid (),
  rating_id uuid null,
  user_id uuid null,
  is_helpful boolean not null,
  created_at timestamp with time zone null default now(),
  constraint rating_helpful_votes_pkey primary key (vote_id),
  constraint rating_helpful_votes_rating_id_user_id_key unique (rating_id, user_id),
  constraint rating_helpful_votes_rating_id_fkey foreign KEY (rating_id) references app_ratings (rating_id) on delete CASCADE,
  constraint rating_helpful_votes_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE
) TABLESPACE pg_default;

create table public.realtime_translations (
  translation_id uuid not null default gen_random_uuid (),
  room_id uuid null,
  original_text text not null,
  translated_text text not null,
  source_lang character varying(10) null default 'ar'::character varying,
  target_lang character varying(10) null default 'en'::character varying,
  speaker_id uuid null,
  timestamp timestamp with time zone null default now(),
  is_synthesized boolean null default false,
  audio_url text null,
  created_at timestamp with time zone null default now(),
  constraint realtime_translations_pkey primary key (translation_id),
  constraint realtime_translations_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE,
  constraint realtime_translations_speaker_id_fkey foreign KEY (speaker_id) references auth.users (id)
) TABLESPACE pg_default;

create table public.recurring_event_exceptions (
  exception_id uuid not null default gen_random_uuid (),
  pattern_id uuid null,
  original_date date not null,
  new_date date null,
  is_cancelled boolean null default false,
  reason text null,
  created_at timestamp with time zone null default now(),
  constraint recurring_event_exceptions_pkey primary key (exception_id),
  constraint recurring_event_exceptions_pattern_id_fkey foreign KEY (pattern_id) references recurring_event_patterns (pattern_id) on delete CASCADE
) TABLESPACE pg_default;

create table public.recurring_event_patterns (
  pattern_id uuid not null default gen_random_uuid (),
  event_id uuid null,
  frequency character varying(20) not null,
  interval integer null default 1,
  by_week_day character varying[] null default '{}'::character varying[],
  until_date timestamp with time zone null,
  count integer null,
  exclusion_dates date[] null default '{}'::date[],
  created_at timestamp with time zone null default now(),
  constraint recurring_event_patterns_pkey primary key (pattern_id)
) TABLESPACE pg_default;

create table public.room_access_logs (
  log_id uuid not null default extensions.uuid_generate_v4 (),
  room_id uuid not null,
  user_id uuid null,
  guest_name text null,
  access_decision text not null,
  denial_reason text null,
  invitation_token text null,
  ip_address inet null,
  user_agent text null,
  created_at timestamp with time zone null default now(),
  constraint room_access_logs_pkey primary key (log_id),
  constraint room_access_logs_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE,
  constraint room_access_logs_user_id_fkey foreign KEY (user_id) references auth.users (id)
) TABLESPACE pg_default;

create index IF not exists idx_access_logs_room on public.room_access_logs using btree (room_id) TABLESPACE pg_default;

create index IF not exists idx_access_logs_decision on public.room_access_logs using btree (access_decision) TABLESPACE pg_default;

create index IF not exists idx_access_logs_created on public.room_access_logs using btree (created_at) TABLESPACE pg_default;

create table public.room_activity_logs (
  log_id uuid not null default gen_random_uuid (),
  room_id uuid not null,
  user_id uuid null,
  activity_type text not null,
  activity_details jsonb null,
  created_at timestamp with time zone null default now(),
  constraint room_activity_logs_pkey primary key (log_id),
  constraint room_activity_logs_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_room_activity_room on public.room_activity_logs using btree (room_id, created_at desc) TABLESPACE pg_default;

create table public.room_ai_settings (
  setting_id uuid not null default gen_random_uuid (),
  room_id uuid null,
  enabled_features jsonb null default '["transcription", "translation", "copilot"]'::jsonb,
  default_source_lang character varying(10) null default 'ar'::character varying,
  default_target_lang character varying(10) null default 'en'::character varying,
  auto_transcribe boolean null default true,
  auto_translate boolean null default false,
  copilot_enabled boolean null default true,
  sign_language_enabled boolean null default false,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  translation_enabled boolean null default true,
  summary_enabled boolean null default true,
  transcription_enabled boolean null default true,
  constraint room_ai_settings_pkey primary key (setting_id),
  constraint room_ai_settings_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE
) TABLESPACE pg_default;

create table public.room_connections (
  connection_id uuid not null default gen_random_uuid (),
  room_id uuid not null,
  user_id uuid null,
  peer_id character varying(255) not null,
  socket_id character varying(255) not null,
  connected_at timestamp with time zone null default now(),
  disconnected_at timestamp with time zone null,
  connection_status character varying(50) null default 'connected'::character varying,
  updated_at timestamp with time zone null default now(),
  constraint room_connections_pkey primary key (connection_id),
  constraint room_connections_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_room_connections_socket_id on public.room_connections using btree (socket_id) TABLESPACE pg_default;

create index IF not exists idx_room_connections_room on public.room_connections using btree (room_id, connection_status) TABLESPACE pg_default;

create index IF not exists idx_room_connections_user on public.room_connections using btree (user_id) TABLESPACE pg_default;

create table public.room_grace_periods (
  id uuid not null default gen_random_uuid (),
  room_id uuid null,
  user_id text not null,
  grace_period_end timestamp with time zone not null,
  created_at timestamp with time zone null default now(),
  constraint room_grace_periods_pkey primary key (id),
  constraint room_grace_periods_room_id_user_id_key unique (room_id, user_id),
  constraint room_grace_periods_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE
) TABLESPACE pg_default;

create table public.room_invitations (
  invitation_id uuid not null default extensions.uuid_generate_v4 (),
  room_id uuid not null,
  invited_by uuid not null,
  invited_email text not null,
  invitation_token text not null,
  status text null default 'pending'::text,
  created_at timestamp with time zone null default now(),
  expires_at timestamp with time zone null default (now() + '7 days'::interval),
  used_at timestamp with time zone null,
  role text null default 'participant'::text,
  constraint room_invitations_pkey primary key (invitation_id),
  constraint room_invitations_invitation_token_key unique (invitation_token),
  constraint room_invitations_invited_by_fkey foreign KEY (invited_by) references auth.users (id),
  constraint room_invitations_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_room_invitations_token on public.room_invitations using btree (invitation_token) TABLESPACE pg_default;

create index IF not exists idx_room_invitations_email on public.room_invitations using btree (invited_email) TABLESPACE pg_default;

create index IF not exists idx_room_invitations_room on public.room_invitations using btree (room_id) TABLESPACE pg_default;

create index IF not exists idx_room_invitations_status on public.room_invitations using btree (status) TABLESPACE pg_default
where
  (status = 'pending'::text);

create index IF not exists idx_room_invitations_token_status on public.room_invitations using btree (invitation_token, status, room_id) TABLESPACE pg_default;

create index IF not exists idx_room_invitations_email_status on public.room_invitations using btree (invited_email, status, room_id) TABLESPACE pg_default;

create table public.room_notes (
  note_id uuid not null default gen_random_uuid (),
  room_id uuid null,
  user_id uuid null,
  note_text text not null,
  is_shared boolean null default false,
  time_in_recording interval null,
  timestamp timestamp with time zone null default now(),
  created_at timestamp with time zone null default now(),
  note_type text null default 'general'::text,
  ai_generated boolean null default false,
  section_order integer null,
  assigned_to uuid null,
  due_date timestamp with time zone null,
  priority text null,
  is_completed boolean null default false,
  constraint room_notes_pkey primary key (note_id),
  constraint room_notes_assigned_to_fkey foreign KEY (assigned_to) references auth.users (id),
  constraint room_notes_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE,
  constraint room_notes_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE,
  constraint room_notes_note_type_check check (
    (
      note_type = any (
        array[
          'agenda'::text,
          'key_points'::text,
          'action_items'::text,
          'general'::text,
          'decision'::text
        ]
      )
    )
  ),
  constraint room_notes_priority_check check (
    (
      priority = any (
        array[
          'low'::text,
          'medium'::text,
          'high'::text,
          'urgent'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_room_notes_type on public.room_notes using btree (room_id, note_type) TABLESPACE pg_default;

create index IF not exists idx_room_notes_assigned on public.room_notes using btree (assigned_to) TABLESPACE pg_default
where
  (assigned_to is not null);


create table public.room_participants (
  participant_id uuid not null default gen_random_uuid (),
  room_id uuid null,
  user_id uuid null,
  participant_role text null default 'participant'::text,
  join_time timestamp with time zone null default now(),
  leave_time timestamp with time zone null,
  created_at timestamp with time zone null default now(),
  is_muted boolean null default false,
  is_video_off boolean null default false,
  is_speaking boolean null default false,
  is_hand_raised boolean null default false,
  display_name text null,
  connection_quality text null default 'good'::text,
  is_screen_sharing boolean null default false,
  is_pinned boolean null default false,
  reaction_sent text null,
  is_active boolean null default true,
  last_activity timestamp with time zone null default now(),
  mic_locked_by_host boolean null default false,
  camera_locked_by_host boolean null default false,
  last_media_state jsonb null,
  user_type text null,
  updated_at timestamp with time zone null default now(),
  guest_session_id uuid null,
  peer_id text null,
  constraint room_participants_pkey primary key (participant_id),
  constraint unique_user_room unique (user_id, room_id),
  constraint room_participants_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE,
  constraint room_participants_user_id_fkey foreign KEY (user_id) references auth.users (id),
  constraint room_participants_connection_quality_check check (
    (
      connection_quality = any (
        array[
          'excellent'::text,
          'good'::text,
          'poor'::text,
          'disconnected'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_room_participants_active on public.room_participants using btree (room_id, leave_time) TABLESPACE pg_default
where
  (leave_time is null);

create index IF not exists idx_room_participants_speaking on public.room_participants using btree (room_id, is_speaking) TABLESPACE pg_default
where
  (is_speaking = true);

create index IF not exists idx_room_participants_room_media on public.room_participants using btree (room_id, last_media_state) TABLESPACE pg_default
where
  (is_active = true);

create index IF not exists idx_room_participants_user_peer on public.room_participants using btree (user_id, room_id, peer_id) TABLESPACE pg_default;

create index IF not exists idx_room_participants_user_room on public.room_participants using btree (user_id, room_id) TABLESPACE pg_default
where
  (is_active = true);

create index IF not exists idx_participants_room_id on public.room_participants using btree (room_id) TABLESPACE pg_default;

create index IF not exists idx_participants_room_user on public.room_participants using btree (room_id, user_id) TABLESPACE pg_default;

create trigger trg_sync_participant_user_details BEFORE INSERT on room_participants for EACH row
execute FUNCTION fn_sync_user_details ();

create table public.room_recordings (
  recording_id uuid not null default gen_random_uuid (),
  room_id uuid null,
  file_url text null,
  transcript jsonb null,
  ai_summary text null,
  created_at timestamp with time zone null default now(),
  recording_type text null default 'video'::text,
  quality text null default 'hd'::text,
  size_bytes bigint null,
  views_count integer null default 0,
  download_count integer null default 0,
  has_captions boolean null default false,
  processing_status text null default 'pending'::text,
  constraint room_recordings_pkey primary key (recording_id),
  constraint room_recordings_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE,
  constraint room_recordings_processing_status_check check (
    (
      processing_status = any (
        array[
          'pending'::text,
          'processing'::text,
          'completed'::text,
          'failed'::text
        ]
      )
    )
  ),
  constraint room_recordings_quality_check check (
    (
      quality = any (array['sd'::text, 'hd'::text, 'full_hd'::text])
    )
  ),
  constraint room_recordings_recording_type_check check (
    (
      recording_type = any (
        array[
          'video'::text,
          'audio_only'::text,
          'screen_only'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_room_recordings_status on public.room_recordings using btree (processing_status) TABLESPACE pg_default
where
  (processing_status <> 'completed'::text);

create trigger trg_update_workspace_storage
after INSERT
or DELETE on room_recordings for EACH row
execute FUNCTION update_workspace_storage ();

create table public.room_settings_history (
  history_id uuid not null default gen_random_uuid (),
  room_id uuid not null,
  changed_by uuid null,
  setting_name text not null,
  old_value text null,
  new_value text null,
  changed_at timestamp with time zone null default now(),
  constraint room_settings_history_pkey primary key (history_id),
  constraint room_settings_history_changed_by_fkey foreign KEY (changed_by) references auth.users (id),
  constraint room_settings_history_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_room_settings_history_room on public.room_settings_history using btree (room_id, changed_at desc) TABLESPACE pg_default;

create table public.room_state_transitions (
  id uuid not null default gen_random_uuid (),
  room_id uuid null,
  user_id text not null,
  from_state text not null,
  to_state text not null,
  metadata jsonb null,
  timestamp timestamp with time zone null default now(),
  created_at timestamp with time zone null default now(),
  constraint room_state_transitions_pkey primary key (id),
  constraint room_state_transitions_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_room_state_transitions_room_user on public.room_state_transitions using btree (room_id, user_id) TABLESPACE pg_default;

create index IF not exists idx_room_state_transitions_timestamp on public.room_state_transitions using btree ("timestamp" desc) TABLESPACE pg_default;

create table public.room_whiteboards (
  whiteboard_id uuid not null default gen_random_uuid (),
  room_id uuid null,
  whiteboard_data jsonb null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  created_by uuid null,
  collaborative_cursors_enabled boolean null default true,
  edit_permissions text null default 'all'::text,
  current_tool text null default 'pen'::text,
  current_color text null default '#000000'::text,
  zoom_level integer null default 100,
  is_locked boolean null default false,
  constraint room_whiteboards_pkey primary key (whiteboard_id),
  constraint room_whiteboards_created_by_fkey foreign KEY (created_by) references auth.users (id),
  constraint room_whiteboards_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE,
  constraint room_whiteboards_edit_permissions_check check (
    (
      edit_permissions = any (
        array['all'::text, 'host_only'::text, 'co_hosts'::text]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_room_whiteboards_room_active on public.room_whiteboards using btree (room_id, updated_at desc) TABLESPACE pg_default;

create table public.rooms (
  room_id uuid not null default gen_random_uuid (),
  created_by uuid null,
  title text null,
  room_type text not null default 'quick'::text,
  is_active boolean not null default true,
  is_public boolean not null default true,
  max_participants integer null default 100,
  start_time timestamp with time zone null,
  end_time timestamp with time zone null,
  video_quality text null default 'medium'::text,
  require_passcode boolean null default false,
  enable_recording boolean not null default false,
  enable_ai_features boolean null default false,
  enable_chat boolean null default true,
  enable_whiteboard boolean null default true,
  avg_session_rating numeric(3, 2) null,
  total_feedback_count integer null default 0,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  layout_mode text null default 'grid'::text,
  is_personal_room boolean null default false,
  meeting_type text null default 'online'::text,
  physical_location text null,
  access_mode text null default 'open'::text,
  lock_after_start boolean null default false,
  qr_code_url text null,
  has_agenda boolean null default false,
  agenda_data jsonb null,
  recurrence_pattern text null,
  recurrence_end_date timestamp with time zone null,
  calendar_event_id text null,
  reminder_settings jsonb null,
  current_recording_status text null,
  host_video_on_join boolean null default true,
  participant_video_on_join boolean null default true,
  workspace_id uuid null,
  invitation_tokens jsonb null default '[]'::jsonb,
  invited_emails text[] null default array[]::text[],
  auto_admit_invited boolean null default true,
  auto_admit_workspace_members boolean null default true,
  allow_external_guests boolean null default true,
  grace_period_seconds integer null default 60,
  scheduled_start_time timestamp with time zone null,
  scheduled_end_time timestamp with time zone null,
  is_scheduled boolean not null default false,
  retention_policy text null default 'delete_after_end'::text,
  slug text null,
  chat_id uuid null,
  search_vector tsvector GENERATED ALWAYS as (
    to_tsvector(
      'arabic'::regconfig,
      (COALESCE(title, ''::text) || ' '::text)
    )
  ) STORED null,
  last_activity_at timestamp with time zone null default now(),
  allow_only_invited boolean null default false,
  media_policy_id uuid null,
  default_mic_enabled boolean null default true,
  default_camera_enabled boolean null default true,
  host_can_override_media boolean null default true,
  constraint rooms_pkey primary key (room_id),
  constraint rooms_created_by_fkey1 foreign KEY (created_by) references user_profile (user_id) on delete set null,
  constraint rooms_workspace_id_fkey foreign KEY (workspace_id) references workspaces (workspace_id) on delete CASCADE,
  constraint rooms_created_by_fkey foreign KEY (created_by) references auth.users (id) on delete CASCADE,
  constraint rooms_layout_mode_check check (
    (
      layout_mode = any (
        array['grid'::text, 'speaker'::text, 'gallery'::text]
      )
    )
  ),
  constraint rooms_access_mode_check check (
    (
      access_mode = any (
        array[
          'open'::text,
          'restricted'::text,
          'approval_required'::text
        ]
      )
    )
  ),
  constraint rooms_meeting_type_check check (
    (
      meeting_type = any (array['online'::text, 'in-person'::text])
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_rooms_workspace_id on public.rooms using btree (workspace_id) TABLESPACE pg_default;

create index IF not exists idx_rooms_meeting_type on public.rooms using btree (meeting_type) TABLESPACE pg_default;

create index IF not exists idx_rooms_personal on public.rooms using btree (is_personal_room) TABLESPACE pg_default
where
  (is_personal_room = true);

create index IF not exists idx_rooms_calendar_event on public.rooms using btree (calendar_event_id) TABLESPACE pg_default;

create index IF not exists idx_rooms_scheduled_start on public.rooms using btree (scheduled_start_time) TABLESPACE pg_default
where
  (is_scheduled = true);

create index IF not exists idx_rooms_type_active on public.rooms using btree (room_type, is_active) TABLESPACE pg_default;

create index IF not exists idx_rooms_slug on public.rooms using btree (slug) TABLESPACE pg_default;

create index IF not exists idx_rooms_quick_active on public.rooms using btree (room_type, is_active, created_at) TABLESPACE pg_default
where
  (room_type = 'quick'::text);

create index IF not exists rooms_slug_idx on public.rooms using btree (slug) TABLESPACE pg_default;

create index IF not exists idx_rooms_search on public.rooms using gin (search_vector) TABLESPACE pg_default;

create trigger trg_log_room_settings
after
update on rooms for EACH row
execute FUNCTION log_room_settings_change ();

create trigger trigger_update_workspace_meeting_count
after INSERT
or DELETE
or
update on rooms for EACH row
execute FUNCTION update_workspace_counters ();

create table public.scheduled_reports (
  id uuid not null default gen_random_uuid (),
  workspace_id uuid null,
  user_id uuid null,
  report_type text not null,
  frequency text not null,
  recipient_email text not null,
  format text not null,
  is_active boolean null default true,
  next_run timestamp with time zone not null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint scheduled_reports_pkey primary key (id),
  constraint scheduled_reports_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE,
  constraint scheduled_reports_workspace_id_fkey foreign KEY (workspace_id) references workspaces (workspace_id) on delete CASCADE,
  constraint scheduled_reports_format_check check (
    (
      format = any (array['pdf'::text, 'excel'::text, 'both'::text])
    )
  ),
  constraint scheduled_reports_frequency_check check (
    (
      frequency = any (
        array['daily'::text, 'weekly'::text, 'monthly'::text]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_scheduled_reports_workspace on public.scheduled_reports using btree (workspace_id) TABLESPACE pg_default;

create index IF not exists idx_scheduled_reports_next_run on public.scheduled_reports using btree (next_run) TABLESPACE pg_default
where
  (is_active = true);

  create table public.search_history (
  id uuid not null default gen_random_uuid (),
  user_id uuid null,
  query text not null,
  results_count integer null default 0,
  searched_at timestamp with time zone null default now(),
  constraint search_history_pkey primary key (id),
  constraint fk_user foreign KEY (user_id) references auth.users (id),
  constraint search_history_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_search_history_user_id on public.search_history using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_search_history_searched_at on public.search_history using btree (searched_at desc) TABLESPACE pg_default;

create table public.session_feedback (
  session_feedback_id uuid not null default gen_random_uuid (),
  user_id uuid null,
  room_id uuid null,
  overall_rating integer not null,
  audio_quality integer null,
  video_quality integer null,
  feature_rating jsonb null,
  likes_text text null,
  improvements_text text null,
  would_recommend boolean null,
  issues_faced text[] null,
  created_at timestamp with time zone null default now(),
  constraint session_feedback_pkey primary key (session_feedback_id),
  constraint session_feedback_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE,
  constraint session_feedback_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE,
  constraint session_feedback_audio_quality_check check (
    (
      (audio_quality >= 1)
      and (audio_quality <= 5)
    )
  ),
  constraint session_feedback_overall_rating_check check (
    (
      (overall_rating >= 1)
      and (overall_rating <= 5)
    )
  ),
  constraint session_feedback_video_quality_check check (
    (
      (video_quality >= 1)
      and (video_quality <= 5)
    )
  )
) TABLESPACE pg_default;

create table public.shared_documents (
  document_id uuid not null default gen_random_uuid (),
  room_id uuid not null,
  shared_by uuid null,
  document_type text not null,
  document_name text not null,
  document_url text not null,
  cloud_service text null,
  share_mode text null default 'view_only'::text,
  is_active boolean null default true,
  viewer_count integer null default 0,
  editor_count integer null default 0,
  last_accessed_at timestamp with time zone null,
  created_at timestamp with time zone null default now(),
  metadata jsonb null,
  constraint shared_documents_pkey primary key (document_id),
  constraint shared_documents_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE,
  constraint shared_documents_shared_by_fkey foreign KEY (shared_by) references auth.users (id),
  constraint shared_documents_cloud_service_check check (
    (
      cloud_service = any (
        array[
          'google_drive'::text,
          'onedrive'::text,
          'dropbox'::text,
          'box'::text,
          'sharepoint'::text
        ]
      )
    )
  ),
  constraint shared_documents_document_type_check check (
    (
      document_type = any (
        array[
          'google_docs'::text,
          'google_sheets'::text,
          'google_slides'::text,
          'word_online'::text,
          'excel_online'::text,
          'powerpoint_online'::text,
          'pdf'::text,
          'other'::text
        ]
      )
    )
  ),
  constraint shared_documents_share_mode_check check (
    (
      share_mode = any (
        array['view_only'::text, 'collaborative_edit'::text]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_shared_documents_room on public.shared_documents using btree (room_id, created_at desc) TABLESPACE pg_default;

create index IF not exists idx_shared_documents_active on public.shared_documents using btree (room_id, is_active) TABLESPACE pg_default
where
  (is_active = true);

create index IF not exists idx_shared_documents_shared_by on public.shared_documents using btree (shared_by) TABLESPACE pg_default;

create table public.sign_language_translations (
  sign_id uuid not null default gen_random_uuid (),
  room_id uuid null,
  text_content text not null,
  sign_language character varying(20) null default 'arabic'::character varying,
  avatar_animation_url text null,
  video_url text null,
  duration_seconds integer null,
  created_at timestamp with time zone null default now(),
  constraint sign_language_translations_pkey primary key (sign_id),
  constraint sign_language_translations_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE
) TABLESPACE pg_default;

create table public.system_alerts (
  alert_id uuid not null default gen_random_uuid (),
  alert_type text not null,
  severity text null default 'medium'::text,
  description text not null,
  source text null,
  metadata jsonb null,
  is_resolved boolean null default false,
  resolved_by uuid null,
  resolved_at timestamp with time zone null,
  created_at timestamp with time zone null default now(),
  constraint system_alerts_pkey primary key (alert_id),
  constraint system_alerts_resolved_by_fkey foreign KEY (resolved_by) references auth.users (id)
) TABLESPACE pg_default;

create table public.system_health (
  metric_id uuid not null default gen_random_uuid (),
  metric_name text not null,
  metric_value numeric(10, 2) not null,
  metric_unit text null,
  recorded_at timestamp with time zone null default now(),
  alert_threshold numeric(10, 2) null,
  is_critical boolean null default false,
  constraint system_health_pkey primary key (metric_id)
) TABLESPACE pg_default;

create index IF not exists idx_system_health_metric on public.system_health using btree (metric_name, recorded_at desc) TABLESPACE pg_default;

create index IF not exists idx_system_health_critical on public.system_health using btree (is_critical, recorded_at desc) TABLESPACE pg_default
where
  (is_critical = true);

  create table public.system_settings (
  id integer not null default 1,
  default_language text null default 'ar'::text,
  default_theme text null default 'light'::text,
  default_timezone text null default 'Africa/Tripoli'::text,
  updated_at timestamp with time zone null default now(),
  constraint system_settings_pkey primary key (id),
  constraint one_row_only check ((id = 1))
) TABLESPACE pg_default;

create table public.temp_invited_users (
  id character varying(255) not null,
  email character varying(255) not null,
  name character varying(255) null,
  invitation_id uuid null,
  room_id uuid null,
  created_at timestamp with time zone null default now(),
  expires_at timestamp with time zone not null,
  constraint temp_invited_users_pkey primary key (id),
  constraint temp_invited_users_invitation_id_fkey foreign KEY (invitation_id) references room_invitations (invitation_id) on delete CASCADE,
  constraint temp_invited_users_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE
) TABLESPACE pg_default;

create table public.temp_user_links (
  id serial not null,
  temp_user_id character varying(255) not null,
  real_user_id uuid null,
  linked_at timestamp with time zone null default now(),
  constraint temp_user_links_pkey primary key (id),
  constraint temp_user_links_real_user_id_fkey foreign KEY (real_user_id) references auth.users (id) on delete CASCADE
) TABLESPACE pg_default;

create table public.twofa_settings (
  twofa_id uuid not null default gen_random_uuid (),
  user_id uuid null,
  enabled boolean null default false,
  method text null,
  secret text null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint twofa_settings_pkey primary key (twofa_id),
  constraint twofa_settings_user_id_key unique (user_id),
  constraint twofa_settings_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_twofa_settings_user_id on public.twofa_settings using btree (user_id) TABLESPACE pg_default;

create trigger update_twofa_settings_updated_at BEFORE
update on twofa_settings for EACH row
execute FUNCTION update_updated_at_column ();

create table public.user_ai_preferences (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  room_id uuid null,
  translation_settings jsonb null default '{}'::jsonb,
  summary_settings jsonb null default '{}'::jsonb,
  transcription_settings jsonb null default '{}'::jsonb,
  created_at timestamp with time zone not null default timezone ('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone ('utc'::text, now()),
  constraint user_ai_preferences_pkey primary key (id),
  constraint user_ai_preferences_user_room_unique unique (user_id, room_id),
  constraint user_ai_preferences_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE,
  constraint user_ai_preferences_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_user_ai_preferences_user_id on public.user_ai_preferences using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_user_ai_preferences_room_id on public.user_ai_preferences using btree (room_id) TABLESPACE pg_default;

create trigger update_user_ai_preferences_updated_at BEFORE
update on user_ai_preferences for EACH row
execute FUNCTION update_updated_at_column ();

create table public.user_calendar_events (
  event_id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  source_type text not null,
  source_id uuid not null,
  title text not null,
  description text null,
  start_time timestamp with time zone not null,
  end_time timestamp with time zone not null,
  event_type text not null,
  meeting_type text null,
  color text null,
  location text null,
  is_recurring boolean null default false,
  recurrence_pattern text null,
  workspace_id uuid null,
  is_all_day boolean null default false,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  recurrence_end_date timestamp with time zone null,
  parent_event_id uuid null,
  physical_location text null,
  external_calendar_id text null,
  external_calendar_type text null,
  last_synced_at timestamp with time zone null,
  is_cancelled boolean null default false,
  cancellation_reason text null,
  room_id uuid null,
  attachments jsonb null default '[]'::jsonb,
  recording_url text null,
  exceptions jsonb null default '[]'::jsonb,
  invitation_status public.invitation_status_type null default 'accepted'::invitation_status_type,
  constraint user_calendar_events_pkey primary key (event_id),
  constraint user_calendar_events_parent_event_id_fkey foreign KEY (parent_event_id) references user_calendar_events (event_id),
  constraint user_calendar_events_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete set null,
  constraint user_calendar_events_user_id_fkey foreign KEY (user_id) references auth.users (id),
  constraint user_calendar_events_workspace_id_fkey foreign KEY (workspace_id) references workspaces (workspace_id)
) TABLESPACE pg_default;

create index IF not exists idx_user_calendar_events_user_id on public.user_calendar_events using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_user_calendar_events_date_range on public.user_calendar_events using btree (start_time, end_time) TABLESPACE pg_default;

create index IF not exists idx_user_calendar_events_workspace on public.user_calendar_events using btree (workspace_id) TABLESPACE pg_default;

create index IF not exists idx_user_calendar_user_time on public.user_calendar_events using btree (user_id, start_time) TABLESPACE pg_default;

create index IF not exists idx_user_calendar_workspace on public.user_calendar_events using btree (workspace_id, start_time) TABLESPACE pg_default;

create index IF not exists idx_user_calendar_recurring on public.user_calendar_events using btree (is_recurring, recurrence_end_date) TABLESPACE pg_default
where
  (is_recurring = true);

create index IF not exists idx_user_calendar_events_room_id on public.user_calendar_events using btree (room_id) TABLESPACE pg_default;

create index IF not exists idx_user_calendar_events_source_id on public.user_calendar_events using btree (source_id) TABLESPACE pg_default
where
  (source_type = 'workspace'::text);


  create table public.user_cloud_tokens (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  service text not null,
  access_token text not null,
  refresh_token text null,
  expires_at timestamp with time zone null,
  account_id text null,
  metadata jsonb null default '{}'::jsonb,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint user_cloud_tokens_pkey primary key (id),
  constraint user_cloud_tokens_user_id_service_key unique (user_id, service),
  constraint user_cloud_tokens_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE,
  constraint user_cloud_tokens_service_check check (
    (
      service = any (
        array[
          'google-drive'::text,
          'onedrive'::text,
          'dropbox'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_user_cloud_tokens_user_id on public.user_cloud_tokens using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_user_cloud_tokens_service on public.user_cloud_tokens using btree (service) TABLESPACE pg_default;

create index IF not exists idx_user_cloud_tokens_expires on public.user_cloud_tokens using btree (expires_at) TABLESPACE pg_default;

create table public.user_devices (
  device_id uuid not null default gen_random_uuid (),
  user_id uuid null,
  device_name text null,
  user_agent text null,
  ip_address inet null,
  last_login timestamp with time zone null,
  is_active boolean null default true,
  created_at timestamp with time zone null default now(),
  constraint user_devices_pkey primary key (device_id),
  constraint user_devices_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_user_devices_user_id on public.user_devices using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_user_devices_active on public.user_devices using btree (user_id, is_active) TABLESPACE pg_default;

create table public.user_profile (
  profile_id uuid not null default gen_random_uuid (),
  user_id uuid null,
  full_name text null,
  avatar_url text null,
  phone_number text null,
  status text null default 'متاح'::text,
  privacy_setting text null default 'public'::text,
  user_role text null default 'user'::text,
  total_ratings_given integer null default 0,
  avg_rating_received numeric(3, 2) null default 0.00,
  feedback_score integer null default 100,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  user_type text null default 'registered'::text,
  personal_room_id uuid null,
  bio text null,
  job_title text null,
  sso_provider text null,
  sso_provider_id text null,
  status_custom text null,
  preferred_display_name text null,
  location character varying(255) null,
  web_profile_link text null,
  updated_at_location timestamp with time zone null,
  banner_url text null,
  account_deletion_requested boolean null default false,
  deletion_scheduled_date timestamp with time zone null,
  email text null,
  constraint user_profile_pkey primary key (profile_id),
  constraint user_profile_user_id_key unique (user_id),
  constraint user_profile_personal_room_id_fkey foreign KEY (personal_room_id) references rooms (room_id),
  constraint user_profile_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE,
  constraint user_profile_sso_provider_check check (
    (
      sso_provider = any (
        array['google'::text, 'github'::text, 'discord'::text]
      )
    )
  ),
  constraint user_profile_user_type_check check (
    (
      user_type = any (
        array['admin'::text, 'registered'::text, 'guest'::text]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_user_profile_user_id on public.user_profile using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_user_profile_user_type on public.user_profile using btree (user_type) TABLESPACE pg_default;

create index IF not exists idx_user_profile_sso on public.user_profile using btree (sso_provider, sso_provider_id) TABLESPACE pg_default;

create index IF not exists idx_user_profile_email on public.user_profile using btree (email) TABLESPACE pg_default;

create trigger update_user_profile_updated_at BEFORE
update on user_profile for EACH row
execute FUNCTION update_updated_at_column ();

create table public.user_settings (
  setting_id uuid not null default gen_random_uuid (),
  user_id uuid null,
  language text null default 'ar'::text,
  theme text null default 'light'::text,
  timezone text null default 'UTC'::text,
  default_mic text null,
  default_camera text null,
  auto_mute_on_join boolean null default false,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  video_quality_preference text null default 'hd'::text,
  virtual_background_enabled boolean null default false,
  virtual_background_url text null,
  mirror_video boolean null default true,
  noise_cancellation_enabled boolean null default false,
  notification_email boolean null default true,
  notification_push boolean null default true,
  notification_sound boolean null default true,
  default_layout_mode text null default 'grid'::text,
  default_speakers text null,
  auto_adjust_mic_volume boolean null default true,
  echo_cancellation boolean null default true,
  hd_video_enabled boolean null default true,
  auto_video_off_on_join boolean null default false,
  show_meeting_preview boolean null default true,
  always_show_controls boolean null default false,
  hardware_acceleration_enabled boolean null default true,
  font_size text null default 'medium'::text,
  high_contrast_mode boolean null default false,
  reduced_motion boolean null default false,
  noise_cancellation boolean null default true,
  auto_gain_control boolean null default true,
  default_mic_enabled boolean null default true,
  default_camera_enabled boolean null default true,
  constraint user_settings_pkey primary key (setting_id),
  constraint user_settings_user_id_key unique (user_id),
  constraint user_settings_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE,
  constraint user_settings_video_quality_preference_check check (
    (
      video_quality_preference = any (
        array[
          'sd'::text,
          'hd'::text,
          'full_hd'::text,
          'auto'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_user_settings_user_id on public.user_settings using btree (user_id) TABLESPACE pg_default;

create trigger update_user_settings_updated_at BEFORE
update on user_settings for EACH row
execute FUNCTION update_updated_at_column ();

create table public.waiting_room (
  id uuid not null default gen_random_uuid (),
  room_id uuid not null,
  user_id uuid null,
  guest_name text null,
  join_requested_at timestamp with time zone null default now(),
  status text null default 'waiting'::text,
  processed_by uuid null,
  processed_at timestamp with time zone null,
  invitation_token text null,
  request_message text null,
  denial_reason text null,
  is_invited_user boolean null default false,
  guest_session_id text null,
  position integer null,
  approved boolean null default false,
  rejection_reason text null,
  handled_at timestamp with time zone null,
  constraint waiting_room_pkey primary key (id),
  constraint waiting_room_processed_by_fkey foreign KEY (processed_by) references auth.users (id),
  constraint waiting_room_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete CASCADE,
  constraint waiting_room_user_id_fkey foreign KEY (user_id) references auth.users (id),
  constraint waiting_room_status_check check (
    (
      status = any (
        array[
          'waiting'::text,
          'approved'::text,
          'rejected'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_waiting_room_room on public.waiting_room using btree (room_id, status) TABLESPACE pg_default;

create index IF not exists idx_waiting_room_pending on public.waiting_room using btree (room_id, join_requested_at) TABLESPACE pg_default
where
  (status = 'waiting'::text);

create index IF not exists idx_waiting_room_status on public.waiting_room using btree (status) TABLESPACE pg_default;

create index IF not exists idx_waiting_room_token on public.waiting_room using btree (invitation_token) TABLESPACE pg_default
where
  (invitation_token is not null);

create index IF not exists idx_waiting_room_position on public.waiting_room using btree (room_id, "position") TABLESPACE pg_default
where
  (status = 'waiting'::text);

create index IF not exists idx_waiting_room_guest_session on public.waiting_room using btree (guest_session_id) TABLESPACE pg_default
where
  (guest_session_id is not null);

  create table public.workspace_activity_log (
  activity_id uuid not null default gen_random_uuid (),
  workspace_id uuid not null,
  user_id uuid null,
  activity_type text not null,
  activity_description text not null,
  entity_type text null,
  entity_id uuid null,
  metadata jsonb null default '{}'::jsonb,
  created_at timestamp with time zone null default now(),
  constraint workspace_activity_log_pkey primary key (activity_id),
  constraint workspace_activity_log_user_id_fkey foreign KEY (user_id) references auth.users (id),
  constraint workspace_activity_log_workspace_id_fkey foreign KEY (workspace_id) references workspaces (workspace_id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_workspace_activity_user on public.workspace_activity_log using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_workspace_activity_created on public.workspace_activity_log using btree (created_at desc) TABLESPACE pg_default;

create index IF not exists idx_workspace_activity_workspace on public.workspace_activity_log using btree (workspace_id) TABLESPACE pg_default;

create table public.workspace_calendar (
  event_id uuid not null default gen_random_uuid (),
  workspace_id uuid null,
  title text null,
  description text null,
  start_time timestamp with time zone null,
  end_time timestamp with time zone null,
  recurrence jsonb null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  color text null,
  meeting_type text null default 'online'::text,
  location text null,
  is_all_day boolean null default false,
  created_by uuid null,
  recurrence_pattern text null,
  parent_event_id uuid null,
  is_cancelled boolean null default false,
  room_id uuid null,
  reminder_settings jsonb null default '{"enabled": true, "minutes_before": [15, 60, 1440]}'::jsonb,
  attendees jsonb null,
  is_recurring boolean null default false,
  recurrence_end_date timestamp with time zone null,
  event_type text not null default 'workspace'::text,
  constraint workspace_calendar_pkey primary key (event_id),
  constraint workspace_calendar_created_by_fkey foreign KEY (created_by) references auth.users (id),
  constraint workspace_calendar_parent_event_id_fkey foreign KEY (parent_event_id) references workspace_calendar (event_id),
  constraint workspace_calendar_room_id_fkey foreign KEY (room_id) references rooms (room_id),
  constraint workspace_calendar_workspace_id_fkey foreign KEY (workspace_id) references workspaces (workspace_id) on delete CASCADE
) TABLESPACE pg_default;

create table public.workspace_files (
  file_id uuid not null default gen_random_uuid (),
  workspace_id uuid not null,
  room_id uuid null,
  uploaded_by uuid null,
  file_name text not null,
  file_type text not null,
  file_size bigint not null,
  file_url text not null,
  storage_path text not null,
  description text null,
  folder_path text null default '/'::text,
  is_shared boolean null default true,
  download_count integer null default 0,
  view_count integer null default 0,
  metadata jsonb null default '{}'::jsonb,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  search_vector tsvector GENERATED ALWAYS as (
    to_tsvector(
      'arabic'::regconfig,
      (
        (COALESCE(file_name, ''::text) || ' '::text) || COALESCE(description, ''::text)
      )
    )
  ) STORED null,
  constraint workspace_files_pkey primary key (file_id),
  constraint workspace_files_room_id_fkey foreign KEY (room_id) references rooms (room_id) on delete set null,
  constraint workspace_files_uploaded_by_fkey foreign KEY (uploaded_by) references auth.users (id),
  constraint workspace_files_workspace_id_fkey foreign KEY (workspace_id) references workspaces (workspace_id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_workspace_files_workspace on public.workspace_files using btree (workspace_id) TABLESPACE pg_default;

create index IF not exists idx_workspace_files_room on public.workspace_files using btree (room_id) TABLESPACE pg_default;

create index IF not exists idx_workspace_files_uploader on public.workspace_files using btree (uploaded_by) TABLESPACE pg_default;

create index IF not exists idx_workspace_files_workspace_id on public.workspace_files using btree (workspace_id, created_at desc) TABLESPACE pg_default;

create index IF not exists idx_workspace_files_room_id on public.workspace_files using btree (room_id) TABLESPACE pg_default
where
  (room_id is not null);

create index IF not exists idx_workspace_files_search on public.workspace_files using gin (search_vector) TABLESPACE pg_default;

create table public.workspace_invitations (
  invitation_id uuid not null default gen_random_uuid (),
  workspace_id uuid not null,
  invited_by uuid null,
  invited_email text not null,
  invited_user_id uuid null,
  invitation_token text not null,
  role text null default 'member'::text,
  status text null default 'pending'::text,
  created_at timestamp with time zone null default now(),
  expires_at timestamp with time zone null default (now() + '7 days'::interval),
  accepted_at timestamp with time zone null,
  message text null,
  constraint workspace_invitations_pkey primary key (invitation_id),
  constraint workspace_invitations_invitation_token_key unique (invitation_token),
  constraint workspace_invitations_workspace_id_invited_email_key unique (workspace_id, invited_email),
  constraint workspace_invitations_invited_by_fkey foreign KEY (invited_by) references auth.users (id),
  constraint workspace_invitations_workspace_id_fkey foreign KEY (workspace_id) references workspaces (workspace_id) on delete CASCADE,
  constraint workspace_invitations_invited_user_id_fkey foreign KEY (invited_user_id) references auth.users (id),
  constraint workspace_invitations_role_check check (
    (
      role = any (
        array['admin'::text, 'member'::text, 'guest'::text]
      )
    )
  ),
  constraint workspace_invitations_status_check check (
    (
      status = any (
        array[
          'pending'::text,
          'accepted'::text,
          'rejected'::text,
          'expired'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_workspace_invitations_workspace on public.workspace_invitations using btree (workspace_id) TABLESPACE pg_default;

create index IF not exists idx_workspace_invitations_email on public.workspace_invitations using btree (invited_email) TABLESPACE pg_default;

create index IF not exists idx_workspace_invitations_token on public.workspace_invitations using btree (invitation_token) TABLESPACE pg_default;

create table public.workspace_join_requests (
  request_id uuid not null default gen_random_uuid (),
  workspace_id uuid not null,
  user_id uuid not null,
  message text null,
  status text null default 'pending'::text,
  created_at timestamp with time zone null default now(),
  processed_at timestamp with time zone null,
  processed_by uuid null,
  rejection_reason text null,
  constraint workspace_join_requests_pkey primary key (request_id),
  constraint workspace_join_requests_workspace_id_user_id_status_key unique (workspace_id, user_id, status),
  constraint workspace_join_requests_processed_by_fkey foreign KEY (processed_by) references auth.users (id),
  constraint workspace_join_requests_user_id_fkey foreign KEY (user_id) references auth.users (id) on delete CASCADE,
  constraint workspace_join_requests_workspace_id_fkey foreign KEY (workspace_id) references workspaces (workspace_id) on delete CASCADE,
  constraint workspace_join_requests_status_check check (
    (
      status = any (
        array[
          'pending'::text,
          'approved'::text,
          'rejected'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_workspace_join_requests_workspace on public.workspace_join_requests using btree (workspace_id) TABLESPACE pg_default;

create index IF not exists idx_workspace_join_requests_user on public.workspace_join_requests using btree (user_id) TABLESPACE pg_default;

create table public.workspace_members (
  member_id uuid not null default gen_random_uuid (),
  workspace_id uuid null,
  user_id uuid null,
  role text null default 'member'::text,
  joined_at timestamp with time zone null default now(),
  meetings_attended integer null default 0,
  chat_participation_count integer null default 0,
  files_uploaded_count integer null default 0,
  total_meeting_time interval null,
  last_active_at timestamp with time zone null,
  participation_score numeric(5, 2) null default 0,
  screen_share_count integer null default 0,
  reactions_sent integer null default 0,
  status text null default 'active'::text,
  left_at timestamp with time zone null,
  invited_by uuid null,
  notes text null,
  permissions jsonb null default '{}'::jsonb,
  voice_participation_count integer null default 0,
  total_meeting_time_seconds integer null default 0,
  last_accessed_at timestamp with time zone null default now(),
  access_count integer null default 0,
  constraint workspace_members_pkey primary key (member_id),
  constraint workspace_members_user_profile_fkey foreign KEY (user_id) references user_profile (user_id) on delete CASCADE,
  constraint workspace_members_workspace_id_fkey foreign KEY (workspace_id) references workspaces (workspace_id) on delete CASCADE,
  constraint workspace_members_invited_by_fkey foreign KEY (invited_by) references auth.users (id),
  constraint workspace_members_user_id_fkey foreign KEY (user_id) references auth.users (id),
  constraint workspace_members_status_check check (
    (
      status = any (
        array[
          'active'::text,
          'inactive'::text,
          'suspended'::text,
          'left'::text
        ]
      )
    )
  ),
  constraint workspace_members_member_role_check check (
    (
      role = any (
        array[
          'owner'::text,
          'admin'::text,
          'moderator'::text,
          'member'::text,
          'guest'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_workspace_members_activity on public.workspace_members using btree (workspace_id, last_active_at desc) TABLESPACE pg_default;

create index IF not exists idx_workspace_members_score on public.workspace_members using btree (workspace_id, participation_score desc) TABLESPACE pg_default;

create index IF not exists idx_workspace_members_role on public.workspace_members using btree (role) TABLESPACE pg_default;

create index IF not exists idx_workspace_members_joined on public.workspace_members using btree (joined_at desc) TABLESPACE pg_default;

create trigger trigger_update_workspace_member_count
after INSERT
or DELETE
or
update on workspace_members for EACH row
execute FUNCTION update_workspace_counters ();

create table public.workspace_permissions (
  permission_id uuid not null default gen_random_uuid (),
  workspace_id uuid null,
  role text not null,
  permission_key text not null,
  permission_value boolean null default true,
  created_at timestamp with time zone null default now(),
  constraint workspace_permissions_pkey primary key (permission_id),
  constraint workspace_permissions_workspace_id_role_permission_key_key unique (workspace_id, role, permission_key),
  constraint workspace_permissions_workspace_id_fkey foreign KEY (workspace_id) references workspaces (workspace_id) on delete CASCADE
) TABLESPACE pg_default;

create table public.workspace_stats (
  stat_id uuid not null default gen_random_uuid (),
  workspace_id uuid null,
  user_id uuid null,
  participation_rate double precision null,
  attendance_count integer null,
  messages_count integer null,
  files_shared integer null,
  period_start timestamp with time zone null,
  period_end timestamp with time zone null,
  created_at timestamp with time zone null default now(),
  constraint workspace_stats_pkey primary key (stat_id),
  constraint workspace_stats_user_id_fkey foreign KEY (user_id) references auth.users (id),
  constraint workspace_stats_workspace_id_fkey foreign KEY (workspace_id) references workspaces (workspace_id) on delete CASCADE
) TABLESPACE pg_default;

create table public.workspaces (
  workspace_id uuid not null default gen_random_uuid (),
  name text not null,
  type text null default 'meeting'::text,
  created_by uuid null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  color text null default '#4F46E5'::text,
  image_url text null,
  access_mode text null default 'private'::text,
  default_recording_enabled boolean null default false,
  default_ai_enabled boolean null default false,
  retention_days integer null default 90,
  calendar_integrated boolean null default false,
  calendar_type text null,
  max_storage_gb integer null default 10,
  current_storage_gb numeric(10, 2) null default 0,
  description text null,
  password_hash text null,
  join_code text null,
  is_archived boolean null default false,
  archived_at timestamp with time zone null,
  total_meetings integer null default 0,
  upcoming_meetings_count integer null default 0,
  past_meetings_count integer null default 0,
  total_members integer null default 0,
  settings jsonb null default '{}'::jsonb,
  features_enabled jsonb null default '{"ai": true, "chat": true, "calendar": true, "recording": true}'::jsonb,
  access_code character varying(10) null,
  ai_enabled boolean null default false,
  auto_recording boolean null default false,
  chat_id uuid null,
  is_active boolean not null default true,
  auto_organize_files boolean null default false,
  auto_archive_days integer null default 30,
  search_vector tsvector GENERATED ALWAYS as (
    to_tsvector(
      'arabic'::regconfig,
      (
        (COALESCE(name, ''::text) || ' '::text) || COALESCE(description, ''::text)
      )
    )
  ) STORED null,
  constraint workspaces_pkey primary key (workspace_id),
  constraint workspaces_access_code_key unique (join_code),
  constraint workspaces_created_by_fkey foreign KEY (created_by) references auth.users (id),
  constraint workspaces_calendar_type_check check (
    (
      calendar_type = any (array['google'::text, 'outlook'::text])
    )
  ),
  constraint workspaces_privacy_mode_check check (
    (
      access_mode = any (
        array[
          'public'::text,
          'private'::text,
          'password_protected'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_workspaces_type on public.workspaces using btree (type) TABLESPACE pg_default;

create index IF not exists idx_workspaces_privacy on public.workspaces using btree (access_mode) TABLESPACE pg_default;

create index IF not exists idx_workspaces_creator on public.workspaces using btree (created_by) TABLESPACE pg_default;

create index IF not exists idx_workspaces_search on public.workspaces using gin (search_vector) TABLESPACE pg_default;

create trigger create_workspace_room_trigger
after INSERT on workspaces for EACH row
execute FUNCTION create_default_workspace_room ();

create trigger trigger_log_workspace_delete
after DELETE on workspaces for EACH row
execute FUNCTION log_workspace_activity ('DELETE', 'Workspace deleted');

create trigger trigger_log_workspace_insert
after INSERT on workspaces for EACH row
execute FUNCTION log_workspace_activity ('CREATE', 'Workspace created');

create trigger trigger_log_workspace_update
after
update on workspaces for EACH row when (old.* is distinct from new.*)
execute FUNCTION log_workspace_activity ('UPDATE', 'Workspace updated');

-- Add local auth credentials table to support server-side password authentication
create table public.auth_credentials (
  credential_id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  password_hash text not null,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  constraint auth_credentials_pkey primary key (credential_id),
  constraint auth_credentials_user_fkey foreign KEY (user_id) references auth_users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_auth_credentials_user on public.auth_credentials using btree (user_id) TABLESPACE pg_default;