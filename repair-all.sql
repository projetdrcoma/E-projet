-- SCRIPT DE RÉPARATION COMPLÈTE
-- Copie tout ce script et exécute-le dans Supabase SQL Editor

BEGIN;

-- 1) NETTOYER ET RECRÉER LA TABLE PROFILES
DROP TABLE IF EXISTS public.profiles CASCADE;

CREATE TABLE public.profiles (
  id uuid REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email text,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  created_at timestamp with time zone DEFAULT now()
);

-- 2) CRÉER LES PROFILS POUR TOUS LES UTILISATEURS EXISTANTS
INSERT INTO public.profiles (id, email, role)
SELECT id, email, 'user'
FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- 3) RENDRE TON UTILISATEUR ADMIN
UPDATE public.profiles 
SET role = 'admin' 
WHERE email = 'amboarasarobidy2@gmail.com';

-- 4) ACTIVER RLS SUR PROFILES
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Supprimer toutes les anciennes policies
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
DROP POLICY IF EXISTS "profiles_delete_cascade" ON public.profiles;

-- Créer les nouvelles policies (PERMISSIVES pour le développement)
CREATE POLICY "profiles_select_all"
ON public.profiles FOR SELECT
USING (true);  -- Permet à tout le monde de lire

CREATE POLICY "profiles_insert_auth"
ON public.profiles FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "profiles_update_auth"
ON public.profiles FOR UPDATE
USING (auth.uid() IS NOT NULL);

CREATE POLICY "profiles_delete_all"
ON public.profiles FOR DELETE
USING (true);  -- Permet le CASCADE

-- 5) CORRIGER LES POLICIES POUR TOUTES LES TABLES (PERMISSIVES)
-- Supprimer toutes les anciennes policies restrictives
DO $$
DECLARE
  table_name text;
  tables_to_fix text[] := ARRAY['ebs', 'projects', 'tasks', 'risks', 'subtasks', 'reminders', 'task_delays', 'slippages'];
  policy_name text;
BEGIN
  FOREACH table_name IN ARRAY tables_to_fix
  LOOP
    -- Supprimer TOUTES les policies existantes
    FOR policy_name IN 
      SELECT policyname FROM pg_policies WHERE tablename = table_name AND schemaname = 'public'
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS "%s" ON public.%I', policy_name, table_name);
    END LOOP;
    
    -- Créer UNE SEULE policy permissive pour chaque opération
    EXECUTE format('CREATE POLICY "allow_all_select_%s" ON public.%I FOR SELECT USING (true)', table_name, table_name);
    EXECUTE format('CREATE POLICY "allow_all_insert_%s" ON public.%I FOR INSERT WITH CHECK (true)', table_name, table_name);
    EXECUTE format('CREATE POLICY "allow_all_update_%s" ON public.%I FOR UPDATE USING (true)', table_name, table_name);
    EXECUTE format('CREATE POLICY "allow_all_delete_%s" ON public.%I FOR DELETE USING (true)', table_name, table_name);
  END LOOP;
END $$;

-- 6) RECRÉER LE TRIGGER POUR LES NOUVEAUX UTILISATEURS
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, role)
  VALUES (NEW.id, NEW.email, 'user')
  ON CONFLICT (id) DO UPDATE SET email = NEW.email;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

COMMIT;

-- VÉRIFICATIONS
SELECT 'Utilisateurs auth:' as info, count(*) as count FROM auth.users;
SELECT 'Profils créés:' as info, count(*) as count FROM public.profiles;
SELECT 'Ton profil:' as info, id, email, role FROM public.profiles WHERE email = 'amboarasarobidy2@gmail.com';
