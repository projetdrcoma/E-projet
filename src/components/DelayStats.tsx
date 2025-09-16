import React, { useEffect, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, Cell } from 'recharts';

export default function DelayStats({ projectId }: { projectId: any }) {
  const [data, setData] = useState<any[]>([]);
  useEffect(() => {
    if (!projectId) return;
    fetch(`http://localhost:3001/projects/${projectId}/delay-stats`).then(r => r.json()).then(setData).catch(() => setData([]));
  }, [projectId]);

  if (!data || data.length === 0) {
    return <div className="text-sm text-muted-foreground">Aucun motif de retard enregistré pour ce projet.</div>;
  }

  const colors = ['#ef4444', '#f59e0b', '#3b82f6', '#10b981', '#8b5cf6', '#64748b'];

  return (
    <div style={{ width: '100%', height: 240 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
          <XAxis type="number" />
          <YAxis dataKey="label" type="category" width={180} />
          <Tooltip />
          <Legend />
          <Bar dataKey="countTasks" name="Tâches affectées">
            {data.map((entry, idx) => (
              <Cell key={`c-${idx}`} fill={colors[idx % colors.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
