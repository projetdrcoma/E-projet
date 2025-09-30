import { useState, useEffect } from 'react';
import supabase from '../lib/supabase';
import { camelizeKeys } from '../lib/utils';

export function useApiProgress(projectId?: number | string) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchProgress = async () => {
    setLoading(true);
    setError(null);
    try {
  let query = supabase.from('progress_history').select('*');
  if (projectId) query = query.eq('project_id', projectId);
  const { data, error } = await query.order('date', { ascending: true });
      if (error) throw error;
      setItems((data || []).map((d:any)=>camelizeKeys(d)));
    } catch (err: any) {
      setError(err?.message || 'Erreur lors du chargement des données d\'avancement');
    } finally {
      setLoading(false);
    }
  };

  const addPoint = async (point: { projectId: number | string; date: string; progress: number; note?: string }) => {
    try {
      const payload = { project_id: point.projectId, date: point.date, progress: point.progress, note: point.note };
      const { data, error } = await supabase.from('progress_history').insert([payload]).select().single();
      if (error) throw error;
      setItems(prev => [...prev, camelizeKeys(data)]);
      return camelizeKeys(data);
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de l\'ajout du point');
      return null;
    }
  };

  const updatePoint = async (id: number | string, updates: { date?: string; progress?: number; note?: string }) => {
    try {
  const { error } = await supabase.from('progress_history').update(updates).eq('id', id);
      if (error) throw error;
      await fetchProgress();
      return true;
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la mise à jour');
      return false;
    }
  };

  const deletePoint = async (id: number | string) => {
    try {
      const { error } = await supabase.from('progress_history').delete().eq('id', id);
      if (error) throw error;
      setItems(prev => prev.filter(i => String(i.id) !== String(id)));
      return true;
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la suppression');
      return false;
    }
  };

  useEffect(() => { fetchProgress(); }, [projectId]);

  return { items, loading, error, fetchProgress, addPoint, updatePoint, deletePoint };
}
