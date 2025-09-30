-- Correction des politiques RLS pour permettre les opérations DELETE
-- et UPDATE sur la table ebs

-- Supprimer les anciennes politiques
DROP POLICY IF EXISTS "Enable all for dev" ON public.ebs;
DROP POLICY IF EXISTS "Enable all operations for authenticated users" ON public.ebs;

-- Recréer des politiques plus permissives pour le développement
-- Autoriser toutes les opérations pour les utilisateurs authentifiés (DEV uniquement)
CREATE POLICY "Enable all operations for authenticated users" ON public.ebs
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Assurer que RLS est activé
ALTER TABLE public.ebs ENABLE ROW LEVEL SECURITY;