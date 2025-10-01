import { useState, useEffect } from 'react';
import supabase from '../lib/supabase';
import { camelizeKeys } from '../lib/utils';

export default function useSubtasks(taskId: number | string | null) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSubtasks = async () => {
    if (!taskId) return;
    setLoading(true);
    try {
  const { data, error } = await supabase.from('subtasks').select('*').eq('task_id', taskId).order('id', { ascending: true });
      if (error) throw error;
      setItems((data || []).map((d:any)=>camelizeKeys(d)));
    } catch (e: any) {
      setError(e.message || 'Erreur');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubtasks();
  }, [taskId]);

  const add = async (title: string, weight: number = 1) => {
    if (!taskId) return null;
    // optimistic
    const temp = { id: Math.random() * -1, title, is_done: 0, weight, task_id: taskId };
    setItems(prev => [...prev, temp]);
    try {
      const { data } = await supabase.from('subtasks').insert([{ title, weight, task_id: taskId }]).select().single();
      await fetchSubtasks();
      // fetch parent task and broadcast update so project detail can refresh
      try {
  const { data: taskData } = await supabase.from('tasks').select('*').eq('id', taskId).maybeSingle();
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: camelizeKeys(taskData) }));
      } catch (e) {
        // non-fatal
      }
      return camelizeKeys(data);
    } catch (e) {
      await fetchSubtasks();
      throw e;
    }
  };

  const toggle = async (id: number, isDone: boolean) => {
    // optimistic update
    setItems(prev => prev.map(i => i.id === id ? { ...i, is_done: isDone ? 1 : 0 } : i));
    try {
      const { data } = await supabase.from('subtasks').update({ is_done: isDone ? 1 : 0 }).eq('id', id).select().single();
      // Fetch parent task to get updated progress and broadcast
      try {
  const parent = items.find(i => i.id === id)?.task_id || taskId;
        let taskData = null;
        if (parent) {
    const { data: tData } = await supabase.from('tasks').select('*').eq('id', parent).maybeSingle();
          taskData = camelizeKeys(tData);
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('task:updated', { detail: taskData }));
        }
      } catch (e) {
        console.warn('Could not fetch parent task after subtask toggle', e);
      }
      return camelizeKeys(data);
    } catch (e) {
      await fetchSubtasks();
      throw e;
    }
  };

  const remove = async (id: number) => {
    // optimistic
    const before = items;
    setItems(prev => prev.filter(i => i.id !== id));
    try {
      const { error } = await supabase.from('subtasks').delete().eq('id', id);
      if (error) throw error;
      // fetch parent task and broadcast update so project detail can refresh
      try {
  const { data: taskData } = await supabase.from('tasks').select('*').eq('id', taskId).maybeSingle();
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: camelizeKeys(taskData) }));
      } catch (e) {
        // non-fatal
      }
      return true;
    } catch (e) {
      setItems(before);
      throw e;
    }
  };

  return { items, loading, error, fetchSubtasks, add, toggle, remove };
}
