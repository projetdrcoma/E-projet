-- Full expanded SQL schema for the project
-- Generated: 2026-01-05
-- This file concatenates the main Supabase scripts and migration files to create a complete schema.
-- Execute with psql or paste into Supabase SQL editor.

-- ====================================================================
-- supabase/auth_setup.sql
-- ====================================================================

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


-- ====================================================================
-- supabase/ebs.sql
-- ====================================================================

-- EB schema pour Supabase — script idempotent
-- Copiez-collez l'intégralité de ce fichier dans l'éditeur SQL de Supabase et exécutez.

-- 1) Extension requise
create extension if not exists pgcrypto;

-- 2) Table de counters (par département / année)
create table if not exists public.eb_counters (
  department text not null,
  year int not null,
  last_number int not null default 0,
  constraint eb_counters_pkey primary key (department, year)
);

-- 3) Créer la table public.ebs en choisissant automatiquement le type de project_id
DO $$
DECLARE
  proj_udt text;
  project_col_type text := 'bigint';
  create_sql text;
BEGIN
  SELECT udt_name INTO proj_udt
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'projects' AND column_name = 'id'
  LIMIT 1;

  IF proj_udt IS NOT NULL AND proj_udt = 'uuid' THEN
    project_col_type := 'uuid';
  ELSE
    project_col_type := 'bigint';
  END IF;

  create_sql := format($fmt$
    create table if not exists public.ebs (
      id uuid primary key default gen_random_uuid(),
      reference text not null unique,
      department text not null,
      requester text not null,
      description text,
      objective text,
      impacted_tool text,
      impact_if_not_treated text,
      request_type text not null check (request_type in ('Evolution','Projet')),
      status text not null default 'Soumise' check (status in ('Soumise','Validée','Rejetée','Implémentée')),
      validator_name text,
      validator_role text,
      validation_date date,
      submission_date date,
      rejection_date date,
      implementation_date date,
      project_id %s references public.projects(id) on delete set null,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
  $fmt$, project_col_type);

  EXECUTE create_sql;
END$$;

-- 3.bis) S'assurer que les colonnes de dates de workflow existent (idempotent)
DO $$
BEGIN
  IF to_regclass('public.ebs') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'ebs' AND column_name = 'submission_date'
    ) THEN
      EXECUTE 'ALTER TABLE public.ebs ADD COLUMN submission_date date';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'ebs' AND column_name = 'rejection_date'
    ) THEN
      EXECUTE 'ALTER TABLE public.ebs ADD COLUMN rejection_date date';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'ebs' AND column_name = 'implementation_date'
    ) THEN
      EXECUTE 'ALTER TABLE public.ebs ADD COLUMN implementation_date date';
    END IF;
  END IF;
END$$;

-- 4) Fonction pour maintenir updated_at
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;$$;

-- 5) Définir triggers updated_at si la table existe
DO $$
BEGIN
  IF to_regclass('public.ebs') IS NOT NULL THEN
    EXECUTE 'drop trigger if exists trg_ebs_updated_at on public.ebs';
    EXECUTE 'create trigger trg_ebs_updated_at before update on public.ebs for each row execute function public.set_updated_at()';
  END IF;
END$$;

-- 6) Fonction pour générer la référence EB
create or replace function public.generate_eb_reference()
returns trigger language plpgsql as $$
declare
  dept text;
  dept_code text;
  yr int := extract(year from now())::int;
  next_num int;
begin
  dept := coalesce(upper(new.department), 'NA');

  -- Map departments to short codes
  dept_code := case
    when dept in ('SERVICE CLIENTS','SERVICE CLIENT') then 'SC'
    when dept = 'RECOUVREMENT' then 'REC'
    when dept = 'INTERVENTION' then 'INT'
    when dept = 'BACK OFFICE' then 'BO'
    when dept in ('CLIENTS À VALEUR','CLIENTS A VALEUR') then 'CAV'
    when dept = 'TRANSVERSES/OMG' then 'OMG'
    else left(regexp_replace(dept, '[^A-Z]', '', 'g'), 3)
  end;

  insert into public.eb_counters (department, year, last_number)
    values (dept, yr, 1)
    on conflict (department, year) do update set last_number = public.eb_counters.last_number + 1
    returning last_number into next_num;

  new.reference := 'EB-' || dept_code || '-' || yr::text || '-' || lpad(next_num::text, 3, '0');
  return new;
