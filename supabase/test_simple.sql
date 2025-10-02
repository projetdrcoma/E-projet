-- Test simple pour identifier le problème
-- Exécutez ligne par ligne si nécessaire

-- Structure de la table tasks
SELECT 
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns 
WHERE table_name = 'tasks'
ORDER BY ordinal_position;