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