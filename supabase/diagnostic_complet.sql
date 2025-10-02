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