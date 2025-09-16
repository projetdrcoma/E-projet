import { useState, useEffect } from 'react';

const API_URL = 'http://localhost:3001';

export function useApiTasks(projectId) {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Fetch tasks
  useEffect(() => {
    if (!projectId) return;
    setLoading(true);
    fetch(`${API_URL}/tasks?projectId=${projectId}`)
      .then(res => res.json())
      .then(data => {
        setTasks(data);
        setLoading(false);
      })
      .catch(e => {
        setError(e);
        setLoading(false);
      });
  }, [projectId]);

  // Create task
  const createTask = async (task) => {
    // normalize date-only values to ISO strings (end of day for actualEndDate)
    const normalizeDates = (obj:any) => {
      const copy = { ...obj };
      ['dueDate','actualStartDate','actualEndDate'].forEach(k => {
        if (copy[k] && typeof copy[k] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(copy[k])) {
          // assume local midnight -> convert to ISO
          copy[k] = new Date(copy[k]).toISOString();
        }
      });
      return copy;
    };
    const bodyPayload = normalizeDates(task);
    const res = await fetch(`${API_URL}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload)
    });
    const newTask = await res.json();
    setTasks(prev => [...prev, newTask]);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: newTask }));
    return newTask;
  };

  // Update task
  const updateTask = async (id, updates) => {
    try {
      const normalizeDates = (obj:any) => {
        const copy = { ...obj };
        ['dueDate','actualStartDate','actualEndDate'].forEach(k => {
          if (copy[k] && typeof copy[k] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(copy[k])) {
            copy[k] = new Date(copy[k]).toISOString();
          }
        });
        return copy;
      };
      const bodyPayload = normalizeDates(updates);
      const res = await fetch(`${API_URL}/tasks/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload)
      });
      const payload = await res.json();
      const task = payload && payload.task ? payload.task : { id, ...updates };
      setTasks(prev => prev.map(t => t.id === id ? { ...t, ...task } : t));
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: task }));
    } catch (e) {
      console.warn('Failed to update task', e);
    }
  };

  // Delete task
  const deleteTask = async (id) => {
    await fetch(`${API_URL}/tasks/${id}`, { method: 'DELETE' });
    setTasks(prev => prev.filter(t => t.id !== id));
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: { id } }));
  };

  // Listen for global updates from subtasks toggles
  useEffect(() => {
    const handler = (e: any) => {
      const task = e?.detail;
      if (!task) return;
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, ...task } : t));
    };
    window.addEventListener('task:updated', handler as EventListener);
    return () => window.removeEventListener('task:updated', handler as EventListener);
  }, []);

  return { tasks, loading, error, createTask, updateTask, deleteTask };
}
