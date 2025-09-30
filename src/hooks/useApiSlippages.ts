import { useState, useEffect } from 'react';
import supabase from '../lib/supabase';
import { camelizeKeys } from '../lib/utils';

export function useApiSlippages(projectId?: number | string) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSlippages = async () => {
    setLoading(true);
    setError(null);
    try {
  let query = supabase.from('slippages').select('*');
  if (projectId) query = query.eq('project_id', projectId);
  const { data, error } = await query.order('id', { ascending: true });
      if (error) throw error;
      setItems((data || []).map((d:any)=>camelizeKeys(d)));
    } catch (err: any) {
      setError(err?.message || 'Erreur lors du chargement des glissements');
    } finally {
      setLoading(false);
    }
  };

  const addSlippage = async (s: { projectId: number | string; previousEndDate: string; newEndDate: string; reason?: string }) => {
    try {
      const payload = {
        project_id: s.projectId,
        previous_end_date: s.previousEndDate,
        new_end_date: s.newEndDate,
        reason: s.reason,
      };
      const { data, error } = await supabase.from('slippages').insert([payload]).select().single();
      if (error) throw error;
      setItems(prev => [...prev, camelizeKeys(data)]);
      return camelizeKeys(data);
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de l\'ajout du glissement');
      return null;
    }
  };

  const updateSlippage = async (id: number | string, updates: { previousEndDate?: string; newEndDate?: string; reason?: string }) => {
    try {
      const { error } = await supabase.from('slippages').update(updates).eq('id', id);
      if (error) throw error;
      await fetchSlippages();
      return true;
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la mise à jour');
      return false;
    }
  };

  const deleteSlippage = async (id: number | string) => {
    try {
      const { error } = await supabase.from('slippages').delete().eq('id', id);
      if (error) throw error;
      setItems(prev => prev.filter(i => String(i.id) !== String(id)));
      return true;
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la suppression');
      return false;
    }
  };

  useEffect(() => { fetchSlippages(); }, [projectId]);

  return { items, loading, error, fetchSlippages, addSlippage, updateSlippage, deleteSlippage };
}
