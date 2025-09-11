import { useState, useEffect } from 'react';

const API_URL = 'http://localhost:3001';

export default function useSubtasks(taskId: number | string | null) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSubtasks = async () => {
    if (!taskId) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/tasks/${taskId}/subtasks`);
      const data = await res.json();
      setItems(data);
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
    const temp = { id: Math.random() * -1, title, isDone: 0, weight };
    setItems(prev => [...prev, temp]);
    try {
      const res = await fetch(`${API_URL}/tasks/${taskId}/subtasks`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, weight }) });
      const data = await res.json();
      await fetchSubtasks();
      // fetch parent task and broadcast update so project detail can refresh
      try {
        const tRes = await fetch(`${API_URL}/tasks/${taskId}`);
        if (tRes.ok) {
          const taskData = await tRes.json();
          if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: taskData }));
        }
      } catch (e) {
        // non-fatal
      }
      return data;
    } catch (e) {
      await fetchSubtasks();
      throw e;
    }
  };

  const toggle = async (id: number, isDone: boolean) => {
    // optimistic update
    setItems(prev => prev.map(i => i.id === id ? { ...i, isDone: isDone ? 1 : 0 } : i));
    try {
      const res = await fetch(`${API_URL}/subtasks/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isDone: isDone ? 1 : 0 }) });
      const data = await res.json();
      // Fetch parent task to get updated progress and broadcast
      try {
        // get parent from the local items state
        const parent = items.find(i => i.id === id)?.taskId;
        let taskData = null;
        if (parent) {
          const tRes = await fetch(`${API_URL}/tasks/${parent}`);
          if (tRes.ok) taskData = await tRes.json();
        }
        // dispatch a global event so listeners can refresh
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('task:updated', { detail: taskData }));
        }
      } catch (e) {
        // non-fatal
        console.warn('Could not fetch parent task after subtask toggle', e);
      }
      return data;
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
      const res = await fetch(`${API_URL}/subtasks/${id}`, { method: 'DELETE' });
      const data = await res.json();
      // fetch parent task and broadcast update so project detail can refresh
      try {
        const tRes = await fetch(`${API_URL}/tasks/${taskId}`);
        if (tRes.ok) {
          const taskData = await tRes.json();
          if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: taskData }));
        }
      } catch (e) {
        // non-fatal
      }
      return data;
    } catch (e) {
      setItems(before);
      throw e;
    }
  };

  return { items, loading, error, fetchSubtasks, add, toggle, remove };
}
