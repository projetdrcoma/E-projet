-- Script pour recréer les tables nécessaires aux motifs de retard
-- Version corrigée pour éviter les erreurs de contraintes
-- À exécuter dans Supabase SQL Editor

-- Supprimer les tables existantes si elles existent (pour nettoyer)
DROP TABLE IF EXISTS task_delays CASCADE;
DROP TABLE IF EXISTS delay_reasons CASCADE;

-- Table delay_reasons (raisons de retard prédéfinies)
CREATE TABLE delay_reasons (
  id SERIAL PRIMARY KEY,
  label TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Table task_delays (motifs de retard pour chaque tâche)
-- Note: référence optionnelle vers delay_reasons
CREATE TABLE task_delays (
  id SERIAL PRIMARY KEY,
  task_id INTEGER NOT NULL,
  reason_id INTEGER NULL,
  days_impact INTEGER DEFAULT 0,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(task_id)
);

-- Ajouter la contrainte de clé étrangère après création
-- Vérifier que la table tasks existe
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'tasks') THEN
        ALTER TABLE task_delays ADD CONSTRAINT fk_task_delays_task 
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE;
    END IF;
END
$$;

-- Ajouter la contrainte pour delay_reasons
ALTER TABLE task_delays ADD CONSTRAINT fk_task_delays_reason 
FOREIGN KEY (reason_id) REFERENCES delay_reasons(id) ON DELETE SET NULL;

-- Données initiales pour delay_reasons
INSERT INTO delay_reasons (label, description) VALUES
  ('Dépendance externe', 'Attente d''une ressource ou livrable externe'),
  ('Validation client', 'En attente de validation ou feedback client'),
  ('Problème technique', 'Bug ou difficulté technique imprévue'),
  ('Ressources indisponibles', 'Manque de personnel ou compétences'),
  ('Changement de scope', 'Modification du périmètre du projet'),
  ('Autre', 'Autre raison (à préciser dans les notes)');

-- Index pour optimiser les requêtes
CREATE INDEX idx_task_delays_task ON task_delays(task_id);
CREATE INDEX idx_task_delays_reason ON task_delays(reason_id);

-- Enable Row Level Security
ALTER TABLE delay_reasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_delays ENABLE ROW LEVEL SECURITY;

-- Policies permissives pour les tests (lecture et écriture pour tous)
CREATE POLICY "Allow all for delay_reasons" ON delay_reasons
FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow all for task_delays" ON task_delays
FOR ALL USING (true) WITH CHECK (true);

-- Commentaires
COMMENT ON TABLE delay_reasons IS 'Liste prédéfinie des raisons de retard possibles';
COMMENT ON TABLE task_delays IS 'Motifs de retard associés aux tâches';

-- Test rapide pour vérifier que tout fonctionne
SELECT 'Tables créées avec succès' as status;