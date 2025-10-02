-- Optional: materialize a simple view for DelayStats to avoid 404 and heavy client joins
-- Aggregates number of delayed tasks by reason per project.
-- A task is counted if there is a task_delays row (one per task). You can adapt logic if needed.

CREATE OR REPLACE VIEW public.delay_stats AS
SELECT
  t.project_id,
  COALESCE(dr.label, '—') AS label,
  COUNT(td.task_id) AS count_tasks
FROM public.task_delays td
JOIN public.tasks t ON t.id = td.task_id
LEFT JOIN public.delay_reasons dr ON dr.id = td.reason_id
GROUP BY t.project_id, COALESCE(dr.label, '—');

-- Grant read to anon/auth roles so Supabase REST can serve it
GRANT SELECT ON public.delay_stats TO anon;
GRANT SELECT ON public.delay_stats TO authenticated;

-- Quick check
SELECT 'delay_stats view created' AS status;