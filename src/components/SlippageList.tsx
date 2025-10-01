import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useApiSlippages } from '@/hooks/useApiSlippages';

export function SlippageList({ projectId, project, onChange }: { projectId: number | string; project?: any; onChange?: () => void }) {
  const { items, loading, error, addSlippage, updateSlippage, deleteSlippage, fetchSlippages } = useApiSlippages(projectId);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ previousEndDate: '', newEndDate: '', reason: '' });

  // Helper to get ISO date (yyyy-mm-dd) from project's plannedEndDate
  const isoFrom = (dStr?: string) => {
    if (!dStr) return '';
    const d = new Date(dStr);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().slice(0,10);
  };

  // When project loads or changes, prefill previousEndDate for create mode
  useEffect(() => {
    if (!editing) {
      // If there are existing slippages, default previousEndDate to the last slippage's new end
      const last = items && items.length > 0 ? items[items.length - 1] : null;
      const planned = last && last.newEndDate ? isoFrom(last.newEndDate) : (project && project.plannedEndDate ? isoFrom(project.plannedEndDate) : '');
      setForm(f => ({ ...f, previousEndDate: planned }));
    }
  }, [project, editing, items]);

  const startAdd = () => {
    // Prepare form for creation (previousEndDate already set by effect)
    setEditing(null);
    setForm(f => ({ ...f, newEndDate: '', reason: '' }));
  };
  const startEdit = (item: any) => { setEditing(item); setForm({ previousEndDate: item.previousEndDate, newEndDate: item.newEndDate, reason: item.reason || '' }); };

  const handleSubmit = async () => {
    if (!form.previousEndDate || !form.newEndDate) return;
    if (editing) {
      const ok = await updateSlippage(editing.id, form);
      if (ok) { setEditing(null); fetchSlippages(); onChange && onChange(); }
    } else {
      const created = await addSlippage({ projectId, ...form });
      if (created) { fetchSlippages(); onChange && onChange(); }
    }
  };

  const handleDelete = async (id: number) => {
    const ok = await deleteSlippage(id);
    if (ok) { fetchSlippages(); onChange && onChange(); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h3 className="text-lg font-medium">Glissements</h3>
        <Button size="sm" onClick={startAdd}><span>Ajouter</span></Button>
      </div>

      <div className="space-y-2">
        {items && items.length > 0 ? items.sort((a:any,b:any)=> new Date(a.dateRecorded).getTime() - new Date(b.dateRecorded).getTime()).map(item => (
          <div key={item.id} className="flex items-center justify-between p-2 border rounded">
            <div>
              <div className="font-medium">{new Date(item.dateRecorded).toLocaleDateString('fr-FR')}</div>
              <div className="text-sm text-muted-foreground">De {new Date(item.previousEndDate).toLocaleDateString('fr-FR')} à {new Date(item.newEndDate).toLocaleDateString('fr-FR')} ({item.days} jours) - {item.reason}</div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => startEdit(item)}>Modifier</Button>
              <Button size="sm" variant="destructive" onClick={() => handleDelete(item.id)}>Supprimer</Button>
            </div>
          </div>
        )) : <div className="text-sm text-muted-foreground">Aucun glissement enregistré.</div>}
      </div>

      <div className="mt-4 p-3 border rounded space-y-2">
        <div className="grid grid-cols-3 gap-2">
          {/* previousEndDate is derived from project's planned end date and locked when creating */}
          <Input type="date" value={form.previousEndDate || (project ? isoFrom(project.plannedEndDate) : '')} disabled={!editing} onChange={(e:any)=>setForm(f=>({...f,previousEndDate:e.target.value}))} />
          <Input type="date" value={form.newEndDate} onChange={(e:any)=>setForm(f=>({...f,newEndDate:e.target.value}))} />
          <Input value={form.reason} onChange={(e:any)=>setForm(f=>({...f,reason:e.target.value}))} placeholder="Raison (optionnel)" />
        </div>
        <div className="flex gap-2 justify-end">
          <Button variant="secondary" onClick={()=>{ setEditing(null); setForm({previousEndDate:'',newEndDate:'',reason:''}) }}>Annuler</Button>
          <Button onClick={handleSubmit}>{editing ? 'Enregistrer' : 'Ajouter'}</Button>
        </div>
      </div>

      {error && <div className="text-red-600">{error}</div>}
    </div>
  );
}
