-- Minimal app-level auth (not Supabase Auth): table app_users with plaintext password (DEV ONLY)
-- Admin bootstrap user: username=admin, password=admin

CREATE TABLE IF NOT EXISTS public.app_users (
  id serial PRIMARY KEY,
  username text UNIQUE NOT NULL,
  password text NOT NULL, -- DEV ONLY: store hashed in production
  role text NOT NULL DEFAULT 'user', -- 'admin' | 'user'
  created_at timestamptz DEFAULT now()
);

-- Ensure admin exists
INSERT INTO public.app_users (username, password, role)
VALUES ('admin', 'admin', 'admin')
ON CONFLICT (username) DO UPDATE SET role=EXCLUDED.role;

-- RLS policies to allow simple selects for login and reads of own data
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE p TEXT;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies WHERE tablename = 'app_users' LOOP
    EXECUTE 'DROP POLICY IF EXISTS "' || p || '" ON public.app_users';
  END LOOP;
END
$$;

-- Allow anon to attempt login (select by username/password)
CREATE POLICY app_users_login_select ON public.app_users
  FOR SELECT TO anon USING (true);
CREATE POLICY app_users_login_insert ON public.app_users
  FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY app_users_login_update ON public.app_users
  FOR UPDATE TO anon USING (true) WITH CHECK (true);
CREATE POLICY app_users_login_delete ON public.app_users
  FOR DELETE TO anon USING (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_users TO anon, authenticated;
