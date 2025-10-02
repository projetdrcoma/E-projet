-- Optional DEV RLS policies for tasks to allow anon insert/select/update
-- Use only if you see 400/401 due to RLS when inserting/selecting tasks.

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE p TEXT;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies WHERE tablename = 'tasks' LOOP
    EXECUTE 'DROP POLICY IF EXISTS "' || p || '" ON public.tasks';
  END LOOP;
END
$$;

CREATE POLICY tasks_select_all_anon ON public.tasks FOR SELECT TO anon USING (true);
CREATE POLICY tasks_insert_all_anon ON public.tasks FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY tasks_update_all_anon ON public.tasks FOR UPDATE TO anon USING (true) WITH CHECK (true);
CREATE POLICY tasks_delete_all_anon ON public.tasks FOR DELETE TO anon USING (true);

-- If you use authenticated users, you can duplicate the same policies for the 'authenticated' role
CREATE POLICY tasks_select_all_auth ON public.tasks FOR SELECT TO authenticated USING (true);
CREATE POLICY tasks_insert_all_auth ON public.tasks FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY tasks_update_all_auth ON public.tasks FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY tasks_delete_all_auth ON public.tasks FOR DELETE TO authenticated USING (true);

SELECT 'RLS tasks DEV policies installed' AS status;