end;$$;

-- 7) Définir trigger de génération de référence si la table existe
DO $$
BEGIN
  IF to_regclass('public.ebs') IS NOT NULL THEN
    EXECUTE 'drop trigger if exists trg_ebs_reference on public.ebs';
    EXECUTE 'create trigger trg_ebs_reference before insert on public.ebs for each row execute function public.generate_eb_reference()';
  END IF;
END$$;

-- 6.bis) Adapter la contrainte CHECK du statut aux nouveaux statuts si nécessaire
DO $$
BEGIN
  -- Safely drop the existing constraint if present
  EXECUTE 'ALTER TABLE public.ebs DROP CONSTRAINT IF EXISTS ebs_status_check';

  -- Recreate the check constraint with the canonical statuses
  EXECUTE $sql$
    ALTER TABLE public.ebs
      ADD CONSTRAINT ebs_status_check
      CHECK (status in (
        'Soumise', 'Validée', 'Rejetée', 'Implémentée'
      ));
  $sql$;
EXCEPTION WHEN OTHERS THEN
  -- Don't fail the whole migration for minor constraint issues; log notice
  RAISE NOTICE 'Could not ensure ebs_status_check constraint: %', SQLERRM;
END$$;

COMMIT;

-- Notes: keep as in source


-- ====================================================================
-- supabase/fix_tasks_table.sql
-- ====================================================================

-- Script de vérification et création de la table tasks
-- À exécuter dans Supabase SQL Editor

-- 1) Vérifier la structure actuelle de la table tasks
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'tasks' AND table_schema = 'public'
ORDER BY ordinal_position;

-- 2) Si la table n'existe pas ou manque des colonnes, la créer/modifier
CREATE TABLE IF NOT EXISTS tasks (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    phase TEXT,
    progress INTEGER DEFAULT 0,
    due_date DATE,
    assignee TEXT,
    actual_start_date DATE,
    actual_end_date DATE,
    project_id INTEGER NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3) Ajouter les colonnes manquantes si la table existe déjà
DO $$
BEGIN
    -- Ajouter name si manquant
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'tasks' AND column_name = 'name') THEN
        ALTER TABLE tasks ADD COLUMN name TEXT NOT NULL DEFAULT '';
    END IF;
    
    -- Ajouter description si manquant
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'tasks' AND column_name = 'description') THEN
        ALTER TABLE tasks ADD COLUMN description TEXT;
    END IF;
    
    -- Ajouter phase si manquant
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'tasks' AND column_name = 'phase') THEN
        ALTER TABLE tasks ADD COLUMN phase TEXT;
    END IF;
    
    -- Ajouter progress si manquant
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'tasks' AND column_name = 'progress') THEN
        ALTER TABLE tasks ADD COLUMN progress INTEGER DEFAULT 0;
    END IF;
    
    -- Ajouter due_date si manquant
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'tasks' AND column_name = 'due_date') THEN
        ALTER TABLE tasks ADD COLUMN due_date DATE;
    END IF;
    
    -- Ajouter assignee si manquant
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'tasks' AND column_name = 'assignee') THEN
        ALTER TABLE tasks ADD COLUMN assignee TEXT;
    END IF;
    
    -- Ajouter actual_start_date si manquant
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'tasks' AND column_name = 'actual_start_date') THEN
        ALTER TABLE tasks ADD COLUMN actual_start_date DATE;
    END IF;
    
    -- Ajouter actual_end_date si manquant
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'tasks' AND column_name = 'actual_end_date') THEN
        ALTER TABLE tasks ADD COLUMN actual_end_date DATE;
    END IF;
    
    -- Ajouter project_id si manquant
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'tasks' AND column_name = 'project_id') THEN
        ALTER TABLE tasks ADD COLUMN project_id INTEGER NOT NULL DEFAULT 0;
    END IF;
    
    -- Ajouter timestamps si manquants
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'tasks' AND column_name = 'created_at') THEN
        ALTER TABLE tasks ADD COLUMN created_at TIMESTAMPTZ DEFAULT NOW();
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'tasks' AND column_name = 'updated_at') THEN
        ALTER TABLE tasks ADD COLUMN updated_at TIMESTAMPTZ DEFAULT NOW();
    END IF;
