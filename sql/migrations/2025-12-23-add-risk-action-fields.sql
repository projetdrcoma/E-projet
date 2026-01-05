-- Migration: Add risk management action fields
-- Date: 2025-12-23
-- Description: Add fields for risk action tracking, responsibilities, monitoring, and effectiveness

ALTER TABLE public.risks
ADD COLUMN IF NOT EXISTS preventive_measures TEXT,
ADD COLUMN IF NOT EXISTS responsible_person TEXT,
ADD COLUMN IF NOT EXISTS action_deadline DATE,
ADD COLUMN IF NOT EXISTS action_status TEXT DEFAULT 'Non démarré' CHECK (action_status IN ('Non démarré', 'En cours', 'Terminé', 'Annulé')),
ADD COLUMN IF NOT EXISTS monitoring_method TEXT,
ADD COLUMN IF NOT EXISTS effectiveness_rating TEXT CHECK (effectiveness_rating IN ('Très faible', 'Faible', 'Modéré', 'Élevé', 'Très élevé')),
ADD COLUMN IF NOT EXISTS observations TEXT,
ADD COLUMN IF NOT EXISTS average_impact TEXT GENERATED ALWAYS AS (
  CASE
    WHEN impact_client = 'mineur' AND impact_entreprise = 'mineur' AND impact_operations = 'mineur' THEN 'mineur'
    WHEN impact_client = 'majeur' OR impact_entreprise = 'majeur' OR impact_operations = 'majeur' THEN 'majeur'
    ELSE 'modéré'
  END
) STORED;

-- Add comments for documentation
COMMENT ON COLUMN public.risks.preventive_measures IS 'Mesures préventives à mettre en place';
COMMENT ON COLUMN public.risks.responsible_person IS 'Personne responsable des actions';
COMMENT ON COLUMN public.risks.action_deadline IS 'Échéance pour la mise en place des mesures';
COMMENT ON COLUMN public.risks.action_status IS 'Statut des actions (Non démarré, En cours, Terminé, Annulé)';
COMMENT ON COLUMN public.risks.monitoring_method IS 'Méthode de surveillance du risque';
COMMENT ON COLUMN public.risks.effectiveness_rating IS 'Évaluation de l''efficacité des mesures';
COMMENT ON COLUMN public.risks.observations IS 'Observations et notes supplémentaires';
COMMENT ON COLUMN public.risks.average_impact IS 'Impact moyen calculé automatiquement';