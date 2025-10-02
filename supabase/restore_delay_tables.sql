-- Script pour recréer les tables nécessaires aux motifs de retard
-- À exécuter dans Supabase SQL Editor

-- Table delay_reasons (raisons de retard prédéfinies)
CREATE TABLE IF NOT EXISTS delay_reasons (
  id SERIAL PRIMARY KEY,
  label TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Table task_delays (motifs de retard pour chaque tâche)
CREATE TABLE IF NOT EXISTS task_delays (
  id SERIAL PRIMARY KEY,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  reason_id INTEGER REFERENCES delay_reasons(id),
  days_impact INTEGER DEFAULT 0,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(task_id)
);

-- Données initiales pour delay_reasons
INSERT INTO delay_reasons (label, description) VALUES
  ('Dépendance externe', 'Attente d''une ressource ou livrable externe'),
  ('Validation client', 'En attente de validation ou feedback client'),
  ('Problème technique', 'Bug ou difficulté technique imprévue'),
  ('Ressources indisponibles', 'Manque de personnel ou compétences'),
  ('Changement de scope', 'Modification du périmètre du projet'),
  ('Autre', 'Autre raison (à préciser dans les notes)')
ON CONFLICT (label) DO NOTHING;

-- Index pour optimiser les requêtes
CREATE INDEX IF NOT EXISTS idx_task_delays_task ON task_delays(task_id);
CREATE INDEX IF NOT EXISTS idx_task_delays_reason ON task_delays(reason_id);

-- Enable Row Level Security
ALTER TABLE delay_reasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_delays ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if any
DROP POLICY IF EXISTS "Anon read delay_reasons" ON delay_reasons;
DROP POLICY IF EXISTS "Auth all delay_reasons" ON delay_reasons;
DROP POLICY IF EXISTS "Anon read task_delays" ON task_delays;
DROP POLICY IF EXISTS "Auth all task_delays" ON task_delays;
DROP POLICY IF EXISTS "Anon all delay_reasons" ON delay_reasons;
DROP POLICY IF EXISTS "Anon all task_delays" ON task_delays;

-- Policies pour delay_reasons (lecture et écriture anonyme pour tests)
CREATE POLICY "Anon read delay_reasons"
ON delay_reasons FOR SELECT
TO anon USING (true);

CREATE POLICY "Auth all delay_reasons"
ON delay_reasons FOR ALL
TO authenticated
USING (true) WITH CHECK (true);

CREATE POLICY "Anon all delay_reasons"
ON delay_reasons FOR ALL
TO anon
USING (true) WITH CHECK (true);

-- Policies pour task_delays (lecture et écriture anonyme pour tests)
CREATE POLICY "Anon read task_delays"
ON task_delays FOR SELECT
TO anon USING (true);

CREATE POLICY "Auth all task_delays"
ON task_delays FOR ALL
TO authenticated
USING (true) WITH CHECK (true);

CREATE POLICY "Anon all task_delays"
ON task_delays FOR ALL
TO anon
USING (true) WITH CHECK (true);

-- Commentaires
COMMENT ON TABLE delay_reasons IS 'Liste prédéfinie des raisons de retard possibles';
COMMENT ON TABLE task_delays IS 'Motifs de retard associés aux tâches';