END
$$;

-- 4) Créer les index pour optimiser les requêtes
CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks(assignee);

-- 5) Activer RLS (Row Level Security)
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;

-- 6) Créer les politiques RLS (si elles n'existent pas)
DROP POLICY IF EXISTS "Anon read tasks" ON tasks;
DROP POLICY IF EXISTS "Auth all tasks" ON tasks;

-- Policy pour lecture anonyme
CREATE POLICY "Anon read tasks"
ON tasks FOR SELECT
TO anon USING (true);

-- Policy pour toutes opérations authentifiées
CREATE POLICY "Auth all tasks"
ON tasks FOR ALL
TO authenticated
USING (true) WITH CHECK (true);

-- Policy pour opérations anonymes (pour tests - à supprimer en production)
CREATE POLICY "Anon all tasks"
ON tasks FOR ALL
TO anon
USING (true) WITH CHECK (true);

-- 7) Vérification finale - afficher la structure
SELECT 
    column_name, 
    data_type, 
    is_nullable,
    column_default
FROM information_schema.columns 
WHERE table_name = 'tasks' AND table_schema = 'public'
ORDER BY ordinal_position;

-- 8) Test d'insertion simple (décommenter pour tester)
-- INSERT INTO tasks (name, description, phase, progress, project_id) 
-- VALUES ('Test Task', 'Description test', 'Conception', 0, 1)
-- RETURNING *;


-- ====================================================================
-- supabase/create_delay_tables_safe.sql
-- ====================================================================

-- Script sécurisé pour créer les tables de motifs de retard
-- Vérifie d'abord l'existence et la structure de la table tasks

-- 1. Vérifier que la table tasks existe
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'tasks') THEN
        RAISE EXCEPTION 'La table tasks n''existe pas. Veuillez d''abord créer la table tasks.';
    END IF;
END
$$;

-- 2. Supprimer les tables existantes si elles existent (nettoyage)
DROP TABLE IF EXISTS task_delays CASCADE;
DROP TABLE IF EXISTS delay_reasons CASCADE;

-- 3. Créer la table delay_reasons (sans dépendances)
CREATE TABLE delay_reasons (
  id SERIAL PRIMARY KEY,
  label TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Créer la table task_delays sans contrainte de clé étrangère d'abord
CREATE TABLE task_delays (
  id SERIAL PRIMARY KEY,
  task_id INTEGER NOT NULL,
  reason_id INTEGER,
  days_impact INTEGER DEFAULT 0,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(task_id)
);

-- 5. Ajouter les contraintes de clé étrangère seulement si possible
DO $$
BEGIN
    -- Vérifier si la colonne id existe dans tasks
    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'tasks' AND column_name = 'id') THEN
        -- Ajouter la contrainte vers tasks
        ALTER TABLE task_delays 
        ADD CONSTRAINT fk_task_delays_task_id 
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE;
        
        RAISE NOTICE 'Contrainte de clé étrangère vers tasks ajoutée avec succès';
    ELSE
        RAISE WARNING 'La table tasks n''a pas de colonne id, contrainte non ajoutée';
    END IF;
    
    -- Ajouter la contrainte vers delay_reasons
    ALTER TABLE task_delays 
    ADD CONSTRAINT fk_task_delays_reason_id 
    FOREIGN KEY (reason_id) REFERENCES delay_reasons(id) ON DELETE SET NULL;
    
EXCEPTION
    WHEN others THEN
        RAISE WARNING 'Erreur lors de l''ajout des contraintes: %', SQLERRM;
END
$$;

