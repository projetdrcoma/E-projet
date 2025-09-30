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

-- 8) Activer RLS (vous pouvez ajuster les policies ensuite)
DO $$ BEGIN
  IF to_regclass('public.ebs') IS NOT NULL THEN
    EXECUTE 'alter table public.ebs enable row level security';
  END IF;
END$$;

-- 9) Policies (actuellement permissives pour le développement)
DO $$
BEGIN
  IF to_regclass('public.ebs') IS NOT NULL THEN
    EXECUTE 'drop policy if exists "ebs_select" on public.ebs';
    EXECUTE 'drop policy if exists "ebs_insert" on public.ebs';
    EXECUTE 'drop policy if exists "ebs_update" on public.ebs';

    EXECUTE 'create policy "ebs_select" on public.ebs for select using (true)';
    EXECUTE 'create policy "ebs_insert" on public.ebs for insert with check (true)';
    EXECUTE 'create policy "ebs_update" on public.ebs for update using (true) with check (true)';
  END IF;
END$$;

-- 10) Indexes utiles
DO $$ BEGIN
  IF to_regclass('public.ebs') IS NOT NULL THEN
    EXECUTE 'create index if not exists idx_ebs_department on public.ebs (department)';
    EXECUTE 'create index if not exists idx_ebs_status on public.ebs (status)';
    EXECUTE 'create index if not exists idx_ebs_request_type on public.ebs (request_type)';
  END IF;
END$$;

-- 11) Tests rapides (décommentez pour exécuter)
-- insert into public.ebs (department, requester) values ('SERVICE CLIENTS','Testeur');
-- select id, reference, department, requester, created_at from public.ebs order by created_at desc limit 5;

-- Fin du script
