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
      const newItem = camelizeKeys(data);
      // replace temp with real item and compute progress from latest state
      setItems(prev => {
        const nxt = prev.map(i => (i.id === (temp as any).id ? newItem : i));
        try {
          const cur = (nxt as any[]);
          const totalW = cur.reduce((s:any, it:any) => s + (Number(it.weight) || 0), 0) || 1;
          const doneW = cur.reduce((s:any, it:any) => s + ((Number(it.is_done) === 1 ? Number(it.weight) : 0)), 0);
          const progress = Math.round((doneW / totalW) * 100);
          if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: { id: Number(taskId), progress } }));
        } catch (e) {
          // non-fatal
        }
        return nxt;
      });
      return newItem;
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
      // Update local item with returned data and compute progress from latest state
      const updated = camelizeKeys(data) as any;
      setItems(prev => {
        const nxt = prev.map(i => (i.id === id ? updated : i));
        try {
          const cur = (nxt as any[]);
          const totalW = cur.reduce((s:any, it:any) => s + (Number(it.weight) || 0), 0) || 1;
          const doneW = cur.reduce((s:any, it:any) => s + ((Number(it.is_done) === 1 ? Number(it.weight) : 0)), 0);
          const progress = Math.round((doneW / totalW) * 100);
          const parent = (updated as any).task_id || (nxt.find((i:any) => i.id === id)?.task_id) || taskId;
          if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: { id: parent ? Number(parent) : null, progress } }));
        } catch (e) {
          console.warn('Could not compute task progress locally', e);
        }
        return nxt;
      });
      return updated;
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
      // compute progress locally from remaining items and broadcast (use latest state)
      setItems(prev => {
        const nxt = prev.filter(i => i.id !== id);
        try {
          const cur = (nxt as any[]);
          const totalW = cur.reduce((s:any, it:any) => s + (Number(it.weight) || 0), 0) || 1;
          const doneW = cur.reduce((s:any, it:any) => s + ((Number(it.is_done) === 1 ? Number(it.weight) : 0)), 0);
          const progress = Math.round((doneW / totalW) * 100);
          if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: { id: taskId ? Number(taskId) : null, progress } }));
        } catch (e) {
          // non-fatal
        }
        return nxt;
      });
      return true;
    } catch (e) {
      setItems(before);
      throw e;
    }
  };

  return { items, loading, error, fetchSubtasks, add, toggle, remove };
}
