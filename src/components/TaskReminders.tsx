import React, { useEffect, useState } from 'react';
import supabase from '../lib/supabase';
import { camelizeKeys } from '../lib/utils';

export default function TaskReminders({ taskId }: { taskId: number | string }) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [reminderDate, setReminderDate] = useState('');
  const [note, setNote] = useState('');

  const fetchReminders = async () => {
    setLoading(true);
    try {
  const { data, error } = await supabase.from('reminders').select('*').eq('task_id', taskId).order('id', { ascending: true });
      if (error) throw error;
      setItems((data || []).map((d:any)=>camelizeKeys(d)));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!taskId) return;
    fetchReminders();
  }, [taskId]);

  const handleAdd = async () => {
    if (!reminderDate) return;
    try {
  const { data } = await supabase.from('reminders').insert([{ task_id: taskId, reminder_date: reminderDate, note }]).select().single();
      setReminderDate('');
      setNote('');
      setShowForm(false);
      fetchReminders();
      return camelizeKeys(data);
    } catch (e) {
      console.error(e);
    }
  };

  const addQuick = async (offsetDays: number) => {
    try {
      const d = new Date();
      d.setDate(d.getDate() + offsetDays);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const dateStr = `${yyyy}-${mm}-${dd}`;
      const { error } = await supabase.from('reminders').insert([{ task_id: taskId, reminder_date: dateStr, note: '' }]);
      if (error) throw error;
      fetchReminders();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Supprimer cette relance ?')) return;
    try {
  const { error } = await supabase.from('reminders').delete().eq('id', id);
      if (error) throw error;
      fetchReminders();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="mt-3 p-3 border rounded">
      <div className="flex items-center justify-between mb-2">
        <h5 className="text-sm font-medium">Relances ({items.length})</h5>
        <div className="flex items-center gap-2">
          <button className="text-xs text-primary underline" onClick={() => fetchReminders()} disabled={loading}>Rafraîchir</button>
          <span className="text-xs text-muted-foreground">|</span>
          <button className="text-xs px-2 py-1 border rounded" onClick={() => addQuick(0)}>Aujourd'hui</button>
          <button className="text-xs px-2 py-1 border rounded" onClick={() => addQuick(1)}>+1j</button>
          <button className="text-xs px-2 py-1 border rounded" onClick={() => addQuick(7)}>+7j</button>
          <button className="text-xs px-2 py-1 border rounded" onClick={() => addQuick(14)}>+14j</button>
          <span className="text-xs text-muted-foreground">|</span>
          <button className="text-xs text-primary underline" onClick={() => setShowForm(s => !s)}>{showForm ? 'Annuler' : 'Ajouter une relance'}</button>
        </div>
      </div>

      {showForm && (
        <div className="space-y-2 mb-3">
          <div>
            <label className="text-xs">Date de relance</label>
            <input type="date" value={reminderDate} onChange={e => setReminderDate(e.target.value)} className="w-full border px-2 py-1 rounded" />
          </div>
          <div>
            <label className="text-xs">Note</label>
            <input value={note} onChange={e => setNote(e.target.value)} className="w-full border px-2 py-1 rounded" />
          </div>
          <div className="flex justify-end">
            <button className="btn btn-primary" onClick={handleAdd}>Enregistrer</button>
          </div>
        </div>
      )}

      {loading ? <div>Chargement...</div> : (
        <ul className="space-y-2">
          {items.map(r => (
            <li key={r.id} className="flex items-center justify-between">
              <div className="text-sm">
                <div>{formatDateSafe(r.reminderDate)}</div>
                { (r.note || r.note === '') ? <div className="text-xs text-muted-foreground">{r.note}</div> : null }
              </div>
              <div>
                <button className="text-xs text-red-600" onClick={() => handleDelete(r.id)}>Suppr</button>
              </div>
            </li>
          ))}
          {items.length === 0 && <li className="text-xs text-muted-foreground">Aucune relance enregistrée</li>}
        </ul>
      )}
    </div>
  );
}

function formatDateSafe(d: any) {
  try {
    if (!d) return '—';
    const date = new Date(d);
    if (isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('fr-FR');
  } catch (e) {
    return '—';
  }
}
