import { useState, useEffect } from 'react';

const API_URL = 'http://localhost:3001';

export function useApiProgress(projectId?: number | string) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchProgress = async () => {
    setLoading(true);
    setError(null);
    try {
      const url = projectId ? `${API_URL}/progress?projectId=${projectId}` : `${API_URL}/progress`;
      const res = await fetch(url);
      const data = await res.json();
      setItems(data);
    } catch (err) {
      setError('Erreur lors du chargement des données d\'avancement');
    } finally {
      setLoading(false);
    }
  };

  const addPoint = async (point: { projectId: number | string; date: string; progress: number; note?: string }) => {
    try {
      const res = await fetch(`${API_URL}/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(point),
      });
      const created = await res.json();
      setItems(prev => [...prev, created]);
      return created;
    } catch (err) {
      setError('Erreur lors de l\'ajout du point');
      return null;
    }
  };

  const updatePoint = async (id: number | string, updates: { date?: string; progress?: number; note?: string }) => {
    try {
      const res = await fetch(`${API_URL}/progress/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      const data = await res.json();
      if (data && data.success) {
        await fetchProgress();
        return true;
      }
      return false;
    } catch (err) {
      setError('Erreur lors de la mise à jour');
      return false;
    }
  };

  const deletePoint = async (id: number | string) => {
    try {
      const res = await fetch(`${API_URL}/progress/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data && data.success) {
        setItems(prev => prev.filter(i => String(i.id) !== String(id)));
        return true;
      }
      return false;
    } catch (err) {
      setError('Erreur lors de la suppression');
      return false;
    }
  };

  useEffect(() => { fetchProgress(); }, [projectId]);

  return { items, loading, error, fetchProgress, addPoint, updatePoint, deletePoint };
}
