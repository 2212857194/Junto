-- Migration: Fix workspace membership for a user
-- Usage: replace <WORKSPACE_ID> and <USER_ID> (or <EMAIL>) and run this SQL against your database.
-- This will set the user's role to 'admin' and mark the membership as active so the API grants admin read privileges.

BEGIN;

-- Update existing membership
UPDATE workspace_members
SET role = 'admin', status = 'active', updated_at = NOW()
WHERE workspace_id = '<WORKSPACE_ID>' AND (user_id = '<USER_ID>' OR invited_email = '<EMAIL>');

-- If no row exists, insert one (change invited_by and other fields as needed)
INSERT INTO workspace_members (workspace_id, user_id, role, status, invited_by, joined_at)
SELECT '<WORKSPACE_ID>', '<USER_ID>', 'admin', 'active', '<INVITED_BY_USER_ID>', NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM workspace_members WHERE workspace_id = '<WORKSPACE_ID>' AND user_id = '<USER_ID>'
);

COMMIT;

-- Notes:
-- - Replace placeholders before running.
-- - If you use a different schema/table names, adapt accordingly.
-- - If you prefer to set role='owner', change the role value above, but that grants full privileges.
