-- Script sécurisé pour créer les tables de motifs de retard
-- Vérifie d'abord l'existence et la structure de la table tasks

-- 1. Vérifier que la table tasks existe
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'tasks') THEN
        RAISE EXCEPTION 'La table tasks n''existe pas. Veuillez d''abord créer la table tasks.';
    END IF;
END
$$;

-- 2. Supprimer les tables existantes si elles existent (nettoyage)
DROP TABLE IF EXISTS task_delays CASCADE;
DROP TABLE IF EXISTS delay_reasons CASCADE;

-- 3. Créer la table delay_reasons (sans dépendances)
CREATE TABLE delay_reasons (
  id SERIAL PRIMARY KEY,
  label TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Créer la table task_delays sans contrainte de clé étrangère d'abord
CREATE TABLE task_delays (
  id SERIAL PRIMARY KEY,
  task_id INTEGER NOT NULL,
  reason_id INTEGER,
  days_impact INTEGER DEFAULT 0,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(task_id)
);

-- 5. Ajouter les contraintes de clé étrangère seulement si possible
DO $$
BEGIN
    -- Vérifier si la colonne id existe dans tasks
    IF EXISTS (SELECT 1 FROM information_schema.columns 
               WHERE table_name = 'tasks' AND column_name = 'id') THEN
        -- Ajouter la contrainte vers tasks
        ALTER TABLE task_delays 
        ADD CONSTRAINT fk_task_delays_task_id 
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE;
        
        RAISE NOTICE 'Contrainte de clé étrangère vers tasks ajoutée avec succès';
    ELSE
        RAISE WARNING 'La table tasks n''a pas de colonne id, contrainte non ajoutée';
    END IF;
    
    -- Ajouter la contrainte vers delay_reasons
    ALTER TABLE task_delays 
    ADD CONSTRAINT fk_task_delays_reason_id 
    FOREIGN KEY (reason_id) REFERENCES delay_reasons(id) ON DELETE SET NULL;
    
EXCEPTION
    WHEN others THEN
        RAISE WARNING 'Erreur lors de l''ajout des contraintes: %', SQLERRM;
END
$$;

-- 6. Insérer les données de base
INSERT INTO delay_reasons (label, description) VALUES
  ('Dépendance externe', 'Attente d''une ressource ou livrable externe'),
  ('Validation client', 'En attente de validation ou feedback client'),
  ('Problème technique', 'Bug ou difficulté technique imprévue'),
  ('Ressources indisponibles', 'Manque de personnel ou compétences'),
  ('Changement de scope', 'Modification du périmètre du projet'),
  ('Autre', 'Autre raison (à préciser dans les notes)');

-- 7. Créer les index
CREATE INDEX idx_task_delays_task_id ON task_delays(task_id);
CREATE INDEX idx_task_delays_reason_id ON task_delays(reason_id);

-- 8. Activer Row Level Security
ALTER TABLE delay_reasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_delays ENABLE ROW LEVEL SECURITY;

-- 9. Supprimer toutes les politiques existantes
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

-- 10. Créer des politiques très permissives pour les tests
CREATE POLICY "allow_all_delay_reasons" ON delay_reasons
    FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "allow_all_task_delays" ON task_delays
    FOR ALL USING (true) WITH CHECK (true);

-- 11. Ajouter des commentaires
COMMENT ON TABLE delay_reasons IS 'Raisons prédéfinies pour les retards de tâches';
COMMENT ON TABLE task_delays IS 'Motifs de retard spécifiques pour chaque tâche';

-- 12. Test final
SELECT 
    'Tables créées avec succès' as status,
    (SELECT COUNT(*) FROM delay_reasons) as nb_raisons,
    'delay_reasons et task_delays sont prêtes' as message;