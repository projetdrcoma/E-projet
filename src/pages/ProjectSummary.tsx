import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ProjectChart } from '@/components/ProjectChart';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell, LabelList } from 'recharts';

const API_URL = 'http://localhost:3001';

export default function ProjectSummary() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [summary, setSummary] = useState<any>(null);
  const [from, setFrom] = useState<string>('');
  const [to, setTo] = useState<string>('');
  // per-panel date filters
  const [realizedFrom, setRealizedFrom] = useState<string>('');
  const [realizedTo, setRealizedTo] = useState<string>('');
  const [inProgFrom, setInProgFrom] = useState<string>('');
  const [inProgTo, setInProgTo] = useState<string>('');
  const [upFrom, setUpFrom] = useState<string>('');
  const [upTo, setUpTo] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [selectedSlippageId, setSelectedSlippageId] = useState<number | null>(null);

  useEffect(() => {
    if (!id) return;
    fetchSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const fetchSummary = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
        const res = await fetch(`${API_URL}/projects/${id}/summary?` + qs.toString());
        if (res.ok) {
          const data = await res.json();
          // If the summary response doesn't include the full task list, fetch details and merge tasks so KPIs/chart work
          if ((!data.project || !data.project.tasks || data.project.tasks.length === 0) && id) {
            try {
              const detRes = await fetch(`${API_URL}/projects/${id}/details`);
              if (detRes.ok) {
                const ddetails = await detRes.json();
                data.project = { ...(data.project || {}), ...ddetails };
              }
            } catch (e) {
              // ignore fallback failure, we'll still set summary
              console.warn('Failed to fetch details to enrich summary', e);
            }
          }
          setSummary(data);
        } else {
          // Fallback: fetch project details and synthesize the summary client-side
          console.warn(`${API_URL}/projects/${id}/summary returned`, res.status, 'falling back to details');
          const detRes = await fetch(`${API_URL}/projects/${id}/details`);
          if (!detRes.ok) throw new Error('Fallback details fetch failed');
          const d = await detRes.json();
          const tasks = d.tasks || [];
          const inRange = (dateStr: any) => {
            if (!dateStr) return false;
            const dt = new Date(dateStr);
            if (isNaN(dt.getTime())) return false;
            if (from) { const f = new Date(from); if (dt < f) return false; }
            if (to) { const t = new Date(to); if (dt > t) return false; }
            return true;
          };
          const realized = tasks.filter((t:any) => t.actualEndDate && inRange(t.actualEndDate));
    const inProgress = tasks.filter((t:any) => (Number(t.progress||0) > 0 && Number(t.progress||0) < 100) && t.dueDate && inRange(t.dueDate));
    const upcoming = tasks.filter((t:any) => (Number(t.progress||0) === 0) && ((t.actualStartDate && inRange(t.actualStartDate)) || (d.plannedStartDate && inRange(d.plannedStartDate))));
          setSummary({ project: d, chartData: d.progressHistory || [], realized, inProgress, upcoming });
        }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const exportPdfClient = async () => {
    const el = document.getElementById('project-summary-root');
    if (!el) return alert('Aperçu introuvable');
    try {
      const html2pdf = (await import('html2pdf.js')).default;
      // @ts-ignore
      html2pdf().from(el).save(`project_${id}_summary.pdf`);
    } catch (e) {
      console.error('html2pdf not available', e);
      alert('html2pdf non disponible. Utilisez l\'export serveur.');
    }
  };

  const exportPdfServer = async () => {
    if (!summary) return;
    try {
      const html = document.getElementById('project-summary-root')?.outerHTML;
      const res = await fetch(`${API_URL}/projects/${id}/summary/pdf`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to, html })
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `project_${id}_summary.pdf`; a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert('Export serveur échoué: ' + String(e));
    }
  };

  if (loading) return <div>Chargement...</div>;
  if (!summary) return <div>Aucune donnée</div>;

  // helpers to filter lists by date
  const inRange = (dateStr: any, f?: string, t?: string) => {
    if (!dateStr) return false;
    const dt = new Date(dateStr);
    if (isNaN(dt.getTime())) return false;
    if (f) { const fd = new Date(f); if (dt < fd) return false; }
    if (t) { const td = new Date(t); if (dt > td) return false; }
    return true;
  };

  const realizedFiltered = (summary.realized || []).filter((task:any) => {
    if (!realizedFrom && !realizedTo) return true;
    return inRange(task.actualEndDate, realizedFrom || undefined, realizedTo || undefined);
  });
  const inProgressFiltered = (summary.inProgress || []).filter((task:any) => {
    if (!inProgFrom && !inProgTo) return true;
    return inRange(task.dueDate, inProgFrom || undefined, inProgTo || undefined);
  });
  const upcomingFiltered = (summary.upcoming || []).filter((task:any) => {
    if (!upFrom && !upTo) return true;
    const dateToCheck = task.actualStartDate || summary.project?.plannedStartDate;
    return inRange(dateToCheck, upFrom || undefined, upTo || undefined);
  });

  // Additional KPI computations: average planned/actual durations, project health, slippage stats
  const project = summary.project;
  const projectTasks = project?.tasks || [];

  // average planned and actual task durations (days)
  let avgPlannedTaskDays: number | null = null;
  let avgActualTaskDays: number | null = null;
  if (projectTasks.length > 0) {
    let plannedSum = 0;
    let actualSum = 0;
    let actualCount = 0;
    projectTasks.forEach((t:any) => {
      if (t.plannedStartDate && t.plannedEndDate) {
        const ps = new Date(t.plannedStartDate);
        const pe = new Date(t.plannedEndDate);
        if (!isNaN(ps.getTime()) && !isNaN(pe.getTime())) plannedSum += Math.max(0, Math.ceil((pe.getTime() - ps.getTime()) / (1000*60*60*24)));
      }
      if (t.actualStartDate && t.actualEndDate) {
        const aS = new Date(t.actualStartDate);
        const aE = new Date(t.actualEndDate);
        if (!isNaN(aS.getTime()) && !isNaN(aE.getTime())) { actualSum += Math.max(0, Math.ceil((aE.getTime() - aS.getTime()) / (1000*60*60*24))); actualCount += 1; }
      }
    });
    if (plannedSum > 0) avgPlannedTaskDays = Math.round((plannedSum / projectTasks.length) * 10) / 10;
    if (actualCount > 0) avgActualTaskDays = Math.round((actualSum / actualCount) * 10) / 10;
  }

  // Project health heuristic: based on overall progress vs time consumed
  const now = new Date();
  const plannedStart = project?.plannedStartDate ? new Date(project.plannedStartDate) : null;
  const plannedEnd = project?.plannedEndDate ? new Date(project.plannedEndDate) : null;
  const overallProgress = projectTasks.length ? Math.round(projectTasks.reduce((s:any,t:any)=>s+(Number(t.progress||0)),0)/projectTasks.length) : 0;
  let timeConsumedPct = 0;
  if (plannedStart && plannedEnd && now >= plannedStart) {
    timeConsumedPct = now > plannedEnd ? 100 : Math.round(((now.getTime()-plannedStart.getTime())/(plannedEnd.getTime()-plannedStart.getTime()))*100);
  }
  // health: if progress >= timeConsumedPct -> good, if progress < timeConsumedPct by >15% -> at risk
  let healthEnglish: 'Good' | 'At risk' | 'Critical' = 'Good';
  if (overallProgress + 15 < timeConsumedPct) healthEnglish = 'Critical';
  else if (overallProgress + 5 < timeConsumedPct) healthEnglish = 'At risk';
  // Map to French labels for display
  const healthMap: Record<string,string> = { Good: 'Bon', 'At risk': 'À risque', Critical: 'Critique' };
  const health = healthMap[healthEnglish];

  const healthClass = healthEnglish === 'Good' ? 'text-green-600' : healthEnglish === 'At risk' ? 'text-yellow-600' : 'text-red-600';

  // slippage stats: total slippage days (sum of days) instead of average
  const slippages = summary.slippages || [];
  const slippageCount = slippages.length;
  const totalSlippageDays = slippages.length ? slippages.reduce((s:any,x:any)=>s + (Number(x.days || 0)),0) : 0;

  // build phase duration chart data (avg actual duration per phase)
  const phases = {} as Record<string, { plannedSum:number; actualSum:number; actualCount:number; count:number }>;
  projectTasks.forEach((t:any) => {
    const phase = t.phase || 'Other';
    if (!phases[phase]) phases[phase] = { plannedSum: 0, actualSum: 0, actualCount: 0, count: 0 };
    phases[phase].count += 1;
    if (t.plannedStartDate && t.plannedEndDate) {
      const ps = new Date(t.plannedStartDate); const pe = new Date(t.plannedEndDate);
      if (!isNaN(ps.getTime()) && !isNaN(pe.getTime())) phases[phase].plannedSum += Math.max(0, Math.ceil((pe.getTime()-ps.getTime())/(1000*60*60*24)));
    }
    if (t.actualStartDate && t.actualEndDate) {
      const aS = new Date(t.actualStartDate); const aE = new Date(t.actualEndDate);
      if (!isNaN(aS.getTime()) && !isNaN(aE.getTime())) { phases[phase].actualSum += Math.max(0, Math.ceil((aE.getTime()-aS.getTime())/(1000*60*60*24))); phases[phase].actualCount += 1; }
    }
  });
  // Normalize and order phases to: Conception, Développement, Test/Correction, Déploiement, then others
  const mapPhaseLabel = (raw: string) => {
    const s = (raw || '').toString().toLowerCase();
    if (s.includes('concep') || s.includes('design')) return 'Conception';
    if (s.includes('dev') || s.includes('dévelop') || s.includes('developp')) return 'Développement';
    if (s.includes('test') || s.includes('corr') || s.includes('correction')) return 'Test/Correction';
    if (s.includes('déploy') || s.includes('deploy') || s.includes('deploi')) return 'Déploiement';
    // fallback: capitalize
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  };
  const phaseOrder = ['Conception','Développement','Test/Correction','Déploiement'];
  const phaseData = Object.keys(phases).map(ph => ({
    phaseRaw: ph,
    phase: mapPhaseLabel(ph),
    avgActual: phases[ph].actualCount ? Math.round((phases[ph].actualSum / phases[ph].actualCount)*10)/10 : 0,
    avgPlanned: phases[ph].count ? Math.round((phases[ph].plannedSum / phases[ph].count)*10)/10 : 0
  })).sort((a,b)=>{
    const ai = phaseOrder.indexOf(a.phase);
    const bi = phaseOrder.indexOf(b.phase);
    if (ai === -1 && bi === -1) return a.phase.localeCompare(b.phase);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });

  return (
    <div id="project-summary-root" className="space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Résumé: {summary.project?.name}</h2>
        <div className="flex items-center gap-2">
          <Button onClick={fetchSummary}>Rafraîchir</Button>
          <Button onClick={exportPdfClient}>Export PDF (Client)</Button>
          <Button onClick={exportPdfServer}>Export PDF (Serveur)</Button>
          <Button variant="ghost" onClick={() => navigate(-1)}>Retour</Button>
        </div>
      </div>

      {/* KPI cards row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="p-4 border rounded bg-white">
          <h4 className="text-sm text-muted-foreground">Avancement</h4>
          <div className="text-2xl font-bold">{overallProgress}%</div>
          <div className="mt-2 h-3 bg-gray-100 rounded overflow-hidden"><div style={{width: `${overallProgress}%`}} className="h-3 bg-black rounded"/></div>
        </div>
        <div className="p-4 border rounded bg-white">
          <h4 className="text-sm text-muted-foreground">Délai consommé</h4>
          <div className="text-2xl font-bold">{timeConsumedPct}%</div>
          <div className="mt-2 h-3 bg-gray-100 rounded overflow-hidden"><div style={{width: `${timeConsumedPct}%`}} className={`h-3 bg-black rounded`}/></div>
        </div>
        <div className="p-4 border rounded bg-white">
          <h4 className="text-sm text-muted-foreground">Santé du projet</h4>
          <div className={`text-2xl font-bold ${healthClass}`}>{health}</div>
          <div className="text-xs text-muted-foreground">Progression vs temps consommé: {overallProgress}% / {timeConsumedPct}%</div>
        </div>
        <div className="p-4 border rounded bg-white">
          <h4 className="text-sm text-muted-foreground">Glissements</h4>
          <div className="text-2xl font-bold">{slippageCount}</div>
          <div className="text-xs text-muted-foreground">Durée totale: {totalSlippageDays} j</div>
        </div>
      </div>

      {/* Phase duration chart */}
      <div className="mt-4 p-4 bg-white border rounded">
        <h3 className="text-lg font-medium mb-2">Durée moyenne de réalisation par phase</h3>
        {phaseData.length === 0 ? (
          <div className="text-sm text-muted-foreground">Pas assez de données de tâches pour afficher le graphique.</div>
        ) : (
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={phaseData} layout="vertical" margin={{ top: 10, right: 20, left: 20, bottom: 5 }}>
                <XAxis type="number" />
                <YAxis dataKey="phase" type="category" width={160} />
                <Tooltip />
                <Bar dataKey="avgActual" name="Durée réelle moyenne (j)" fill="#3b82f6">
                    {phaseData.map((entry, idx) => (
                      <Cell key={`c-${idx}`} fill="#3b82f6" />
                    ))}
                    <LabelList dataKey="avgActual" position="right" formatter={(val:any) => `${val} j`} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="col-span-2">
          {/* Slippage selector (copied from ProjectDetail) */}
          {(summary.slippages && summary.slippages.length > 0) ? (
            <div className="mb-4">
              <label className="text-sm mr-2">Glissement à afficher :</label>
              <select value={selectedSlippageId ?? ''} onChange={(e) => setSelectedSlippageId(e.target.value ? Number(e.target.value) : null)} className="border px-2 py-1 rounded">
                <option value="">Dernier (par défaut)</option>
                {summary.slippages.map((s:any) => (
                  <option key={s.id} value={s.id}>{`${new Date(s.dateRecorded || s.date || s.createdAt).toLocaleDateString('fr-FR')} → ${new Date(s.newEndDate).toLocaleDateString('fr-FR')} (${s.days || 0}j)`}</option>
                ))}
              </select>
            </div>
          ) : null}
          {/* @ts-ignore */}
          <ProjectChart project={{ ...summary.project, progressHistory: summary.chartData || summary.project?.progressHistory, slippages: summary.slippages || summary.project?.slippages }} selectedSlippageId={selectedSlippageId} showMetrics={true} />
        </div>
        <div className="col-span-1 space-y-4">
          <div className="p-4 border rounded bg-white">
            <h4 className="font-semibold">Informations</h4>
            <div>Chef de projet: {summary.project?.projectManager}</div>
            <div>Statut: {summary.project?.status}</div>
            <div>Début prévu: {summary.project?.plannedStartDate ? new Date(summary.project.plannedStartDate).toLocaleDateString('fr-FR') : '—'}</div>
            <div>Fin prévue: {summary.project?.plannedEndDate ? new Date(summary.project.plannedEndDate).toLocaleDateString('fr-FR') : '—'}</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="border rounded p-3 bg-green-50 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <svg className="h-5 w-5 text-green-700" viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="8" r="3" strokeWidth="2"/><path d="M6 20c0-3.3 2.7-6 6-6s6 2.7 6 6" strokeWidth="2"/></svg>
              <h4 className="font-semibold">Réalisés</h4>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-white text-green-700 border">{realizedFiltered.length}</span>
              <span className="text-sm text-muted-foreground">/ {summary.realized.length}</span>
            </div>
          </div>
          <div className="flex gap-2 mb-3">
            <input type="date" value={realizedFrom} onChange={(e)=>setRealizedFrom(e.target.value)} className="border px-2 py-1 text-sm" />
            <input type="date" value={realizedTo} onChange={(e)=>setRealizedTo(e.target.value)} className="border px-2 py-1 text-sm" />
            <button onClick={() => { setRealizedFrom(''); setRealizedTo(''); }} className="text-sm px-2 py-1">Réinitialiser</button>
          </div>
          <ul className="mt-2 space-y-2 text-sm">
              {realizedFiltered.length ? realizedFiltered.map((t:any) => (
              <li key={t.id} className="flex justify-between items-center p-2 bg-slate-50 rounded">
                <div>
                  <div className="font-medium">{t.name}</div>
                  {t.assignee && <div className="text-xs text-muted-foreground">Assigné à: {t.assignee}</div>}
                </div>
                <div className="text-right flex items-center gap-3">
                  <div className="text-muted-foreground text-sm">{t.actualEndDate ? new Date(t.actualEndDate).toLocaleDateString('fr-FR') : '—'}</div>
                  {/* progress pill */}
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${Number(t.progress) === 100 ? 'bg-green-600 text-white' : Number(t.progress) === 0 ? 'bg-gray-300 text-gray-800' : 'bg-blue-100 text-blue-800'}`}>{Number(t.progress)||0}%</span>
                </div>
              </li>
            )) : <div className="text-sm text-muted-foreground">Aucune tâche</div>}
          </ul>
        </div>

        <div className="border rounded p-3 bg-orange-50 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <svg className="h-5 w-5 text-orange-700" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 2v10" strokeWidth="2"/><path d="M5 12h14" strokeWidth="2"/></svg>
              <h4 className="font-semibold">En cours</h4>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-white text-orange-700 border">{inProgressFiltered.length}</span>
              <span className="text-sm text-muted-foreground">/ {summary.inProgress.length}</span>
            </div>
          </div>
          <div className="flex gap-2 mb-3">
            <input type="date" value={inProgFrom} onChange={(e)=>setInProgFrom(e.target.value)} className="border px-2 py-1 text-sm" />
            <input type="date" value={inProgTo} onChange={(e)=>setInProgTo(e.target.value)} className="border px-2 py-1 text-sm" />
            <button onClick={() => { setInProgFrom(''); setInProgTo(''); }} className="text-sm px-2 py-1">Réinitialiser</button>
          </div>
          <ul className="mt-2 space-y-2 text-sm">
            {inProgressFiltered.length ? inProgressFiltered.map((t:any) => (
              <li key={t.id} className="flex justify-between items-center p-2 bg-slate-50 rounded">
                <div>
                  <div className="font-medium">{t.name}</div>
                  {t.assignee && <div className="text-xs text-muted-foreground">Assigné à: {t.assignee}</div>}
                </div>
                <div className="text-right flex items-center gap-3">
                  <div className="text-muted-foreground text-sm">{t.dueDate ? new Date(t.dueDate).toLocaleDateString('fr-FR') : '—'}</div>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${Number(t.progress) === 100 ? 'bg-green-600 text-white' : Number(t.progress) === 0 ? 'bg-gray-300 text-gray-800' : 'bg-blue-100 text-blue-800'}`}>{Number(t.progress)||0}%</span>
                </div>
              </li>
            )) : <div className="text-sm text-muted-foreground">Aucune tâche</div>}
          </ul>
        </div>

        <div className="border rounded p-3 bg-sky-50 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <svg className="h-5 w-5 text-sky-700" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 12h18" strokeWidth="2"/><path d="M12 3v18" strokeWidth="2"/></svg>
              <h4 className="font-semibold">Prochaines étapes</h4>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-white text-sky-700 border">{upcomingFiltered.length}</span>
              <span className="text-sm text-muted-foreground">/ {summary.upcoming.length}</span>
            </div>
          </div>
          <div className="flex gap-2 mb-3">
            <input type="date" value={upFrom} onChange={(e)=>setUpFrom(e.target.value)} className="border px-2 py-1 text-sm" />
            <input type="date" value={upTo} onChange={(e)=>setUpTo(e.target.value)} className="border px-2 py-1 text-sm" />
            <button onClick={() => { setUpFrom(''); setUpTo(''); }} className="text-sm px-2 py-1">Réinitialiser</button>
          </div>
          <ul className="mt-2 space-y-2 text-sm">
            {upcomingFiltered.length ? upcomingFiltered.map((t:any) => (
              <li key={t.id} className="flex justify-between items-center p-2 bg-slate-50 rounded">
                <div>
                  <div className="font-medium">{t.name}</div>
                  {t.assignee && <div className="text-xs text-muted-foreground">Assigné à: {t.assignee}</div>}
                </div>
                <div className="text-right flex items-center gap-3">
                  <div className="text-muted-foreground text-sm">{(t.actualStartDate||summary.project?.plannedStartDate) ? new Date(t.actualStartDate || summary.project.plannedStartDate).toLocaleDateString('fr-FR') : '—'}</div>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${Number(t.progress) === 100 ? 'bg-green-600 text-white' : Number(t.progress) === 0 ? 'bg-gray-300 text-gray-800' : 'bg-blue-100 text-blue-800'}`}>{Number(t.progress)||0}%</span>
                </div>
              </li>
            )) : <div className="text-sm text-muted-foreground">Aucune tâche</div>}
          </ul>
        </div>
      </div>
    </div>
  );
}
