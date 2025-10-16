import { useEffect, useState } from 'react';
import supabase from '../lib/supabase';
import { Program, Project } from '../types/project';

// Utility: camelize keys for frontend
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

// Utility: snake_case payload for PostgREST
const toSnakeCasePayload = (obj: Record<string, any>) => {
  const out: Record<string, any> = {};
  Object.entries(obj).forEach(([k, v]) => {
    const snake = k.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
    out[snake] = v;
  });
  return out;
};

export function useSupabasePrograms() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPrograms = async () => {
    setLoading(true);
    setError(null);
    try {
      // Try view with aggregates first
      let data: any[] | null = null;
      let err: any = null;
      try {
        const res: any = await supabase.from('view_program_progress').select('*');
        data = res.data; err = res.error;
      } catch (e) {}
      if (!data || err) {
        const res = await supabase.from('programmes').select('*');
        if (res.error) throw res.error;
        data = res.data || [];
        const normalized = data.map((d:any) => camelizeKeys<Program>(d));
        setPrograms(normalized);
        return;
      }
      const normalized = (data || []).map((r:any) => ({
        id: r.programme_id,
        name: r.programme_name,
        code: r.code ?? null,
        description: r.description ?? null,
        startDate: r.start_date ?? null,
        endDate: r.end_date ?? null,
        createdAt: r.created_at ?? null,
        updatedAt: r.updated_at ?? null,
        projectsCount: r.projects_count,
        totalTasks: r.total_tasks,
        programmeProgress: r.programme_progress,
      } as Program));
      setPrograms(normalized);
    } catch (e: any) {
      setError(e?.message || 'Erreur lors du chargement des programmes');
    } finally {
      setLoading(false);
    }
  };

  const addProgram = async (program: Partial<Program>) => {
    setError(null);
    try {
      const payload = toSnakeCasePayload(program as Record<string, any>);
      const { data, error } = await supabase.from('programmes').insert([payload]).select().single();
      if (error) throw error;
      const normalized = camelizeKeys<Program>(data);
      setPrograms(prev => [...prev, normalized]);
      return normalized;
    } catch (e: any) {
      setError(e?.message || 'Erreur lors de la création du programme');
      return null;
    }
  };

  const updateProgram = async (id: number | string, program: Partial<Program>) => {
    setError(null);
    try {
      const payload = toSnakeCasePayload(program as Record<string, any>);
      const { data, error } = await supabase.from('programmes').update(payload).eq('id', id).select().single();
      if (error) throw error;
      const normalized = camelizeKeys<Program>(data);
      setPrograms(prev => prev.map(p => String(p.id) === String(id) ? normalized : p));
      return normalized;
    } catch (e: any) {
      setError(e?.message || 'Erreur lors de la modification du programme');
      return null;
    }
  };

  const deleteProgram = async (id: number | string) => {
    setError(null);
    try {
      const { error } = await supabase.from('programmes').delete().eq('id', id);
      if (error) throw error;
      setPrograms(prev => prev.filter(p => String(p.id) !== String(id)));
      return true;
    } catch (e: any) {
      setError(e?.message || 'Erreur lors de la suppression du programme');
      return false;
    }
  };

  const getProgram = async (id: number | string) => {
    setError(null);
    try {
      // Program base
      const { data: prog, error } = await supabase.from('programmes').select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      const program = prog ? camelizeKeys<Program>(prog) : null;
      // Child projects
      const { data: projs, error: e2 } = await supabase.from('projects').select('*, tasks(*)').eq('program_id', id);
      if (e2) throw e2;
      const projects = (projs || []).map((p:any) => camelizeKeys<Project>(p));
      return { program, projects } as { program: Program | null, projects: Project[] };
    } catch (e: any) {
      setError(e?.message || 'Erreur lors du chargement du programme');
      return { program: null, projects: [] };
    }
  };

  useEffect(() => { fetchPrograms(); }, []);

  return { programs, loading, error, fetchPrograms, addProgram, updateProgram, deleteProgram, getProgram };
}