-- 6. Insérer les données de base
INSERT INTO delay_reasons (label, description) VALUES
  ('Dépendance externe', 'Attente d''une ressource ou livrable externe'),
  ('Validation client', 'En attente de validation ou feedback client'),
  ('Problème technique', 'Bug ou difficulté technique imprévue'),
  ('Ressources indisponibles', 'Manque de personnel ou compétences'),
  ('Changement de scope', 'Modification du périmètre du projet'),
  ('Autre', 'Autre raison (à préciser dans les notes)');

-- 7. Créer les index
CREATE INDEX idx_task_delays_task_id ON task_delays(task_id);
CREATE INDEX idx_task_delays_reason_id ON task_delays(reason_id);

-- 8. Activer Row Level Security
ALTER TABLE delay_reasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_delays ENABLE ROW LEVEL SECURITY;

-- 9. Supprimer toutes les politiques existantes
DO $$
DECLARE
    pol_name TEXT;
BEGIN
    FOR pol_name IN 
        SELECT policyname FROM pg_policies WHERE tablename IN ('delay_reasons', 'task_delays')
    LOOP
        EXECUTE 'DROP POLICY IF EXISTS "' || pol_name || '" ON delay_reasons';
        EXECUTE 'DROP POLICY IF EXISTS "' || pol_name || '" ON task_delays';
    END LOOP;
END
$$;

-- 10. Créer des politiques très permissives pour les tests
CREATE POLICY "allow_all_delay_reasons" ON delay_reasons
    FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "allow_all_task_delays" ON task_delays
    FOR ALL USING (true) WITH CHECK (true);

-- 11. Ajouter des commentaires
COMMENT ON TABLE delay_reasons IS 'Raisons prédéfinies pour les retards de tâches';
COMMENT ON TABLE task_delays IS 'Motifs de retard spécifiques pour chaque tâche';

-- 12. Test final
SELECT 
    'Tables créées avec succès' as status,
    (SELECT COUNT(*) FROM delay_reasons) as nb_raisons,
    'delay_reasons et task_delays sont prêtes' as message;


-- ====================================================================
-- supabase/create_reminders_table.sql
-- ====================================================================

-- Script pour créer la table reminders
-- À exécuter dans Supabase SQL Editor

-- 1) Créer la table reminders
CREATE TABLE IF NOT EXISTS reminders (
  id SERIAL PRIMARY KEY,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  reminder_date TIMESTAMPTZ NOT NULL,
  message TEXT,
  note TEXT,
  is_sent BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2) Créer les index
CREATE INDEX IF NOT EXISTS idx_reminders_task ON reminders(task_id);
CREATE INDEX IF NOT EXISTS idx_reminders_date ON reminders(reminder_date);

-- 3) Activer RLS
ALTER TABLE reminders ENABLE ROW LEVEL SECURITY;

-- 4) Supprimer les anciennes policies si elles existent
DROP POLICY IF EXISTS "Anon read reminders" ON reminders;
DROP POLICY IF EXISTS "Auth all reminders" ON reminders;
DROP POLICY IF EXISTS "Anon all reminders" ON reminders;

-- 5) Créer les policies
-- Policy pour lecture anonyme
CREATE POLICY "Anon read reminders"
ON reminders FOR SELECT
TO anon USING (true);

-- Policy pour toutes opérations authentifiées
CREATE POLICY "Auth all reminders"
ON reminders FOR ALL
TO authenticated
USING (true) WITH CHECK (true);

-- Policy pour opérations anonymes (pour tests)
CREATE POLICY "Anon all reminders"
ON reminders FOR ALL
TO anon
USING (true) WITH CHECK (true);

-- 6) Vérification
SELECT column_name, data_type, is_nullable
FROM information_schema.columns 
WHERE table_name = 'reminders' AND table_schema = 'public'
ORDER BY ordinal_position;


-- ====================================================================
-- supabase/create_delay_stats_view.sql
-- ====================================================================

-- Optional: materialize a simple view for DelayStats to avoid 404 and heavy client joins
-- Aggregates number of delayed tasks by reason per project.
-- A task is counted if there is a task_delays row (one per task). You can adapt logic if needed.

