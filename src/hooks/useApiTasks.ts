import { useState, useEffect } from 'react';
import supabase from '../lib/supabase';
import { camelizeKeys } from '../lib/utils';
import { persistMinActualStartDate } from '../lib/projectUtils';

export function useApiTasks(projectId: number | string | null) {
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<any>(null);

  const fetchTasks = async (pid: number | string | null) => {
    if (!pid) return;
    setLoading(true);
    const { data, error } = await supabase.from('tasks').select('*').eq('project_id', pid);
    if (error) setError(error);
    else setTasks((data || []).map((d: any) => camelizeKeys(d)));
    setLoading(false);
  };

  useEffect(() => {
    fetchTasks(projectId);
  }, [projectId]);

  const normalizeDates = (obj: any) => {
    const copy = { ...obj };
    // accept camelCase and snake_case date fields
    const mapping: [string, string][] = [['dueDate','due_date'], ['actualStartDate','actual_start_date'], ['actualEndDate','actual_end_date']];
    mapping.forEach(([camel, snake]) => {
      const val = copy[camel] || copy[snake];
      if (val && typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) {
        copy[camel] = new Date(val).toISOString();
        copy[snake] = new Date(val).toISOString();
      }
    });
    return copy;
  };

  const snakePayload = (taskObj: any) => {
    const copy = { ...taskObj };
    // Normalize progress
    const progressNum = Number(copy.progress);

    // Normalize date fields: accept 'YYYY-MM-DD' and ISO; drop empty strings
    const toIsoOrNull = (v: any) => {
      if (!v) return null;
      if (typeof v === 'string') {
        const s = v.trim();
        if (!s) return null;
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(s).toISOString();
        // if already ISO-like, keep as is; else let backend validate
        return s;
      }
      return v;
    };

    const dueISO = toIsoOrNull(copy.dueDate);
    const startISO = toIsoOrNull(copy.actualStartDate);
    const endISO = toIsoOrNull(copy.actualEndDate);

    // Build payload only with defined (non-null) fields to avoid PostgREST 'columns' on missing cols
    const payload: Record<string, any> = {
      name: copy.name,
      description: copy.description,
      phase: copy.phase,
      progress: isNaN(progressNum) ? 0 : progressNum,
      assignee: copy.assignee,
      project_id: copy.projectId,
    };
    if (dueISO) payload.due_date = dueISO;
    if (startISO) payload.actual_start_date = startISO;
    if (endISO) payload.actual_end_date = endISO;

    return payload;
  };

  const createTask = async (task: any) => {
    const bodyPayload = snakePayload(task);
    const { data, error } = await supabase.from('tasks').insert([bodyPayload]).select().single();
    if (error) {
      setError(error);
      throw error;
    }
    // Ensure fresh list from server (triggers UI refresh reliably)
    await fetchTasks(projectId);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: data }));
    try { await persistMinActualStartDate(data.project_id ?? data.projectId ?? null); } catch (e) { console.warn('persist min after create failed', e); }
    return camelizeKeys(data);
  };

  const updateTask = async (id: number | string, updates: any) => {
    try {
      const bodyPayload = snakePayload(updates);
      const { data, error } = await supabase.from('tasks').update(bodyPayload).eq('id', id).select().single();
      if (error) throw error;
  const normalized = camelizeKeys(data) as any;
  // Refetch to avoid any stale state or partial payload merges
  await fetchTasks(projectId);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: normalized }));
    try { await persistMinActualStartDate(normalized.project_id ?? normalized.projectId ?? null); } catch (e) { console.warn('persist min after update failed', e); }
      return normalized;
    } catch (e) { console.warn('Failed to update task', e); }
  };

  const deleteTask = async (id: number | string) => {
    // delete and return the deleted row so we can know the project_id
    const { data, error } = await supabase.from('tasks').delete().eq('id', id).select();
    if (error) {
      setError(error);
      throw error;
    }
    const deleted = Array.isArray(data) ? data[0] : data;
    const projectId = deleted?.project_id ?? deleted?.projectId ?? null;
    await fetchTasks(projectId);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: { id, projectId } }));
    try { await persistMinActualStartDate(projectId); } catch (e) { console.warn('persist min after delete failed', e); }
  };

  useEffect(() => {
    const handler = (e: any) => {
      const task = e?.detail;
      if (!task) return;
      setTasks(prev => prev.map(t => (String((t as any).id) === String(task.id) ? { ...(t as any), ...(task as any) } : t)));
    };
    window.addEventListener('task:updated', handler as EventListener);
    return () => window.removeEventListener('task:updated', handler as EventListener);
  }, []);

  return { tasks, loading, error, createTask, updateTask, deleteTask };
}
