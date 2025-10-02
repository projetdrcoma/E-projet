-- Script de nettoyage complet
-- Exécutez ceci si vous avez des tables problématiques

-- Supprimer toutes les politiques RLS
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

-- Supprimer les tables complètement
DROP TABLE IF EXISTS task_delays CASCADE;
DROP TABLE IF EXISTS delay_reasons CASCADE;

SELECT 'Nettoyage terminé' as status;