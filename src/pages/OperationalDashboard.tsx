import React from 'react';
import supabase from '@/lib/supabase';
import { camelizeKeys } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, Clock, CheckCircle, Bell, Filter } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LabelList } from 'recharts';
import { Link } from 'react-router-dom';
import { CenteredSpinner } from '@/components/ui/spinner';

type AnyTask = {
  id: number | string;
  name: string;
  description?: string;
  progress?: number;
  dueDate?: string | null;
  actualStartDate?: string | null;
  actualEndDate?: string | null;
  assignee?: string | null;
  projectId?: number | string;
};

export default function OperationalDashboard() {
  const [tasks, setTasks] = React.useState<AnyTask[]>([]);
  const [projects, setProjects] = React.useState<any[]>([]);
  const [risks, setRisks] = React.useState<any[]>([]);
  const [ebs, setEbs] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [managerFilter, setManagerFilter] = React.useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = React.useState<string>('all');
  const [dueSoonThreshold, setDueSoonThreshold] = React.useState<number>(3);
  const [watchWindowDays, setWatchWindowDays] = React.useState<number>(14);
  const [longDurationDays, setLongDurationDays] = React.useState<number>(30);
  const [startSoonThreshold, setStartSoonThreshold] = React.useState<number>(7);

  React.useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        const [{ data: t }, { data: p }, { data: r }, { data: ebd }] = await Promise.all([
          supabase.from('tasks').select('*'),
          // fetch project core fields + dates + type + status and related slippages
          supabase.from('projects').select('id, name, project_manager, department, planned_start_date, planned_end_date, actual_end_date, type, status, slippages(*)'),
          supabase.from('risks').select('*'),
          supabase.from('ebs').select('*'),
        ]);
        if (!mounted) return;
        setTasks((t || []).map((row: any) => camelizeKeys<any>(row)));
        setProjects((p || []).map((row: any) => camelizeKeys<any>(row)));
  setRisks((r || []).map((row: any) => camelizeKeys<any>(row)));
  setEbs((ebd || []).map((row: any) => camelizeKeys<any>(row)));
      } catch (e) {
        console.warn('OperationalDashboard: load failed', e);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const projById = React.useMemo(() => {
    const map = new Map<string, any>();
    projects.forEach((p: any) => map.set(String(p.id), p));
    return map;
  }, [projects]);

  const managers = React.useMemo(() => {
    const list = projects
      .map((p:any) => (p.projectManager ? String(p.projectManager).trim() : ''))
      .filter((v:string) => !!v);
    return Array.from(new Set(list)).sort((a,b) => a.localeCompare(b, 'fr'));
  }, [projects]);

  const departments = React.useMemo(() => {
    const list = projects
      .map((p:any) => (p.department ? String(p.department).trim() : ''))
      .filter((v:string) => !!v);
    return Array.from(new Set(list)).sort((a,b) => a.localeCompare(b, 'fr'));
  }, [projects]);

  const projectIdMatchesFilter = (pid: number | string | undefined | null): boolean => {
    if (!pid) return false;
    const p = projById.get(String(pid));
    if (!p) return false;
    const pm = (p.projectManager ? String(p.projectManager).trim().toLowerCase() : '');
    const mf = (managerFilter ? String(managerFilter).trim().toLowerCase() : 'all');
    const dep = (p.department ? String(p.department).trim().toLowerCase() : '');
    const df = (departmentFilter ? String(departmentFilter).trim().toLowerCase() : 'all');
    const managerOk = (mf === 'all') || (pm === mf);
    const deptOk = (df === 'all') || (dep === df);
    return managerOk && deptOk;
  };

  const now = new Date();
  const toDate = (v?: string | null) => {
    if (!v) return null;
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
  };

  // Derivations
  const withMetrics = React.useMemo(() => {
    return (tasks || [])
      .filter((t:any) => projectIdMatchesFilter((t as any).projectId ?? (t as any).project_id))
      .map((t) => {
      const due = toDate(t.dueDate as any);
      const start = toDate(t.actualStartDate as any);
      const end = toDate(t.actualEndDate as any);
      const progress = Number(t.progress || 0);
      // duration days = from start to end (or now if not finished)
      let durationDays = 0;
      if (start) {
        const endRef = end || now;
        durationDays = Math.max(0, Math.round((endRef.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
      }
      // delay days
      let delayDays = 0;
      if (due) {
        if (progress < 100 && now > due) {
          delayDays = Math.max(0, Math.round((now.getTime() - due.getTime()) / (1000 * 60 * 60 * 24)));
        } else if (progress >= 100 && end && end > due) {
          delayDays = Math.max(0, Math.round((end.getTime() - due.getTime()) / (1000 * 60 * 60 * 24)));
        }
      }
      // due soon within N days
      const daysUntilDue = due ? Math.floor((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : null;
      return { ...t, durationDays, delayDays, daysUntilDue } as AnyTask & { durationDays: number; delayDays: number; daysUntilDue: number | null };
    });
  }, [tasks, managerFilter, departmentFilter, projects]);

    

  const totalTasks = withMetrics.length;
  const overdueTasks = withMetrics.filter(t => (t.delayDays || 0) > 0);
  const dueSoonTasks = withMetrics.filter(t => (t.daysUntilDue !== null) && (t.daysUntilDue as number) >= 0 && (t.daysUntilDue as number) <= dueSoonThreshold && Number(t.progress || 0) < 100);
  const inProgressTasks = withMetrics.filter(t => {
    const p = Number(t.progress || 0);
    return p > 0 && p < 100;
  });

  // Rankings (only in-progress tasks)
  const topDelayed = [...inProgressTasks]
    .filter(t => (t.delayDays || 0) > 0)
    .sort((a,b) => (b.delayDays||0) - (a.delayDays||0))
    .slice(0, 10);
  const topLongestDuration = [...inProgressTasks]
    .filter(t => (t.durationDays || 0) > 0)
    .sort((a,b) => (b.durationDays || 0) - (a.durationDays || 0))
    .slice(0, 10);
  const toWatch = [...inProgressTasks]
    // Exclude overdue tasks (already shown in Top tâches en retard)
    .filter(t => (t.delayDays || 0) === 0)
    // Include only if due soon (non-negative) or very long duration
    .filter(t => ((t.daysUntilDue !== null && (t.daysUntilDue as number) >= 0 && (t.daysUntilDue as number) <= watchWindowDays) || (t.durationDays || 0) >= longDurationDays))
    .sort((a,b) => {
      const aScore = ((a.daysUntilDue ?? 999) <= 14 ? 1 : 0) + ((a.durationDays || 0) >= 30 ? 1 : 0);
      const bScore = ((b.daysUntilDue ?? 999) <= 14 ? 1 : 0) + ((b.durationDays || 0) >= 30 ? 1 : 0);
      return bScore - aScore;
    })
    .slice(0, 12);

  // (Section 'Top projets par risques critiques' retirée sur demande)

  return (
    <div className="p-4 md:p-6 w-full space-y-4 md:space-y-6">
      {loading ? <CenteredSpinner label="Chargement du pilotage..." /> : null}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">Pilotage projet</h1>
        <div className="flex items-center gap-2 text-sm">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <label>Chef de projet:</label>
          <select className="border rounded px-2 py-1" value={managerFilter} onChange={(e)=>setManagerFilter(e.target.value)}>
            <option value="all">Tous</option>
            {managers.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          <label>Département:</label>
          <select className="border rounded px-2 py-1" value={departmentFilter} onChange={(e)=>setDepartmentFilter(e.target.value)}>
            <option value="all">Tous</option>
            {departments.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          <label>Échéance proche (j):</label>
          <input type="number" className="border rounded px-2 py-1 w-16" value={dueSoonThreshold} onChange={(e)=>setDueSoonThreshold(Math.max(0, Number(e.target.value)||0))} />
          <label>À surveiller (j restants):</label>
          <input type="number" className="border rounded px-2 py-1 w-16" value={watchWindowDays} onChange={(e)=>setWatchWindowDays(Math.max(0, Number(e.target.value)||0))} />
          <label>Durée longue (j):</label>
          <input type="number" className="border rounded px-2 py-1 w-16" value={longDurationDays} onChange={(e)=>setLongDurationDays(Math.max(1, Number(e.target.value)||1))} />
          <label>Début proche (j):</label>
          <input type="number" className="border rounded px-2 py-1 w-16" value={startSoonThreshold} onChange={(e)=>setStartSoonThreshold(Math.max(0, Number(e.target.value)||0))} />
          <button
            className="border rounded px-2 py-1 ml-2 hover:bg-muted"
            onClick={() => { setManagerFilter('all'); setDepartmentFilter('all'); setDueSoonThreshold(3); setWatchWindowDays(14); setLongDurationDays(30); setStartSoonThreshold(7); }}
          >
            Effacer filtres
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Tâches</CardTitle>
            <CheckCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalTasks}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">En Retard</CardTitle>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{overdueTasks.length}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">À Échéance (≤ 3 j)</CardTitle>
            <Bell className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">{dueSoonTasks.length}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">En cours</CardTitle>
            <Clock className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{inProgressTasks.length}</div>
          </CardContent>
        </Card>
      </div>

      

      {/* Notifications */}
      {dueSoonTasks.length > 0 && (
        <Card className="border-amber-300">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-700"><Bell className="h-4 w-4"/> Notifications d’échéance proche</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="text-sm list-disc pl-5 space-y-1">
                {dueSoonTasks.slice(0, 8).map((t) => {
                const p = projById.get(String((t as any).projectId ?? (t as any).project_id ?? ''));
                return (
                  <li key={String(t.id)}>
                    <span className="font-medium">{t.name}</span> — {p?.name || 'Projet inconnu'} {p ? (<Link className="text-primary hover:underline ml-2" to={`/projects/${p.id}?openTask=${t.id}`}>Ouvrir</Link>) : null}
                    {typeof t.daysUntilDue === 'number' && (
                      <span className="ml-2 text-amber-700">(échéance dans {t.daysUntilDue} j)</span>
                    )}
                  </li>
                );
              })}
              {dueSoonTasks.length > 8 && (
                <li className="text-muted-foreground">… et {dueSoonTasks.length - 8} autres</li>
              )}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Notifications — début de tâche proche */}
      {(() => {
        const notStarted = (tasks || [])
          .filter((t:any) => projectIdMatchesFilter((t as any).projectId ?? (t as any).project_id))
          .filter((t:any) => Number((t as any).progress || 0) === 0);
        const soon = notStarted
          .map((t:any) => ({ t, start: toDate((t as any).actualStartDate) }))
          .filter(({ start }) => !!start)
          .map(({ t, start }) => ({ t, start: start as Date, days: Math.floor(((start as Date).getTime() - now.getTime())/(1000*60*60*24)) }))
          .filter(({ days }) => days >= 0 && days <= startSoonThreshold)
          .slice(0, 8);
        if (soon.length === 0) return null;
        return (
          <Card className="border-sky-300">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sky-700"><Bell className="h-4 w-4"/> Notifications de début de tâche proche</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="text-sm list-disc pl-5 space-y-1">
                {soon.map(({ t, days }) => {
                  const p = projById.get(String((t as any).projectId ?? (t as any).project_id ?? ''));
                  return (
                    <li key={String((t as any).id)}>
                      <span className="font-medium">{(t as any).name}</span> — {p?.name || 'Projet inconnu'}
                      <span className="ml-2 text-sky-700">(début dans {days} j)</span>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        );
      })()}

      

      {/* Tâches non commencées à surveiller (prochaines étapes) */}
      <Card>
        <CardHeader>
          <CardTitle>Tâches non commencées à surveiller (prochaines étapes)</CardTitle>
        </CardHeader>
        <CardContent>
          {(() => {
            const base = (tasks || [])
              .filter((t:any) => projectIdMatchesFilter((t as any).projectId ?? (t as any).project_id))
              .filter((t:any) => Number((t as any).progress || 0) === 0)
              .map((t:any) => ({
                t,
                start: toDate((t as any).actualStartDate),
              }))
              .filter(({ start }) => !!start) as Array<{t:any; start: Date}>;
            const late = base
              .filter(({ start }) => (start as Date) < now)
              .map(({ t, start }) => ({ t, start, days: Math.max(0, Math.floor((now.getTime() - (start as Date).getTime())/(1000*60*60*24))) }))
              .sort((a,b) => b.days - a.days);
            const soon = base
              .filter(({ start }) => (start as Date) >= now)
              .map(({ t, start }) => ({ t, start, days: Math.floor(((start as Date).getTime() - now.getTime())/(1000*60*60*24)) }))
              .filter(({ days }) => days >= 0 && days <= startSoonThreshold)
              .sort((a,b) => a.days - b.days);
            const items = [...late, ...soon].slice(0, 12);
            if (items.length === 0) return <div className="text-sm text-muted-foreground">Aucune tâche non commencée à surveiller</div>;
            return (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="py-2">Tâche</th>
                      <th className="py-2">Projet</th>
                      <th className="py-2">Début prévu</th>
                      <th className="py-2">Statut</th>
                      <th className="py-2">Assigné</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(({ t, start, days }) => {
                      const p = projById.get(String((t as any).projectId ?? (t as any).project_id ?? ''));
                      const isLate = (start as Date) < now;
                      return (
                        <tr key={String((t as any).id)} className="border-t border-border">
                          <td className="py-2">{p ? (<Link className="text-primary hover:underline" to={`/projects/${p.id}?openTask=${(t as any).id}`}>{(t as any).name}</Link>) : (t as any).name}</td>
                          <td className="py-2">{p ? (<Link className="text-primary hover:underline" to={`/projects/${p.id}`}>{p.name}</Link>) : '-'}</td>
                          <td className="py-2">{start ? (start as Date).toLocaleDateString('fr-FR') : '-'}</td>
                          <td className="py-2">
                            {isLate ? (
                              <span className="text-red-600 font-medium">Retard de démarrage ({days} j)</span>
                            ) : (
                              <span className="text-sky-700">Démarrage dans {days} j</span>
                            )}
                          </td>
                          <td className="py-2">{(t as any).assignee || '-'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-4">
        {/* Top tâches en retard */}
        <Card>
          <CardHeader>
            <CardTitle>Top tâches en retard</CardTitle>
          </CardHeader>
          <CardContent>
            {topDelayed.length === 0 ? (
              <div className="text-sm text-muted-foreground">Aucune tâche en retard</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="py-2">Tâche</th>
                      <th className="py-2">Projet</th>
                      <th className="py-2">Retard (j)</th>
                      <th className="py-2">Assigné</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topDelayed.map((t) => {
                      const p = projById.get(String((t as any).projectId ?? (t as any).project_id ?? ''));
                      return (
                        <tr key={String(t.id)} className="border-t border-border">
                          <td className="py-2">{p ? (<Link className="text-primary hover:underline" to={`/projects/${p.id}?openTask=${t.id}`}>{t.name}</Link>) : t.name}</td>
                          <td className="py-2">{p ? (<Link className="text-primary hover:underline" to={`/projects/${p.id}`}>{p.name}</Link>) : '-'}</td>
                          <td className="py-2 font-medium text-red-600">{t.delayDays}</td>
                          <td className="py-2">{(t as any).assignee || '-'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Tâches en cours à surveiller */}
        <Card>
          <CardHeader>
            <CardTitle>Tâches en cours à surveiller</CardTitle>
          </CardHeader>
          <CardContent>
            {toWatch.length === 0 ? (
              <div className="text-sm text-muted-foreground">Aucune tâche à surveiller</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="py-2">Tâche</th>
                      <th className="py-2">Projet</th>
                      <th className="py-2">Échéance</th>
                      <th className="py-2">Jours restants</th>
                      <th className="py-2">Durée (j)</th>
                      <th className="py-2">Progrès</th>
                    </tr>
                  </thead>
                  <tbody>
                    {toWatch.map((t) => {
                      const p = projById.get(String((t as any).projectId ?? (t as any).project_id ?? ''));
                      const due = toDate((t as any).dueDate);
                      const prog = Number((t as any).progress || 0);
                      return (
                        <tr key={String(t.id)} className="border-t border-border">
                          <td className="py-2"><Link className="text-primary hover:underline" to={`/projects/${p?.id}?openTask=${t.id}`}>{t.name}</Link></td>
                          <td className="py-2">{p ? (<Link className="text-primary hover:underline" to={`/projects/${p.id}`}>{p.name}</Link>) : '-'}</td>
                          <td className="py-2">{due ? due.toLocaleDateString('fr-FR') : '-'}</td>
                          <td className="py-2">{t.daysUntilDue ?? '-'}</td>
                          <td className="py-2">{t.durationDays}</td>
                          <td className="py-2"><Badge variant={prog >= 100 ? 'default' : 'secondary'}>{prog}%</Badge></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Tâches à plus longue durée de traitement (placé en dessous) */}
      <Card>
        <CardHeader>
          <CardTitle>Tâches — plus longue durée de traitement</CardTitle>
        </CardHeader>
        <CardContent>
          {topLongestDuration.length === 0 ? (
            <div className="text-sm text-muted-foreground">Aucune tâche avec date de début</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="py-2">Tâche</th>
                    <th className="py-2">Projet</th>
                    <th className="py-2">Durée (j)</th>
                    <th className="py-2">Progrès</th>
                  </tr>
                </thead>
                <tbody>
                  {topLongestDuration.map((t) => {
                    const p = projById.get(String((t as any).projectId ?? (t as any).project_id ?? ''));
                    const prog = Number((t as any).progress || 0);
                    return (
                      <tr key={String(t.id)} className="border-t border-border">
                        <td className="py-2">{t.name}</td>
                        <td className="py-2">{p ? (<Link className="text-primary hover:underline" to={`/projects/${p.id}`}>{p.name}</Link>) : '-'}</td>
                        <td className="py-2 font-medium">{t.durationDays}</td>
                        <td className="py-2">
                          <Badge variant={prog >= 100 ? 'default' : 'secondary'}>{prog}%</Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* EB soumises en attente (non validées / non implémentées) */}
      <Card>
        <CardHeader>
          <CardTitle>EB — Soumises en attente</CardTitle>
        </CardHeader>
        <CardContent>
          {(() => {
            const pending = (ebs || [])
              .filter((eb:any) => projectIdMatchesFilter(eb.projectId ?? eb.project_id))
              .filter((eb:any) => eb.status === 'Soumise');
            return pending.length === 0 ? (
              <div className="text-sm text-muted-foreground">Aucune EB en attente</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="py-2">Référence</th>
                      <th className="py-2">Projet</th>
                      <th className="py-2">Soumise le</th>
                      <th className="py-2">Demandeur</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pending.slice(0, 12).map((eb:any) => {
                      const p = projById.get(String(eb.projectId ?? eb.project_id ?? ''));
                      const d = eb.submissionDate ? new Date(eb.submissionDate) : null;
                      return (
                        <tr key={String(eb.id)} className="border-t border-border">
                          <td className="py-2">{eb.reference || '-'}</td>
                          <td className="py-2">{p ? (<Link className="text-primary hover:underline" to={`/projects/${p.id}`}>{p.name}</Link>) : '-'}</td>
                          <td className="py-2">{d ? d.toLocaleDateString('fr-FR') : '-'}</td>
                          <td className="py-2">{eb.requester || '-'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </CardContent>
      </Card>

      {/* EB validées non implémentées */}
      <Card>
        <CardHeader>
          <CardTitle>EB — Validées à implémenter</CardTitle>
        </CardHeader>
        <CardContent>
          {(() => {
            const toImplement = (ebs || [])
              .filter((eb:any) => projectIdMatchesFilter(eb.projectId ?? eb.project_id))
              .filter((eb:any) => eb.status === 'Validée' && !eb.implementationDate);
            return toImplement.length === 0 ? (
              <div className="text-sm text-muted-foreground">Aucune EB en attente d’implémentation</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="py-2">Référence</th>
                      <th className="py-2">Projet</th>
                      <th className="py-2">Validée le</th>
                      <th className="py-2">Demandeur</th>
                    </tr>
                  </thead>
                  <tbody>
                    {toImplement.slice(0, 12).map((eb:any) => {
                      const p = projById.get(String(eb.projectId ?? eb.project_id ?? ''));
                      const d = eb.validationDate ? new Date(eb.validationDate) : null;
                      return (
                        <tr key={String(eb.id)} className="border-t border-border">
                          <td className="py-2">{eb.id ? (<Link className="text-primary hover:underline" to={`/eb/${eb.id}`}>{eb.reference || eb.id}</Link>) : (eb.reference || '-')}</td>
                          <td className="py-2">{p ? (<Link className="text-primary hover:underline" to={`/projects/${p.id}`}>{p.name}</Link>) : '-'}</td>
                          <td className="py-2">{d ? d.toLocaleDateString('fr-FR') : '-'}</td>
                          <td className="py-2">{eb.requester || '-'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </CardContent>
      </Card>

      {/* Risques ouverts à traiter */}
      <Card>
        <CardHeader>
          <CardTitle>Risques ouverts — à traiter</CardTitle>
        </CardHeader>
        <CardContent>
          {(() => {
            const openRisks = (risks || [])
              .filter((r:any) => projectIdMatchesFilter(r.projectId ?? r.project_id))
              .filter((r:any) => r.status === 'Ouvert');
            return openRisks.length === 0 ? (
              <div className="text-sm text-muted-foreground">Aucun risque ouvert</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="py-2">Risque</th>
                      <th className="py-2">Projet</th>
                      <th className="py-2">Criticité</th>
                      <th className="py-2">Identifié le</th>
                    </tr>
                  </thead>
                  <tbody>
                    {openRisks.slice(0, 12).map((rk:any) => {
                      const p = projById.get(String(rk.projectId ?? rk.project_id ?? ''));
                      const d = rk.dateIdentified ? new Date(rk.dateIdentified) : null;
                      return (
                        <tr key={String(rk.id)} className="border-t border-border">
                          <td className="py-2">{rk.title || '-'}</td>
                          <td className="py-2">{p?.name || '-'}</td>
                          <td className="py-2">{rk.criticality || '-'}</td>
                          <td className="py-2">{d ? d.toLocaleDateString('fr-FR') : '-'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </CardContent>
      </Card>

      {/* Bloc 'Top projets par risques critiques' supprimé */}
    </div>
  );
}
