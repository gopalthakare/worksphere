-- Run in pgAdmin Query Tool after applying migrations 001, 002 and 003.

-- 1) Confirm the additional membership and invitation metadata columns.
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    (table_name = 'memberships' AND column_name IN ('updated_at', 'updated_by')) OR
    (table_name = 'invitations' AND column_name IN ('accepted_by', 'revoked_at', 'revoked_by'))
  )
ORDER BY table_name, column_name;

-- 2) Confirm the one-pending-invitation-per-email index exists.
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname = 'invitations_one_pending_per_email_idx';

-- 3) Confirm the membership updated-at trigger exists.
SELECT trigger_name, event_manipulation, action_timing
FROM information_schema.triggers
WHERE event_object_schema = 'public'
  AND event_object_table = 'memberships'
  AND trigger_name = 'memberships_set_updated_at';

-- 4) Table count should remain 18; this migration adds columns and indexes, not tables.
SELECT count(*) AS public_table_count
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
