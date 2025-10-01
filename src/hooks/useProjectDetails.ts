import { useEffect, useState } from 'react';
import supabase from '../lib/supabase';
import { camelizeKeys } from '../lib/utils';
import { getMinActualStartDate } from '../lib/projectUtils';

export function useProjectDetails(projectId: number | string | null) {
  const [details, setDetails] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDetails = async () => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from('projects')
        .select('*, tasks(*), risks(*), slippages(*), progress_history(*)')
        .eq('id', projectId)
        .limit(1)
        .maybeSingle();
  if (error) throw error;
  // Normalize keys from snake_case -> camelCase so components can use camelCase fields
  const normalized = data ? camelizeKeys<any>(data) : null;

  // Coerce/normalize task fields to safe shapes for the UI
  if (normalized && Array.isArray(normalized.tasks)) {
    normalized.tasks = normalized.tasks.map((t: any) => {
      const copy = { ...t };
      // normalize progress to integer 0-100
      const raw = copy.progress;
      let p = 0;
      if (raw === null || raw === undefined || raw === '') p = 0;
      else if (typeof raw === 'number') {
        // if between 0 and 1, treat as fraction
        if (raw > 0 && raw <= 1) p = Math.round(raw * 100);
        else p = Math.round(raw);
      } else if (typeof raw === 'string') {
        const s = raw.trim().replace('\u00A0','');
        if (s.includes('%')) {
          const n = Number(s.replace('%','').replace(',', '.'));
          p = isNaN(n) ? 0 : Math.round(n);
        } else {
          const n = Number(s.replace(',', '.'));
          if (!isNaN(n)) {
            if (n > 0 && n <= 1) p = Math.round(n * 100);
            else p = Math.round(n);
          } else p = 0;
        }
      }
      copy.progress = Math.max(0, Math.min(100, p));

      // normalize date strings to ISO where possible for safer UI parsing
      const maybeDate = (v: any) => {
        if (!v) return v;
        try {
          const d = new Date(v);
          if (!isNaN(d.getTime())) return d.toISOString();
        } catch {}
        return v;
      };
      copy.dueDate = maybeDate(copy.dueDate || copy.due_date);
      copy.actualStartDate = maybeDate(copy.actualStartDate || copy.actual_start_date);
      copy.actualEndDate = maybeDate(copy.actualEndDate || copy.actual_end_date);

      return copy;
    });
  }

  // Ensure project.actualStartDate equals the earliest task actual start
  if (normalized) {
    const minActual = getMinActualStartDate(normalized);
    if (minActual) {
      normalized.actualStartDate = minActual;
    }
  }
  setDetails(normalized || null);
    } catch (err: any) {
      setError(err.message || 'Erreur lors du chargement des détails du projet');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchDetails(); }, [projectId]);

  useEffect(() => {
    const handler = (e: any) => {
      const payload = e?.detail;
      if (!payload) return;
      if (payload.projectId || payload.id) fetchDetails();
    };
    window.addEventListener('task:updated', handler as EventListener);
    return () => window.removeEventListener('task:updated', handler as EventListener);
  }, [projectId]);

  useEffect(() => {
    if (!projectId) return;
    const interval = setInterval(() => { fetchDetails(); }, 1000 * 60 * 5);
    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const msUntilMidnight = tomorrow.getTime() - now.getTime();
    const midnightTimeout = setTimeout(function midnightHandler() { fetchDetails(); setTimeout(midnightHandler, 1000 * 60 * 60 * 24); }, msUntilMidnight + 1000);
    return () => { clearInterval(interval); clearTimeout(midnightTimeout as any); };
  }, [projectId]);

  return { details, loading, error, fetchDetails };
}
