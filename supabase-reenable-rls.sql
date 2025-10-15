-- Optional script to re-enable RLS and lock down anon when you want to move back to secure mode
BEGIN;

-- Re-enable RLS on main tables (adjust as needed)
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['app_users','projects','tasks','ebs','risks','subtasks','reminders','task_delays','slippages','progress_history','delay_reasons','delay_stats'] LOOP
    BEGIN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXCEPTION WHEN others THEN NULL;
    END;
  END LOOP;
END $$;

-- Remove wide-open grants for anon (keep USAGE)
REVOKE SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public FROM anon;

-- Remove default privileges for future tables
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE USAGE, SELECT, UPDATE ON SEQUENCES FROM anon;

COMMIT;