-- Run after applying migrations 001, 002, 003 and 004.
-- Confirms cycle-time timestamp support for assessments 05/06.
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'tasks'
  AND column_name = 'completed_at';

SELECT status,
       count(*) AS task_count,
       count(completed_at) AS tasks_with_completion_timestamp
FROM tasks
GROUP BY status
ORDER BY status;

SELECT indexname
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'tasks'
  AND indexname = 'tasks_org_completed_at_idx';
