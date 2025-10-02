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