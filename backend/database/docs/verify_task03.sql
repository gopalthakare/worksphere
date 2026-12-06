-- Run after applying 002_api_auth_and_ui_fields.sql in the worksphere database.
SELECT COUNT(*) AS public_table_count
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE';

SELECT to_regclass('public.auth_refresh_tokens') IS NOT NULL AS refresh_token_table_exists;

SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'projects'
  AND column_name IN ('owner_id', 'priority')
ORDER BY column_name;

SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'tasks'
  AND column_name IN ('task_key', 'labels')
ORDER BY column_name;

SELECT enumlabel AS task_status
FROM pg_enum
WHERE enumtypid = 'task_status'::regtype
ORDER BY enumsortorder;
