import React, { useEffect, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, Cell } from 'recharts';


export default function DelayStats({ projectId }: { projectId: any }) {
  const [data, setData] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!projectId) return;
    (async () => {
      try {
        const supabase = (await import('../lib/supabase')).default;

        // Try the convenient view/table first. If it doesn't exist (404) we compute the stats client-side
        const { data: rows, error } = await supabase.from('delay_stats').select('*').eq('project_id', projectId);
        if (error) {
          console.warn('DelayStats: supabase error when querying delay_stats', error);

          // fallback: try to compute from task_delays + tasks (+ reasons if available)
          try {
            // attempt a joined select (works if foreign keys/relationships are configured)
            const { data: joined, error: joinErr } = await supabase
              .from('task_delays')
              // Use actual table names for embeds based on FKs: tasks, delay_reasons
              .select('id,task_id,reason_id,days_impact,note, tasks(id,project_id), delay_reasons(id,label)');

            let delays: any[] | null = null;

            if (!joinErr && joined) {
              delays = (joined as any[]).filter((d) => {
                const t = (d as any).tasks;
                return t && (t.project_id || t.project_id === 0) ? String(t.project_id) === String(projectId) : false;
              }).map((d: any) => ({
                ...d,
                reason: d?.delay_reasons?.label,
              }));
            } else {
              // if joined select failed, fetch minimal data and join client-side
              const [{ data: rawDelays, error: dErr }, { data: tasks, error: tErr }, { data: reasons, error: rErr }] = await Promise.all([
                supabase.from('task_delays').select('*'),
                supabase.from('tasks').select('id,project_id'),
                supabase.from('delay_reasons').select('id,label'),
              ]);

              if (dErr || tErr) {
                const msg = `Erreur lors du calcul des statistiques de retard (${dErr?.message || ''} ${tErr?.message || ''})`;
                console.warn('DelayStats fallback fetch errors', dErr, tErr, rErr);
                setError(msg);
                setData([]);
                return;
              }

              const taskById: Record<string, any> = {};
              (tasks || []).forEach((t: any) => { taskById[String(t.id)] = t; });
              const reasonsById: Record<string, any> = {};
              (reasons || []).forEach((r: any) => { reasonsById[String(r.id)] = r; });

              delays = (rawDelays || []).filter((d: any) => {
                const task = taskById[String(d.task_id)];
                return task && String(task.project_id) === String(projectId);
              }).map((d: any) => ({ ...d, reason: reasonsById[String(d.reason_id)]?.label }));
            }

            // aggregate by reason label / id
            const map: Record<string, { label: string; tasks: Set<any> }> = {};
            (delays || []).forEach((d: any) => {
              const reasonLabel = d.reason || d.reason_label || String(d.reason_id || '—');
              if (!map[reasonLabel]) map[reasonLabel] = { label: reasonLabel, tasks: new Set() };
              if (d.task_id != null) map[reasonLabel].tasks.add(String(d.task_id));
            });

            const computed = Object.values(map).map((v) => ({ label: v.label, count: v.tasks.size }));
            setData(computed);
            setError(null);
            return;
          } catch (fallbackErr: any) {
            console.warn('DelayStats: fallback computation failed', fallbackErr);
            setError(fallbackErr?.message || String(fallbackErr));
            setData([]);
            return;
          }
        }

        // success reading delay_stats view
        setData(rows || []);
        setError(null);
      } catch (e: any) {
        console.warn('Could not load delay stats from Supabase', e);
        setError(e?.message || String(e));
        setData([]);
      }
    })();
  }, [projectId]);

  // normalize possible snake_case / camelCase columns from the view or computed data
  const normalized = (data || []).map((r) => ({
    label: r.label || r.reason_label || r.reason || r.name || '—',
    count: r.count_tasks || r.countTasks || r.count || r.count || 0,
  }));

  if (error) {
    return <div className="text-sm text-muted-foreground">Impossible de charger les statistiques: {error}</div>;
  }

  if (!normalized || normalized.length === 0) {
    return <div className="text-sm text-muted-foreground">Aucun motif de retard enregistré pour ce projet.</div>;
  }

  const colors = ['#ef4444', '#f59e0b', '#3b82f6', '#10b981', '#8b5cf6', '#64748b'];

  return (
    <div style={{ width: '100%', height: 240 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={normalized} layout="vertical" margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
          <XAxis type="number" />
          <YAxis dataKey="label" type="category" width={180} />
          <Tooltip />
          <Legend />
          <Bar dataKey="count" name="Tâches affectées">
            {normalized.map((entry, idx) => (
              <Cell key={`c-${idx}`} fill={colors[idx % colors.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
