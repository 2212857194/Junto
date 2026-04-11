-- Run these SQL statements as a DB admin to prepare GIN trigram indexes for global search
-- Requires the pg_trgm extension enabled in the DB:
-- CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Rooms title trigram index for faster LIKE / fuzzy searches
CREATE INDEX IF NOT EXISTS idx_rooms_title_trgm ON public.rooms USING gin (title gin_trgm_ops);

-- Workspaces name trigram index
CREATE INDEX IF NOT EXISTS idx_workspaces_name_trgm ON public.workspaces USING gin (name gin_trgm_ops);

-- Users full_name and email trigram indexes
CREATE INDEX IF NOT EXISTS idx_users_full_name_trgm ON auth.users USING gin (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_users_email_trgm ON auth.users USING gin (email gin_trgm_ops);

-- Workspace files file_name trigram index
CREATE INDEX IF NOT EXISTS idx_workspace_files_file_name_trgm ON public.workspace_files USING gin (file_name gin_trgm_ops);

-- Slug index to speed up slug lookups (B-tree)
CREATE INDEX IF NOT EXISTS idx_rooms_slug ON public.rooms USING btree (slug);

-- Notes:
-- Execute this file as a privileged DB user (psql -f prepare_search_indexes.sql) or integrate into deployment scripts.
