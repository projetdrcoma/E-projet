import React, { useState } from 'react';
import useSubtasks from '../hooks/useSubtasks';

export default function SubtaskList({ taskId }: { taskId: number | string | null }) {
  const { items, loading, error, add, toggle, remove } = useSubtasks(taskId);
  const [newTitle, setNewTitle] = useState('');
  const [weight, setWeight] = useState<number>(1);
  const [adding, setAdding] = useState(false);

  const handleAdd = async () => {
    if (!newTitle.trim()) return;
    setAdding(true);
    try {
      await add(newTitle.trim(), weight || 1);
      setNewTitle('');
      setWeight(1);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="Nouvelle sous-tâche" className="input input-sm flex-1" />
        <input value={weight} type="number" min={0.1} step={0.1} onChange={e => setWeight(Number(e.target.value))} className="input input-sm w-20" />
        <button onClick={handleAdd} className="btn btn-sm" disabled={adding}>{adding ? 'Ajout...' : 'Ajouter'}</button>
      </div>
      {loading ? <div>Chargement...</div> : null}
      {error ? <div className="text-red-500">{error}</div> : null}
      <ul className="space-y-1">
        {items.map(it => (
          <li key={it.id} className="flex items-center justify-between">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={!!it.isDone} onChange={e => toggle(it.id, e.target.checked)} />
              <span className={it.isDone ? 'line-through text-gray-500' : ''}>{it.title} <small className="text-gray-400">(w:{it.weight ?? 1})</small></span>
            </label>
            <button className="text-sm text-red-600" onClick={() => remove(it.id)}>Suppr</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