CREATE OR REPLACE VIEW public.delay_stats AS
SELECT
  t.project_id,
  COALESCE(dr.label, '—') AS label,
  COUNT(td.task_id) AS count_tasks
FROM public.task_delays td
JOIN public.tasks t ON t.id = td.task_id
LEFT JOIN public.delay_reasons dr ON dr.id = td.reason_id
GROUP BY t.project_id, COALESCE(dr.label, '—');

-- Grant read to anon/auth roles so Supabase REST can serve it
GRANT SELECT ON public.delay_stats TO anon;
GRANT SELECT ON public.delay_stats TO authenticated;

-- Quick check
SELECT 'delay_stats view created' AS status;


-- ====================================================================
-- supabase/task_due_date_history.sql
-- ====================================================================

-- Table pour historiser tous les changements d'échéance avec leurs motifs
-- Permet de tracker chaque report d'échéance et son impact sur le projet

-- Create table if not exists
CREATE TABLE IF NOT EXISTS task_due_date_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  old_due_date DATE,           -- ancienne échéance (NULL si première saisie)
  new_due_date DATE NOT NULL,  -- nouvelle échéance
  reason TEXT NOT NULL,         -- motif du report
  changed_at TIMESTAMPTZ DEFAULT NOW(),
  changed_by TEXT,              -- optionnel : qui a fait le changement
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index pour optimiser les requêtes par tâche
CREATE INDEX IF NOT EXISTS idx_task_due_date_history_task ON task_due_date_history(task_id);

-- Index pour recherches par date
CREATE INDEX IF NOT EXISTS idx_task_due_date_history_changed_at ON task_due_date_history(changed_at DESC);

-- Enable Row Level Security
ALTER TABLE task_due_date_history ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if any
DROP POLICY IF EXISTS "Anon read task_due_date_history" ON task_due_date_history;
DROP POLICY IF EXISTS "Auth all task_due_date_history" ON task_due_date_history;

-- Policy pour lecture anonyme (comme les autres tables du projet)
CREATE POLICY "Anon read task_due_date_history"
ON task_due_date_history FOR SELECT
TO anon USING (true);

-- Policy pour toutes opérations authentifiées
CREATE POLICY "Auth all task_due_date_history"
ON task_due_date_history FOR ALL
TO authenticated
USING (true) WITH CHECK (true);

-- Commentaires pour documentation
COMMENT ON TABLE task_due_date_history IS 'Historique des changements d''échéance des tâches avec leurs motifs';
COMMENT ON COLUMN task_due_date_history.task_id IS 'Référence vers la tâche concernée';
COMMENT ON COLUMN task_due_date_history.old_due_date IS 'Ancienne date d''échéance (NULL pour la première saisie)';
COMMENT ON COLUMN task_due_date_history.new_due_date IS 'Nouvelle date d''échéance';
COMMENT ON COLUMN task_due_date_history.reason IS 'Motif du changement d''échéance';
COMMENT ON COLUMN task_due_date_history.changed_at IS 'Date et heure du changement';
COMMENT ON COLUMN task_due_date_history.changed_by IS 'Utilisateur ayant effectué le changement';


-- ====================================================================
-- supabase/restore_delay_tables_fixed.sql
-- ====================================================================

-- Script pour recréer les tables nécessaires aux motifs de retard
-- Version corrigée pour éviter les erreurs de contraintes
-- À exécuter dans Supabase SQL Editor

-- Supprimer les tables existantes si elles existent (pour nettoyer)
DROP TABLE IF EXISTS task_delays CASCADE;
DROP TABLE IF EXISTS delay_reasons CASCADE;

-- Table delay_reasons (raisons de retard prédéfinies)
CREATE TABLE delay_reasons (
  id SERIAL PRIMARY KEY,
  label TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Table task_delays (motifs de retard pour chaque tâche)
-- Note: référence optionnelle vers delay_reasons
CREATE TABLE task_delays (
  id SERIAL PRIMARY KEY,
  task_id INTEGER NOT NULL,
  reason_id INTEGER NULL,
  days_impact INTEGER DEFAULT 0,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(task_id)
);

-- Ajouter la contrainte de clé étrangère après création
-- Vérifier que la table tasks existe
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'tasks') THEN
        ALTER TABLE task_delays ADD CONSTRAINT fk_task_delays_task 
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE;
    END IF;
