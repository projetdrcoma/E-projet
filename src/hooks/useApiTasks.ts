import { useState, useEffect } from 'react';
import supabase from '../lib/supabase';
import { camelizeKeys } from '../lib/utils';
import { persistMinActualStartDate } from '../lib/projectUtils';

export function useApiTasks(projectId: number | string | null) {
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<any>(null);

  useEffect(() => {
    if (!projectId) return;
    setLoading(true);
    supabase.from('tasks').select('*').eq('project_id', projectId).then(({ data, error }) => {
      if (error) setError(error);
      else setTasks((data || []).map((d:any)=>camelizeKeys(d)));
      setLoading(false);
    });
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
    // convert known date fields
    ['dueDate','actualStartDate','actualEndDate'].forEach(k => {
      if (copy[k] && typeof copy[k] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(copy[k])) copy[k] = new Date(copy[k]).toISOString();
    });
    return {
      name: copy.name,
      description: copy.description,
      phase: copy.phase,
      progress: copy.progress,
      due_date: copy.dueDate,
      assignee: copy.assignee,
      actual_start_date: copy.actualStartDate,
      actual_end_date: copy.actualEndDate,
      project_id: copy.projectId,
    };
  };

  const createTask = async (task: any) => {
    const bodyPayload = snakePayload(task);
    const { data, error } = await supabase.from('tasks').insert([bodyPayload]).select().single();
    if (error) {
      setError(error);
      throw error;
    }
    setTasks(prev => [...prev, camelizeKeys(data)]);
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
  setTasks(prev => prev.map(t => (String((t as any).id) === String(id) ? { ...(t as any), ...normalized } : t)));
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
    setTasks(prev => prev.filter(t => String((t as any).id) !== String(id)));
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
