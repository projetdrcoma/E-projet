import { useEffect, useState } from 'react';
import supabase from '../lib/supabase';
import { Project } from '../types/project';
import { getMinActualStartDate } from '../lib/projectUtils';

// Helper: convert snake_case keys to camelCase recursively
const toCamel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
function camelizeKeys<T>(input: any): T {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) return input.map((v) => camelizeKeys(v)) as any;
  if (typeof input === 'object') {
    const out: any = {};
    Object.entries(input).forEach(([k, v]) => {
      const key = toCamel(k);
      out[key] = camelizeKeys(v);
    });
    return out as T;
  }
  return input as T;
}

export function useSupabaseProjects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchProjects = async () => {
    setLoading(true);
    setError(null);
    try {
  // include related tasks so the dashboard can compute progress/time consumed
  const { data, error } = await supabase.from('projects').select('*, tasks(*), slippages(*)');
      if (error) throw error;
      // Normalize snake_case -> camelCase for the frontend
      const normalized = (data || []).map((d: any) => {
        const p = camelizeKeys<Project>(d);
        // normalize tasks progress/dates if present
        if (Array.isArray(p.tasks)) {
          p.tasks = p.tasks.map((t:any) => {
            const copy: any = { ...t };
            // normalize progress
            const raw = copy.progress;
            let prog = 0;
            if (raw === null || raw === undefined || raw === '') prog = 0;
            else if (typeof raw === 'number') {
              if (raw > 0 && raw <= 1) prog = Math.round(raw * 100);
              else prog = Math.round(raw);
            } else if (typeof raw === 'string') {
              const s = raw.trim().replace('\u00A0','');
              if (s.includes('%')) prog = Math.round(Number(s.replace('%','').replace(',', '.')) || 0);
              else { const n = Number(s.replace(',', '.')); if (!isNaN(n)) prog = n > 0 && n <= 1 ? Math.round(n*100) : Math.round(n); }
            }
            copy.progress = Math.max(0, Math.min(100, prog));
            // normalize dates to ISO if possible (camelCase fields after camelize)
            try { if (copy.dueDate) copy.dueDate = new Date(copy.dueDate).toISOString(); } catch {}
            try { if (copy.actualStartDate) copy.actualStartDate = new Date(copy.actualStartDate).toISOString(); } catch {}
            try { if (copy.actualEndDate) copy.actualEndDate = new Date(copy.actualEndDate).toISOString(); } catch {}
            return copy;
          });
        }
        // normalize slippages minimal fields for date safety
        if (Array.isArray((p as any).slippages)) {
          (p as any).slippages = (p as any).slippages.map((s:any) => {
            const c:any = { ...s };
            try { if (c.newEndDate) c.newEndDate = new Date(c.newEndDate).toISOString(); else if (c.new_end) c.newEndDate = new Date(c.new_end).toISOString(); } catch {}
            try { if (c.dateRecorded) c.dateRecorded = new Date(c.dateRecorded).toISOString(); else if (c.date_recorded) c.dateRecorded = new Date(c.date_recorded).toISOString(); } catch {}
            return c;
          });
        }

        // set project's actualStartDate from earliest task actualStartDate
        const minActual = getMinActualStartDate(p as any);
        if (minActual) (p as any).actualStartDate = minActual as any;
        return p;
      });
      setProjects(normalized);
    } catch (err: any) {
      setError(err?.message || 'Erreur lors du chargement des projets');
    } finally {
      setLoading(false);
    }
  };

  // Helper: convert camelCase keys to snake_case for PostgREST / Supabase columns
  const toSnakeCasePayload = (obj: Record<string, any>) => {
    const out: Record<string, any> = {};
    Object.entries(obj).forEach(([k, v]) => {
      const snake = k.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
      out[snake] = v;
    });
    return out;
  };

  const addProject = async (project: Partial<Project>) => {
    setError(null);
    try {
      console.debug('Adding project payload:', project);
      const payload = toSnakeCasePayload(project as Record<string, any>);
      console.debug('Adding project payload (snake_case):', payload);
      const { data, error } = await supabase.from('projects').insert([payload]).select().single();
      if (error) {
        try { console.error('Supabase insert error:', JSON.stringify(error, null, 2)); } catch (e) { console.error('Supabase insert error (non-serializable):', error); }
        console.error('Payload was:', JSON.stringify(project, null, 2));
        throw error;
      }
      const normalized = camelizeKeys<Project>(data);
      setProjects(prev => [...prev, normalized]);
      return normalized;
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de l’ajout du projet');
      return null;
    }
  };

  const updateProject = async (id: number | string, project: Partial<Project>) => {
    setError(null);
    try {
      console.debug('Updating project id=', id, 'payload:', project);
      const payload = toSnakeCasePayload(project as Record<string, any>);
      console.debug('Updating project payload (snake_case):', payload);
      const { data, error } = await supabase.from('projects').update(payload).eq('id', id).select().single();
      if (error) {
        try { console.error('Supabase update error:', JSON.stringify(error, null, 2)); } catch (e) { console.error('Supabase update error (non-serializable):', error); }
        console.error('Payload was:', JSON.stringify(project, null, 2));
        throw error;
      }
      const normalized = camelizeKeys<Project>(data);
      setProjects(prev => prev.map(p => String(p.id) === String(id) ? normalized : p));
      return normalized;
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la modification du projet');
      return null;
    }
  };

  useEffect(() => { fetchProjects(); }, []);

  // Listen for task changes (imports / deletes) and refresh projects list
  useEffect(() => {
    const handler = (e:any) => { const payload = e?.detail; if (!payload) return; fetchProjects(); };
    window.addEventListener('task:updated', handler as EventListener);
    window.addEventListener('project:tasks:cleared', handler as EventListener);
    return () => { window.removeEventListener('task:updated', handler as EventListener); window.removeEventListener('project:tasks:cleared', handler as EventListener); };
  }, []);

  return { projects, loading, error, fetchProjects, addProject, updateProject };
}
