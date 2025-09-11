import { useState, useEffect } from 'react';

const API_URL = 'http://localhost:3001';

export function useApiSlippages(projectId?: number | string) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSlippages = async () => {
    setLoading(true);
    setError(null);
    try {
      const url = projectId ? `${API_URL}/slippages?projectId=${projectId}` : `${API_URL}/slippages`;
      const res = await fetch(url);
      const data = await res.json();
      setItems(data);
    } catch (err) {
      setError('Erreur lors du chargement des glissements');
    } finally {
      setLoading(false);
    }
  };

  const addSlippage = async (s: { projectId: number | string; previousEndDate: string; newEndDate: string; reason?: string }) => {
    try {
      const res = await fetch(`${API_URL}/slippages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(s),
      });
      const created = await res.json();
      setItems(prev => [...prev, created]);
      return created;
    } catch (err) {
      setError('Erreur lors de l\'ajout du glissement');
      return null;
    }
  };

  const updateSlippage = async (id: number | string, updates: { previousEndDate?: string; newEndDate?: string; reason?: string }) => {
    try {
      const res = await fetch(`${API_URL}/slippages/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      const data = await res.json();
      if (data && data.success) {
        await fetchSlippages();
        return true;
      }
      return false;
    } catch (err) {
      setError('Erreur lors de la mise à jour');
      return false;
    }
  };

  const deleteSlippage = async (id: number | string) => {
    try {
      const res = await fetch(`${API_URL}/slippages/${id}`, { method: 'DELETE' });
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

  useEffect(() => { fetchSlippages(); }, [projectId]);

  return { items, loading, error, fetchSlippages, addSlippage, updateSlippage, deleteSlippage };
}
