import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useApiProgress } from '@/hooks/useApiProgress';

export function ProgressList({ projectId, onChange }: { projectId: number | string; onChange?: () => void }) {
  const { items, loading, error, addPoint, updatePoint, deletePoint, fetchProgress } = useApiProgress(projectId);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ date: '', progress: 0, note: '' });

  const startAdd = () => { setEditing(null); setForm({ date: '', progress: 0, note: '' }); };
  const startEdit = (item: any) => { setEditing(item); setForm({ date: item.date, progress: item.progress, note: item.note || '' }); };

  const handleSubmit = async () => {
    if (!form.date) return;
    if (editing) {
      const ok = await updatePoint(editing.id, form);
      if (ok) { setEditing(null); fetchProgress(); onChange && onChange(); }
    } else {
      const created = await addPoint({ projectId, ...form });
      if (created) { fetchProgress(); onChange && onChange(); }
    }
  };

  const handleDelete = async (id: number) => {
    const ok = await deletePoint(id);
    if (ok) { fetchProgress(); onChange && onChange(); }
  };

  // Refresh progress list when tasks/subtasks change elsewhere in the app
  useEffect(() => {
    const handler = (e: any) => {
      const payload = e?.detail;
      // If payload contains projectId, only refresh when it matches; otherwise refresh
      if (payload && payload.projectId != null) {
        if (String(payload.projectId) === String(projectId)) fetchProgress();
      } else if (payload && payload.task && payload.task.projectId != null) {
        if (String(payload.task.projectId) === String(projectId)) fetchProgress();
      } else {
        fetchProgress();
      }
    };
    window.addEventListener('task:updated', handler as EventListener);
    return () => window.removeEventListener('task:updated', handler as EventListener);
  }, [projectId, fetchProgress]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h3 className="text-lg font-medium">Évolution Réelle</h3>
        <Button size="sm" onClick={startAdd}><span>Ajouter</span></Button>
      </div>

      <div className="space-y-2">
        {items && items.length > 0 ? items.sort((a,b)=> new Date(a.date).getTime() - new Date(b.date).getTime()).map(item => (
          <div key={item.id} className="flex items-center justify-between p-2 border rounded">
            <div>
              <div className="font-medium">{new Date(item.date).toLocaleDateString('fr-FR')}</div>
              <div className="text-sm text-muted-foreground">{item.progress}% - {item.note}</div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => startEdit(item)}>Modifier</Button>
              <Button size="sm" variant="destructive" onClick={() => handleDelete(item.id)}>Supprimer</Button>
            </div>
          </div>
        )) : <div className="text-sm text-muted-foreground">Aucun point d'avancement enregistré.</div>}
      </div>

      <div className="mt-4 p-3 border rounded space-y-2">
        <div className="grid grid-cols-3 gap-2">
          <Input type="date" value={form.date} onChange={(e:any)=>setForm(f=>({...f,date:e.target.value}))} />
          <Input type="number" min={0} max={100} value={form.progress} onChange={(e:any)=>setForm(f=>({...f,progress:Number(e.target.value)}))} />
          <Input value={form.note} onChange={(e:any)=>setForm(f=>({...f,note:e.target.value}))} placeholder="Note (optionnel)" />
        </div>
        <div className="flex gap-2 justify-end">
          <Button variant="secondary" onClick={()=>{ setEditing(null); setForm({date:'',progress:0,note:''}) }}>Annuler</Button>
          <Button onClick={handleSubmit}>{editing ? 'Enregistrer' : 'Ajouter'}</Button>
        </div>
      </div>

      {error && <div className="text-red-600">{error}</div>}
    </div>
  );
}
