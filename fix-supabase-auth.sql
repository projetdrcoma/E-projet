-- SCRIPT SQL COMPLET POUR CORRIGER L'AUTHENTIFICATION SUPABASE
-- À exécuter dans l'éditeur SQL de Supabase

BEGIN;

-- 1) SUPPRIMER L'ANCIENNE TABLE APP_USERS (si elle existe)
DROP TABLE IF EXISTS public.app_users CASCADE;

-- 2) CRÉER/CORRIGER LA TABLE PROFILES
-- Supprime l'ancienne si elle existe pour repartir proprement
DROP TABLE IF EXISTS public.profiles CASCADE;

CREATE TABLE public.profiles (
  id uuid REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email text,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  created_at timestamp with time zone DEFAULT now()
);

-- 3) ACTIVER RLS ET CRÉER LES POLICIES POUR PROFILES
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Lecture: un user voit son profil, un admin voit tout
CREATE POLICY "profiles_select_own_or_admin"
ON public.profiles FOR SELECT
USING (
  id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
);

-- Écriture: un user peut modifier son profil, un admin peut tout modifier
CREATE POLICY "profiles_insert_own"
ON public.profiles FOR INSERT
WITH CHECK (id = auth.uid());

CREATE POLICY "profiles_update_own_or_admin"
ON public.profiles FOR UPDATE
USING (
  id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
);

-- Suppression: nécessaire pour le CASCADE lors de la suppression d'un utilisateur
CREATE POLICY "profiles_delete_cascade"
ON public.profiles FOR DELETE
USING (true);

-- 4) TRIGGER POUR CRÉER AUTOMATIQUEMENT UN PROFIL
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, role)
  VALUES (NEW.id, NEW.email, 'user')
  ON CONFLICT (id) DO UPDATE SET
    email = NEW.email;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 5) CORRIGER LES POLICIES RLS POUR TOUTES LES TABLES
-- Supprimer les anciennes policies qui pourraient conflicter
DO $$
DECLARE
  table_name text;
  tables_to_fix text[] := ARRAY['ebs', 'projects', 'tasks', 'risks', 'subtasks', 'reminders', 'task_delays', 'slippages'];
BEGIN
  FOREACH table_name IN ARRAY tables_to_fix
  LOOP
    -- Activer RLS
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    
    -- Supprimer les anciennes policies
    EXECUTE format('DROP POLICY IF EXISTS "auth_select_%s" ON public.%I', table_name, table_name);
    EXECUTE format('DROP POLICY IF EXISTS "auth_insert_%s" ON public.%I', table_name, table_name);
    EXECUTE format('DROP POLICY IF EXISTS "auth_update_%s" ON public.%I', table_name, table_name);
    EXECUTE format('DROP POLICY IF EXISTS "auth_delete_%s" ON public.%I', table_name, table_name);
    
    -- Créer les nouvelles policies
    EXECUTE format('CREATE POLICY "auth_select_%s" ON public.%I FOR SELECT USING (auth.uid() IS NOT NULL)', table_name, table_name);
    EXECUTE format('CREATE POLICY "auth_insert_%s" ON public.%I FOR INSERT WITH CHECK (auth.uid() IS NOT NULL)', table_name, table_name);
    EXECUTE format('CREATE POLICY "auth_update_%s" ON public.%I FOR UPDATE USING (auth.uid() IS NOT NULL)', table_name, table_name);
    EXECUTE format('CREATE POLICY "auth_delete_%s" ON public.%I FOR DELETE USING (auth.uid() IS NOT NULL)', table_name, table_name);
  END LOOP;
END $$;

-- 6) CRÉER UN UTILISATEUR ADMIN DE TEST
-- Remplace 'admin@test.com' et 'password123' par tes vraies valeurs
-- Cet utilisateur sera créé côté auth.users avec un profil admin

-- Note: Pour créer l'utilisateur, va dans Authentication > Users > Invite User
-- Email: admin@test.com
-- Password: password123 (ou utilise un mot de passe fort)
-- Puis exécute cette requête pour le rendre admin:

-- UPDATE public.profiles 
-- SET role = 'admin' 
-- WHERE email = 'admin@test.com';

COMMIT;

-- VÉRIFICATIONS À FAIRE APRÈS L'EXÉCUTION:
-- 1) Va dans Authentication > Users > Invite User
-- 2) Crée un utilisateur avec email/password
-- 3) Exécute: UPDATE public.profiles SET role = 'admin' WHERE email = 'ton_email@example.com';
-- 4) Dans Authentication > Providers > Email, assure-toi que "Enable email confirmations" est DÉCOCHÉ pour le développement
-- 5) Dans Authentication > URL Configuration, ajoute http://localhost:8080 dans "Site URL" et "Redirect URLs"