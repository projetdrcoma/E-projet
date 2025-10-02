-- Table pour historiser tous les changements d'échéance avec leurs motifs
-- Permet de tracker chaque report d'échéance et son impact sur le projet

-- Create table if not exists
CREATE TABLE IF NOT EXISTS task_due_date_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  old_due_date DATE,           -- ancienne échéance (NULL si première saisie)
  new_due_date DATE NOT NULL,  -- nouvelle échéance
  reason TEXT NOT NULL,         -- motif du report
  changed_at TIMESTAMPTZ DEFAULT NOW(),
  changed_by TEXT,              -- optionnel : qui a fait le changement
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index pour optimiser les requêtes par tâche
CREATE INDEX IF NOT EXISTS idx_task_due_date_history_task ON task_due_date_history(task_id);

-- Index pour recherches par date
CREATE INDEX IF NOT EXISTS idx_task_due_date_history_changed_at ON task_due_date_history(changed_at DESC);

-- Enable Row Level Security
ALTER TABLE task_due_date_history ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if any
DROP POLICY IF EXISTS "Anon read task_due_date_history" ON task_due_date_history;
DROP POLICY IF EXISTS "Auth all task_due_date_history" ON task_due_date_history;

-- Policy pour lecture anonyme (comme les autres tables du projet)
CREATE POLICY "Anon read task_due_date_history"
ON task_due_date_history FOR SELECT
TO anon USING (true);

-- Policy pour toutes opérations authentifiées
CREATE POLICY "Auth all task_due_date_history"
ON task_due_date_history FOR ALL
TO authenticated
USING (true) WITH CHECK (true);

-- Commentaires pour documentation
COMMENT ON TABLE task_due_date_history IS 'Historique des changements d''échéance des tâches avec leurs motifs';
COMMENT ON COLUMN task_due_date_history.task_id IS 'Référence vers la tâche concernée';
COMMENT ON COLUMN task_due_date_history.old_due_date IS 'Ancienne date d''échéance (NULL pour la première saisie)';
COMMENT ON COLUMN task_due_date_history.new_due_date IS 'Nouvelle date d''échéance';
COMMENT ON COLUMN task_due_date_history.reason IS 'Motif du changement d''échéance';
COMMENT ON COLUMN task_due_date_history.changed_at IS 'Date et heure du changement';
COMMENT ON COLUMN task_due_date_history.changed_by IS 'Utilisateur ayant effectué le changement';
