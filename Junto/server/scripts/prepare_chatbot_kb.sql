-- Run these SQL statements as a DB admin to prepare chatbot_knowledge for improved search

ALTER TABLE IF EXISTS chatbot_knowledge
  ADD COLUMN IF NOT EXISTS question_normalized text;

-- Create trigram index on question for fuzzy matching
CREATE INDEX IF NOT EXISTS idx_chatbot_question_trgm ON chatbot_knowledge USING gin (question gin_trgm_ops);

-- Optionally create an index on normalized question
CREATE INDEX IF NOT EXISTS idx_chatbot_question_normalized_trgm ON chatbot_knowledge USING gin (question_normalized gin_trgm_ops);

-- Optionally create embeddings table if you want to store vectors in DB (json array)
CREATE TABLE IF NOT EXISTS chatbot_embeddings (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  knowledge_id uuid REFERENCES chatbot_knowledge(id) ON DELETE CASCADE,
  embedding jsonb,
  created_at timestamptz DEFAULT now()
);

-- You may want to VACUUM ANALYZE after running large imports

-- If pg_trgm extension is not enabled, enable it (requires superuser):
-- CREATE EXTENSION IF NOT EXISTS pg_trgm;
