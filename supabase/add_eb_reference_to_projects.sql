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
