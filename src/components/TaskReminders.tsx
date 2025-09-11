import React, { useEffect, useState } from 'react';

const API_URL = 'http://localhost:3001';

export default function TaskReminders({ taskId }: { taskId: number | string }) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [reminderDate, setReminderDate] = useState('');
  const [note, setNote] = useState('');

  const fetchReminders = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/tasks/${taskId}/reminders`);
      const data = await res.json();
      setItems(data);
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
      await fetch(`${API_URL}/tasks/${taskId}/reminders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reminderDate, note }) });
      setReminderDate('');
      setNote('');
      setShowForm(false);
      fetchReminders();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Supprimer cette relance ?')) return;
    try {
      await fetch(`${API_URL}/tasks/${taskId}/reminders/${id}`, { method: 'DELETE' });
      fetchReminders();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="mt-3 p-3 border rounded">
      <div className="flex items-center justify-between mb-2">
        <h5 className="text-sm font-medium">Relances ({items.length})</h5>
        <div>
          <button className="text-sm text-primary underline mr-2" onClick={() => fetchReminders()} disabled={loading}>Rafraîchir</button>
          <button className="text-sm btn btn-ghost" onClick={() => setShowForm(s => !s)}>{showForm ? 'Annuler' : 'Ajouter une relance'}</button>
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
                <div>{new Date(r.reminderDate).toLocaleDateString('fr-FR')}</div>
                {r.note ? <div className="text-xs text-muted-foreground">{r.note}</div> : null}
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