END
$$;

-- Ajouter la contrainte pour delay_reasons
ALTER TABLE task_delays ADD CONSTRAINT fk_task_delays_reason 
FOREIGN KEY (reason_id) REFERENCES delay_reasons(id) ON DELETE SET NULL;

-- Données initiales pour delay_reasons
INSERT INTO delay_reasons (label, description) VALUES
  ('Dépendance externe', 'Attente d''une ressource ou livrable externe'),
  ('Validation client', 'En attente de validation ou feedback client'),
  ('Problème technique', 'Bug ou difficulté technique imprévue'),
  ('Ressources indisponibles', 'Manque de personnel ou compétences'),
  ('Changement de scope', 'Modification du périmètre du projet'),
  ('Autre', 'Autre raison (à préciser dans les notes)');

-- Index pour optimiser les requêtes
CREATE INDEX idx_task_delays_task ON task_delays(task_id);
CREATE INDEX idx_task_delays_reason ON task_delays(reason_id);

-- Enable Row Level Security
ALTER TABLE delay_reasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_delays ENABLE ROW LEVEL SECURITY;

-- Policies permissives pour les tests (lecture et écriture pour tous)
CREATE POLICY "Allow all for delay_reasons" ON delay_reasons
FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow all for task_delays" ON task_delays
FOR ALL USING (true) WITH CHECK (true);

-- Commentaires
COMMENT ON TABLE delay_reasons IS 'Liste prédéfinie des raisons de retard possibles';
COMMENT ON TABLE task_delays IS 'Motifs de retard associés aux tâches';

-- Test rapide pour vérifier que tout fonctionne
SELECT 'Tables créées avec succès' as status;


-- ====================================================================
-- supabase/add_eb_reference_to_projects.sql
-- ====================================================================

-- Ajoute la colonne eb_reference à la table projects si elle n'existe pas
DO $$
BEGIN
  IF to_regclass('public.projects') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'projects' AND column_name = 'eb_reference'
    ) THEN
      EXECUTE 'ALTER TABLE public.projects ADD COLUMN eb_reference text';
    END IF;
  END IF;
END$$;

-- Index utile pour recherche par référence EB
DO $$ BEGIN
  IF to_regclass('public.projects') IS NOT NULL THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_projects_eb_reference ON public.projects (eb_reference)';
  END IF;
END$$;


-- ====================================================================
-- supabase/rls_tasks_dev.sql
-- ====================================================================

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


-- ====================================================================
-- supabase/diagnostic_db.sql
-- ====================================================================

-- Script de diagnostic pour vérifier l'état de la base de données
-- Exécutez ceci en premier pour comprendre le problème

-- 1. Lister toutes les tables existantes
SELECT 
    schemaname,
    tablename,
    tableowner
FROM pg_tables 
WHERE schemaname = 'public'
ORDER BY tablename;

-- 2. Vérifier la structure de la table tasks si elle existe
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'tasks') THEN
        RAISE NOTICE 'La table tasks existe';
    ELSE
        RAISE NOTICE 'La table tasks N''EXISTE PAS';
    END IF;
END
$$;

-- 3. Afficher la structure de la table tasks
SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns 
WHERE table_name = 'tasks'
ORDER BY ordinal_position;

-- 4. Vérifier les contraintes existantes
SELECT 
    tc.constraint_name,
    tc.table_name,
    kcu.column_name,
    ccu.table_name AS foreign_table_name,
    ccu.column_name AS foreign_column_name
FROM information_schema.table_constraints AS tc
JOIN information_schema.key_column_usage AS kcu
    ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.constraint_column_usage AS ccu
    ON ccu.constraint_name = tc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
    AND tc.table_name IN ('tasks', 'delay_reasons', 'task_delays');

