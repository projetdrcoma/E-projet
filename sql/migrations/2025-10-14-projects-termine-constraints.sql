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