-- 5. Vérifier les politiques RLS existantes
SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual
FROM pg_policies 
WHERE tablename IN ('tasks', 'delay_reasons', 'task_delays')
ORDER BY tablename, policyname;

-- 6. Vérifier si RLS est activé
SELECT 
    schemaname,
    tablename,
    rowsecurity
FROM pg_tables 
WHERE tablename IN ('tasks', 'delay_reasons', 'task_delays')
ORDER BY tablename;


-- ====================================================================
-- supabase/diagnostic_complet.sql
-- ====================================================================

-- Script de diagnostic complet - exécutez tout d'un coup
-- Pour voir exactement ce qui pose problème

-- 1. Structure de la table tasks
SELECT 'STRUCTURE TABLE TASKS:' as info;
SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns 
WHERE table_name = 'tasks'
ORDER BY ordinal_position;

-- 2. Structure de la table delay_reasons
SELECT 'STRUCTURE TABLE DELAY_REASONS:' as info;
SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns 
WHERE table_name = 'delay_reasons'
ORDER BY ordinal_position;

-- 3. Structure de la table task_delays
SELECT 'STRUCTURE TABLE TASK_DELAYS:' as info;
SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns 
WHERE table_name = 'task_delays'
ORDER BY ordinal_position;

-- 4. Contraintes de clé étrangère
SELECT 'CONTRAINTES FOREIGN KEY:' as info;
SELECT 
    tc.constraint_name,
    tc.table_name,
    kcu.column_name,
    ccu.table_name AS foreign_table_name,
    ccu.column_name AS foreign_column_name
FROM information_schema.table_constraints AS tc
JOIN information_schema.key_column_usage AS kcu
    ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.constraint_column_usage AS ccu
    ON ccu.constraint_name = tc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
    AND tc.table_name IN ('tasks', 'delay_reasons', 'task_delays');

-- 5. Politiques RLS
SELECT 'POLITIQUES RLS:' as info;
SELECT 
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual
FROM pg_policies 
WHERE tablename IN ('tasks', 'delay_reasons', 'task_delays')
ORDER BY tablename, policyname;

-- 6. Test de lecture sur les tables
SELECT 'TEST LECTURE DELAY_REASONS:' as info;
SELECT COUNT(*) as nb_lignes FROM delay_reasons;

SELECT 'TEST LECTURE TASK_DELAYS:' as info;
SELECT COUNT(*) as nb_lignes FROM task_delays;

SELECT 'TEST LECTURE TASKS:' as info;
SELECT COUNT(*) as nb_lignes FROM tasks;


-- ====================================================================
-- sql/migrations/2025-10-14-projects-termine-constraints.sql
-- ====================================================================

-- Idempotent migration: enforce project termination rules
-- 1) Projects with status 'Terminé' must have actual_end_date (constraint via BEFORE trigger)
-- 2) If status is 'Terminé', milestone is set to 'CLOTURE' automatically (BEFORE trigger)
-- 3) After insert/update, linked EBs are marked 'Implémentée' when project transitions to 'Terminé' (AFTER trigger)

BEGIN;

-- 1) BEFORE trigger function: validate & normalize
CREATE OR REPLACE FUNCTION public.fn_projects_before_validate_set_milestone()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- If project marked as Terminé, require actual_end_date and force milestone
  IF (NEW.status IS NOT NULL AND NEW.status = 'Terminé') THEN
    IF NEW.actual_end_date IS NULL THEN
      RAISE EXCEPTION 'Project with status "Terminé" must have actual_end_date set';
    END IF;
    -- Force milestone to CLOTURE if not already
    IF NEW.milestone IS DISTINCT FROM 'CLOTURE' THEN
      NEW.milestone := 'CLOTURE';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Create BEFORE trigger if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_projects_before_validate_set_milestone'
  ) THEN
    CREATE TRIGGER trg_projects_before_validate_set_milestone
      BEFORE INSERT OR UPDATE ON public.projects
      FOR EACH ROW
      EXECUTE FUNCTION public.fn_projects_before_validate_set_milestone();
  END IF;
END;
$$;

-- 2) AFTER trigger function: update linked EBs when project becomes Terminé
CREATE OR REPLACE FUNCTION public.fn_projects_after_update_mark_ebs()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- On INSERT, if project is Terminé -> mark linked EBs
  IF (TG_OP = 'INSERT') THEN
    IF NEW.status IS NOT NULL AND NEW.status = 'Terminé' THEN
      UPDATE public.ebs SET status = 'Implémentée' WHERE project_id = NEW.id;
    END IF;
    RETURN NEW;
  END IF;

  -- On UPDATE, only act when status changed to 'Terminé'
  IF (TG_OP = 'UPDATE') THEN
    IF (OLD.status IS DISTINCT FROM NEW.status) AND (NEW.status = 'Terminé') THEN
      UPDATE public.ebs SET status = 'Implémentée' WHERE project_id = NEW.id;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

-- Create AFTER trigger if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_projects_after_update_mark_ebs'
  ) THEN
    CREATE TRIGGER trg_projects_after_update_mark_ebs
      AFTER INSERT OR UPDATE ON public.projects
      FOR EACH ROW
      EXECUTE FUNCTION public.fn_projects_after_update_mark_ebs();
  END IF;
END;
$$;

COMMIT;

-- Notes:
-- - Run this script in Supabase SQL Editor as a single transaction.
-- - The BEFORE trigger will block any insert/update that sets status = 'Terminé' without actual_end_date.
-- - The AFTER trigger will mark related EBs as 'Implémentée' when project becomes Terminé.
-- - If you prefer a CHECK constraint instead of a trigger-based exception, we can add a CHECK constraint instead, but trigger allows forcing milestone and centralized logic.


-- ====================================================================
-- sql/migrations/2025-12-23-add-risk-action-fields.sql
-- ====================================================================

-- Migration: Add risk management action fields
-- Date: 2025-12-23
-- Description: Add fields for risk action tracking, responsibilities, monitoring, and effectiveness

ALTER TABLE public.risks
ADD COLUMN IF NOT EXISTS preventive_measures TEXT,
ADD COLUMN IF NOT EXISTS responsible_person TEXT,
ADD COLUMN IF NOT EXISTS action_deadline DATE,
ADD COLUMN IF NOT EXISTS action_status TEXT DEFAULT 'Non démarré' CHECK (action_status IN ('Non démarré', 'En cours', 'Terminé', 'Annulé')),
ADD COLUMN IF NOT EXISTS monitoring_method TEXT,
ADD COLUMN IF NOT EXISTS effectiveness_rating TEXT CHECK (effectiveness_rating IN ('Très faible', 'Faible', 'Modéré', 'Élevé', 'Très élevé')),
ADD COLUMN IF NOT EXISTS observations TEXT,
ADD COLUMN IF NOT EXISTS average_impact TEXT GENERATED ALWAYS AS (
  CASE
    WHEN impact_client = 'mineur' AND impact_entreprise = 'mineur' AND impact_operations = 'mineur' THEN 'mineur'
    WHEN impact_client = 'majeur' OR impact_entreprise = 'majeur' OR impact_operations = 'majeur' THEN 'majeur'
    ELSE 'modéré'
  END
) STORED;

-- Add comments for documentation
COMMENT ON COLUMN public.risks.preventive_measures IS 'Mesures préventives à mettre en place';
COMMENT ON COLUMN public.risks.responsible_person IS 'Personne responsable des actions';
COMMENT ON COLUMN public.risks.action_deadline IS 'Échéance pour la mise en place des mesures';
COMMENT ON COLUMN public.risks.action_status IS 'Statut des actions (Non démarré, En cours, Terminé, Annulé)';
COMMENT ON COLUMN public.risks.monitoring_method IS 'Méthode de surveillance du risque';
COMMENT ON COLUMN public.risks.effectiveness_rating IS 'Évaluation de l''efficacité des mesures';
COMMENT ON COLUMN public.risks.observations IS 'Observations et notes supplémentaires';
COMMENT ON COLUMN public.risks.average_impact IS 'Impact moyen calculé automatiquement';
