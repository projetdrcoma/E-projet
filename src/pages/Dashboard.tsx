import { CenteredSpinner } from '@/components/ui/spinner';
import React, { useMemo } from 'react';
import { useApiProjects } from '../hooks/useApiProjects';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Link } from 'react-router-dom';
import { AlertTriangle, Clock, CheckCircle } from 'lucide-react';
import { getOverdueTasks } from '@/lib/projectUtils';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell, Legend, CartesianGrid, LabelList, LineChart, Line } from 'recharts';
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogHeader } from '@/components/ui/dialog';
import supabase from '../lib/supabase';
import { camelizeKeys } from '../lib/utils';

export default function Dashboard() {
  // Fonction de suppression de projet
  // (Déjà déclarée plus haut, suppression de la duplication)
  const { projects, loading, error } = useApiProjects();

  // Use shared helpers computeProjectProgress / computeTimeConsumed
  // local helpers removed — use shared functions from projectUtils
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Terminé':
        return 'bg-green-500/10 text-green-600 border-green-500/20';
      case 'En cours':
        return 'bg-blue-500/10 text-blue-600 border-blue-500/20';
      case 'Suspendu':
        return 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20';
      case 'Annulé':
        return 'bg-red-500/10 text-red-600 border-red-500/20';
      default:
        return 'bg-gray-500/10 text-gray-600 border-gray-500/20';
    }
  };

  const getDepartmentColor = (department) => {
    if (!department) return 'bg-gray-500/10 text-gray-600 border-gray-500/20';
    const colors = [
      'bg-purple-500/10 text-purple-600 border-purple-500/20',
      'bg-blue-500/10 text-blue-600 border-blue-500/20',
      'bg-green-500/10 text-green-600 border-green-500/20',
      'bg-orange-500/10 text-orange-600 border-orange-500/20',
      'bg-red-500/10 text-red-600 border-red-500/20',
      'bg-indigo-500/10 text-indigo-600 border-indigo-500/20',
    ];
    return colors[department.length % colors.length];
  };

  const stats = {
    total: projects.length,
    enCours: projects.filter(p => p.status === 'En cours').length,
    termines: projects.filter(p => p.status === 'Terminé').length,
    enRetard: projects.filter(p => getOverdueTasks(p) > 0).length,
  };

  // Fetch EBs and Risks for dashboard charts
  const [ebs, setEbs] = React.useState<any[]>([]);
  const [risks, setRisks] = React.useState<any[]>([]);
  const [loadingExtra, setLoadingExtra] = React.useState(false);
  React.useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoadingExtra(true);
        const [{ data: ebd }, { data: riskd }] = await Promise.all([
          supabase.from('ebs').select('*'),
          supabase.from('risks').select('*'),
        ]);
        if (!mounted) return;
        setEbs((ebd || []).map((r:any) => camelizeKeys<any>(r)));
        setRisks((riskd || []).map((r:any) => camelizeKeys<any>(r)));
      } catch (e) {
        console.warn('Failed to load ebs/risks for dashboard', e);
      } finally {
        if (mounted) setLoadingExtra(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  // Helpers for chart data
  const aggregateCounts = (items: any[], key: string) => {
    const map = new Map<string, number>();
    (items || []).forEach((p: any) => {
      const k = p && p[key] ? String(p[key]) : 'Inconnu';
      map.set(k, (map.get(k) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  };

  const topNWithOthers = (data, n = 8) => {
    if (!data || data.length <= n) return data || [];
    const top = data.slice(0, n);
    const others = data.slice(n).reduce((s, d) => s + d.count, 0);
    if (others > 0) top.push({ name: 'Autres', count: others });
    return top;
  };

  const managerData = topNWithOthers(aggregateCounts(projects, 'projectManager'), 8);
  const departmentData = topNWithOthers(aggregateCounts(projects, 'department'), 8);
  const statusData = aggregateCounts(projects, 'status');

  // Projects by type (Agile, Waterfall, Hybride)
  // Normalize common variants (e.g., 'Mixte' -> 'Hybride', different casing)
  const canonicalizeType = (t: any) => {
    if (!t && t !== 0) return 'Inconnu';
    const s = String(t).trim().toLowerCase();
    if (s === '' || s === 'unknown' || s === 'inconnu') return 'Inconnu';
    if (s === 'mixte' || s === 'hybride' || s === 'hybrid') return 'Hybride';
    if (s.includes('agile')) return 'Agile';
    if (s.includes('water') || s.includes('cascade') || s.includes('waterfall')) return 'Waterfall';
    // default: capitalize first letter
    return s.charAt(0).toUpperCase() + s.slice(1);
  };

  const projectsWithNormalizedType = (projects || []).map((p:any) => ({ ...p, type: canonicalizeType(p?.type) }));
  const typeData = aggregateCounts(projectsWithNormalizedType, 'type');
  const typeColorMap: Record<string,string> = {
    'Agile': '#10b981',
    'Waterfall': '#3b82f6',
    'Hybride': '#f59e0b',
    'Inconnu': '#6b7280',
  };

  // Completed projects evolution by period (month / quarter / year)
  const [granularity, setGranularity] = React.useState<'month' | 'quarter' | 'year'>('month');
  const [startDate, setStartDate] = React.useState<string>('');
  const [endDate, setEndDate] = React.useState<string>('');
  // Risks evolution controls
  const [riskGranularity, setRiskGranularity] = React.useState<'month' | 'quarter' | 'year'>('month');
  const [riskStartDate, setRiskStartDate] = React.useState<string>('');
  const [riskEndDate, setRiskEndDate] = React.useState<string>('');
  // EB evolution controls
  const [ebGranularity, setEbGranularity] = React.useState<'month' | 'quarter' | 'year'>('month');
  const [ebStartDate, setEbStartDate] = React.useState<string>('');
  const [ebEndDate, setEbEndDate] = React.useState<string>('');

  const parsePeriodToDate = (period: string, gran: string) => {
    try {
      if (gran === 'month') {
        const [y,m] = period.split('-').map(Number);
        return new Date(y, (m || 1) - 1, 1).getTime();
      }
      if (gran === 'quarter') {
        const [y, qpart] = period.split('-Q');
        const q = Number(qpart || 1);
        return new Date(Number(y), (q - 1) * 3, 1).getTime();
      }
      // year
      return new Date(Number(period), 0, 1).getTime();
    } catch {
      return 0;
    }
  };

  const formatBucketLabel = (period: string, gran: string) => {
    try {
      if (gran === 'month') {
        const [y,m] = period.split('-').map(Number);
        const d = new Date(y, (m || 1) - 1, 1);
        return d.toLocaleString('fr-FR', { month: 'short', year: 'numeric' });
      }
      if (gran === 'quarter') {
        const [y, qpart] = period.split('-Q');
        return `T${qpart} ${y}`;
      }
      return `${period}`;
    } catch {
      return period;
    }
  };

  const completedByPeriod = React.useMemo(() => {
    // count completed projects by chosen period using actual_end_date or similar
    const counts = new Map<string, number>();
    const dates: number[] = [];
    // normalize provided start/end filters
    const startFilterTime = startDate ? new Date(startDate + 'T00:00:00').getTime() : null;
    const endFilterTime = endDate ? new Date(endDate + 'T23:59:59').getTime() : null;
    (projects || []).forEach((p:any) => {
      // only consider projects with status 'Terminé'
      if (String(p.status) !== 'Terminé') return;
      // prefer the real end/completion date stored on the project record
      const dateStr = p.actual_end_date ?? p.actualEndDate ?? p.end_date ?? p.endDate ?? p.completed_at ?? p.completedAt;
      if (!dateStr) return;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return;
      const t = d.getTime();
      // apply range filters if any
      if (startFilterTime !== null && t < startFilterTime) return;
      if (endFilterTime !== null && t > endFilterTime) return;
      // only consider projects with a completion date
      const year = d.getFullYear();
      if (granularity === 'month') {
        const key = `${year}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        counts.set(key, (counts.get(key) || 0) + 1);
      } else if (granularity === 'quarter') {
        const q = Math.floor(d.getMonth() / 3) + 1;
        const key = `${year}-Q${q}`;
        counts.set(key, (counts.get(key) || 0) + 1);
      } else {
        const key = `${year}`;
        counts.set(key, (counts.get(key) || 0) + 1);
      }
      dates.push(t);
    });

  if (counts.size === 0) return [];

  // decide min/max time using either filtered dates or user-provided range
  const minTime = startFilterTime !== null ? startFilterTime : Math.min(...dates);
  const maxTime = endFilterTime !== null ? endFilterTime : Math.max(...dates);
    const result: Array<{ period: string; count: number; label?: string }> = [];

    if (granularity === 'month') {
      let cur = new Date(new Date(minTime).getFullYear(), new Date(minTime).getMonth(), 1);
      const end = new Date(new Date(maxTime).getFullYear(), new Date(maxTime).getMonth(), 1);
      while (cur.getTime() <= end.getTime()) {
        const key = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`;
        result.push({ period: key, count: counts.get(key) || 0, label: formatBucketLabel(key, 'month') });
        cur.setMonth(cur.getMonth() + 1);
      }
    } else if (granularity === 'quarter') {
      let minD = new Date(minTime);
      let start = new Date(minD.getFullYear(), Math.floor(minD.getMonth() / 3) * 3, 1);
      let maxD = new Date(maxTime);
      let end = new Date(maxD.getFullYear(), Math.floor(maxD.getMonth() / 3) * 3, 1);
      let cur = start;
      while (cur.getTime() <= end.getTime()) {
        const q = Math.floor(cur.getMonth() / 3) + 1;
        const key = `${cur.getFullYear()}-Q${q}`;
        result.push({ period: key, count: counts.get(key) || 0, label: formatBucketLabel(key, 'quarter') });
        cur.setMonth(cur.getMonth() + 3);
      }
    } else {
      const minY = new Date(minTime).getFullYear();
      const maxY = new Date(maxTime).getFullYear();
      for (let y = minY; y <= maxY; y++) {
        const key = `${y}`;
        result.push({ period: key, count: counts.get(key) || 0, label: formatBucketLabel(key, 'year') });
      }
    }

    return result;
  }, [projects, granularity]);

  // Helpers for building continuous period ranges
  const addMonths = (d: Date, n: number) => { const nd = new Date(d); nd.setMonth(nd.getMonth() + n); return nd; };
  const addQuarters = (d: Date, n: number) => addMonths(d, n * 3);

  // Risks evolution: opened (dateIdentified) vs closed (dateClosed)
  const riskEvolutionByPeriod = React.useMemo(() => {
    const openCounts = new Map<string, number>();
    const closedCounts = new Map<string, number>();
    const times: number[] = [];
    const startFilter = riskStartDate ? new Date(riskStartDate + 'T00:00:00').getTime() : null;
    const endFilter = riskEndDate ? new Date(riskEndDate + 'T23:59:59').getTime() : null;

    const bump = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) || 0) + 1);

    (risks || []).forEach((r: any) => {
      if (r.dateIdentified) {
        const d = new Date(r.dateIdentified); if (!isNaN(d.getTime())) {
          const t = d.getTime(); if ((startFilter === null || t >= startFilter) && (endFilter === null || t <= endFilter)) {
            const key = riskGranularity === 'month' ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2,'0')}`
              : riskGranularity === 'quarter' ? `${d.getFullYear()}-Q${Math.floor(d.getMonth()/3)+1}`
              : `${d.getFullYear()}`;
            bump(openCounts, key); times.push(t);
          }
        }
      }
      if (r.dateClosed) {
        const d = new Date(r.dateClosed); if (!isNaN(d.getTime())) {
          const t = d.getTime(); if ((startFilter === null || t >= startFilter) && (endFilter === null || t <= endFilter)) {
            const key = riskGranularity === 'month' ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2,'0')}`
              : riskGranularity === 'quarter' ? `${d.getFullYear()}-Q${Math.floor(d.getMonth()/3)+1}`
              : `${d.getFullYear()}`;
            bump(closedCounts, key); times.push(t);
          }
        }
      }
    });

    if (openCounts.size === 0 && closedCounts.size === 0) return [] as Array<{label: string; opened: number; closed: number}>;
    const minTime = (riskStartDate ? new Date(riskStartDate + 'T00:00:00').getTime() : (times.length ? Math.min(...times) : Date.now()));
    const maxTime = (riskEndDate ? new Date(riskEndDate + 'T23:59:59').getTime() : (times.length ? Math.max(...times) : Date.now()));

    const out: Array<{ label: string; opened: number; closed: number }> = [];
    if (riskGranularity === 'month') {
      let cur = new Date(new Date(minTime).getFullYear(), new Date(minTime).getMonth(), 1);
      const end = new Date(new Date(maxTime).getFullYear(), new Date(maxTime).getMonth(), 1);
      while (cur.getTime() <= end.getTime()) {
        const key = `${cur.getFullYear()}-${String(cur.getMonth()+1).padStart(2,'0')}`;
        out.push({ label: formatBucketLabel(key,'month'), opened: openCounts.get(key) || 0, closed: closedCounts.get(key) || 0 });
        cur = addMonths(cur, 1);
      }
    } else if (riskGranularity === 'quarter') {
      let s = new Date(new Date(minTime).getFullYear(), Math.floor(new Date(minTime).getMonth()/3)*3, 1);
      let e = new Date(new Date(maxTime).getFullYear(), Math.floor(new Date(maxTime).getMonth()/3)*3, 1);
      let cur = s;
      while (cur.getTime() <= e.getTime()) {
        const key = `${cur.getFullYear()}-Q${Math.floor(cur.getMonth()/3)+1}`;
        out.push({ label: formatBucketLabel(key,'quarter'), opened: openCounts.get(key) || 0, closed: closedCounts.get(key) || 0 });
        cur = addQuarters(cur, 1);
      }
    } else {
      const minY = new Date(minTime).getFullYear();
      const maxY = new Date(maxTime).getFullYear();
      for (let y=minY; y<=maxY; y++) {
        const key = `${y}`;
        out.push({ label: formatBucketLabel(key,'year'), opened: openCounts.get(key) || 0, closed: closedCounts.get(key) || 0 });
      }
    }
    return out;
  }, [risks, riskGranularity, riskStartDate, riskEndDate]);

  // EB evolution: submitted vs implemented
  const ebEvolutionByPeriod = React.useMemo(() => {
    const subCounts = new Map<string, number>();
    const implCounts = new Map<string, number>();
    const times: number[] = [];
    const startFilter = ebStartDate ? new Date(ebStartDate + 'T00:00:00').getTime() : null;
    const endFilter = ebEndDate ? new Date(ebEndDate + 'T23:59:59').getTime() : null;
    const bump = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) || 0) + 1);
    (ebs || []).forEach((eb:any) => {
      if (eb.submissionDate) {
        const d = new Date(eb.submissionDate); if (!isNaN(d.getTime())) {
          const t = d.getTime(); if ((startFilter===null || t>=startFilter) && (endFilter===null || t<=endFilter)) {
            const key = ebGranularity === 'month' ? `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
              : ebGranularity === 'quarter' ? `${d.getFullYear()}-Q${Math.floor(d.getMonth()/3)+1}`
              : `${d.getFullYear()}`;
            bump(subCounts, key); times.push(t);
          }
        }
      }
      if (eb.implementationDate) {
        const d = new Date(eb.implementationDate); if (!isNaN(d.getTime())) {
          const t = d.getTime(); if ((startFilter===null || t>=startFilter) && (endFilter===null || t<=endFilter)) {
            const key = ebGranularity === 'month' ? `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
              : ebGranularity === 'quarter' ? `${d.getFullYear()}-Q${Math.floor(d.getMonth()/3)+1}`
              : `${d.getFullYear()}`;
            bump(implCounts, key); times.push(t);
          }
        }
      }
    });
    if (subCounts.size === 0 && implCounts.size === 0) return [] as Array<{label:string; submitted:number; implemented:number}>;
    const minTime = (ebStartDate ? new Date(ebStartDate + 'T00:00:00').getTime() : (times.length ? Math.min(...times) : Date.now()));
    const maxTime = (ebEndDate ? new Date(ebEndDate + 'T23:59:59').getTime() : (times.length ? Math.max(...times) : Date.now()));
    const out: Array<{label:string; submitted:number; implemented:number}> = [];
    if (ebGranularity === 'month') {
      let cur = new Date(new Date(minTime).getFullYear(), new Date(minTime).getMonth(), 1);
      const end = new Date(new Date(maxTime).getFullYear(), new Date(maxTime).getMonth(), 1);
      while (cur.getTime() <= end.getTime()) {
        const key = `${cur.getFullYear()}-${String(cur.getMonth()+1).padStart(2,'0')}`;
        out.push({ label: formatBucketLabel(key,'month'), submitted: subCounts.get(key) || 0, implemented: implCounts.get(key) || 0 });
        cur = addMonths(cur, 1);
      }
    } else if (ebGranularity === 'quarter') {
      let s = new Date(new Date(minTime).getFullYear(), Math.floor(new Date(minTime).getMonth()/3)*3, 1);
      let e = new Date(new Date(maxTime).getFullYear(), Math.floor(new Date(maxTime).getMonth()/3)*3, 1);
      let cur = s;
      while (cur.getTime() <= e.getTime()) {
        const key = `${cur.getFullYear()}-Q${Math.floor(cur.getMonth()/3)+1}`;
        out.push({ label: formatBucketLabel(key,'quarter'), submitted: subCounts.get(key) || 0, implemented: implCounts.get(key) || 0 });
        cur = addQuarters(cur, 1);
      }
    } else {
      const minY = new Date(minTime).getFullYear();
      const maxY = new Date(maxTime).getFullYear();
      for (let y=minY; y<=maxY; y++) {
        const key = `${y}`;
        out.push({ label: formatBucketLabel(key,'year'), submitted: subCounts.get(key) || 0, implemented: implCounts.get(key) || 0 });
      }
    }
    return out;
  }, [ebs, ebGranularity, ebStartDate, ebEndDate]);

  // Distinct palettes per chart
  const managerColors = ['#2563eb', '#10b981', '#f97316', '#8b5cf6', '#ef4444', '#06b6d4', '#7c3aed', '#f59e0b'];
  const departmentColors = ['#7c3aed', '#3b82f6', '#06b6d4', '#10b981', '#f97316', '#ef4444', '#60a5fa', '#f59e0b'];
  const milestoneColors = ['#14b8a6', '#0ea5e9', '#a78bfa', '#f97316', '#ef4444', '#60a5fa', '#84cc16', '#f59e0b'];
  const pieColors = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];
  // Explicit status -> color mapping so 'Terminé' uses green and is consistent
  const statusColorMap: Record<string, string> = {
    'En cours': '#3b82f6',      // blue
    'Non commencé': '#6b7280',  // gray
    'Suspendu': '#f59e0b',      // amber
    'Terminé': '#10b981',       // green
    'Annulé': '#ef4444',        // red
  };

  // EB charts aggregates
  const ebStatusData = useMemo(() => aggregateCounts(ebs, 'status'), [ebs]);
  const ebDepartmentData = useMemo(() => aggregateCounts(ebs, 'department'), [ebs]);
  const ebStatusColorMap: Record<string,string> = {
    'Soumise': '#3b82f6',
    'Validée': '#10b981',
    'Rejetée': '#ef4444',
    'Implémentée': '#16a34a',
  };

  // Risks aggregates
  const riskCriticalityData = useMemo(() => aggregateCounts(risks, 'criticality'), [risks]);
  const riskStatusData = useMemo(() => aggregateCounts(risks, 'status'), [risks]);
  const riskCritColorMap: Record<string,string> = {
    'Critique': '#dc2626',
    'Élevé': '#f97316',
    'Modéré': '#f59e0b',
    'Non significatif': '#6b7280',
  };
  const riskStatusColorMap: Record<string,string> = {
    'Ouvert': '#ef4444',
    'Clôturé': '#10b981',
  };

  // Top projects by critical open risks
  const topProjectsCriticalRisks = useMemo(() => {
    const counts = new Map<string, number>();
    risks.filter((r:any) => (r.criticality === 'Critique') && (r.status === 'Ouvert')).forEach((r:any) => {
      const pid = String(r.projectId ?? r.project_id ?? '');
      if (!pid) return;
      counts.set(pid, (counts.get(pid) || 0) + 1);
    });
    const items = Array.from(counts.entries()).map(([pid, count]) => {
      const p = projects.find(pp => String(pp.id) === pid);
      return { name: p?.name || `Projet ${pid}`, count };
    });
    return items.sort((a,b) => b.count - a.count).slice(0, 10);
  }, [risks, projects]);

  // No project list on dashboard — dashboards shows only stats and charts.

  return (
    <div className="p-4 md:p-6 w-full space-y-4 md:space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">Tableau de Bord Global</h1>
      </div>

      {(loading || loadingExtra) && (
        <CenteredSpinner label="Chargement du tableau de bord..." />
      )}

      {/* Statistiques générales */}
      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Projets</CardTitle>
            <CheckCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">En Cours</CardTitle>
            <Clock className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{stats.enCours}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Terminés</CardTitle>
            <CheckCircle className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{stats.termines}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">En Retard</CardTitle>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{stats.enRetard}</div>
          </CardContent>
        </Card>
      </div>

  {/* Graphiques: projets par manager / département / statut / jalon */}
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Projets par Chef de Projet</CardTitle>
          </CardHeader>
          <CardContent>
            <Dialog>
              <DialogTrigger asChild>
                <div style={{ width: '100%', height: 240, cursor: 'zoom-in' }} className="focus:outline-none md:h-[260px]" tabIndex={0}>
                  <ResponsiveContainer>
                    <BarChart data={managerData} margin={{ top: 24, right: 16, left: 10, bottom: 70 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} angle={-25} textAnchor="end" interval={0} height={60} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count">
                        <LabelList dataKey="count" position="top" />
                        {managerData.map((d, i) => <Cell key={d.name} fill={managerColors[i % managerColors.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </DialogTrigger>
              <DialogContent className="w-screen h-screen max-w-none p-6 sm:rounded-none">
                <DialogHeader>
                  <DialogTitle>Projets par Chef de Projet — Agrandi (Échap pour fermer)</DialogTitle>
                </DialogHeader>
                <div style={{ width: '100%', height: '80vh' }}>
                  <ResponsiveContainer>
                    <BarChart data={managerData} margin={{ top: 24, right: 32, left: 20, bottom: 100 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 14 }} angle={-35} textAnchor="end" interval={0} height={100} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count">
                        <LabelList dataKey="count" position="top" />
                        {managerData.map((d, i) => <Cell key={d.name} fill={managerColors[i % managerColors.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Évolution des projets terminés</CardTitle>
            <div className="flex items-center gap-2">
              <label className="text-sm">Début</label>
              <input type="date" value={startDate} onChange={(e:any) => setStartDate(e.target.value)} className="border rounded px-2 py-1 text-sm" />
              <label className="text-sm">Fin</label>
              <input type="date" value={endDate} onChange={(e:any) => setEndDate(e.target.value)} className="border rounded px-2 py-1 text-sm" />
              <select value={granularity} onChange={(e:any) => setGranularity(e.target.value)} className="border rounded px-2 py-1 text-sm">
                <option value="month">Par mois</option>
                <option value="quarter">Par trimestre</option>
                <option value="year">Par année</option>
              </select>
            </div>
          </CardHeader>
          <CardContent>
            <div style={{ width: '100%', height: 260 }} className="md:h-[300px]">
              <ResponsiveContainer>
                <LineChart data={completedByPeriod} margin={{ top: 20, right: 24, left: 10, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" angle={-35} textAnchor="end" height={60} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="count" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Projets par Département</CardTitle>
          </CardHeader>
          <CardContent>
            <Dialog>
              <DialogTrigger asChild>
                <div style={{ width: '100%', height: 240, cursor: 'zoom-in' }} className="focus:outline-none md:h-[260px]" tabIndex={0}>
                  <ResponsiveContainer>
                    <BarChart data={departmentData} margin={{ top: 24, right: 16, left: 10, bottom: 70 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} angle={-25} textAnchor="end" interval={0} height={60} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count">
                        <LabelList dataKey="count" position="top" />
                        {departmentData.map((d, i) => <Cell key={d.name} fill={departmentColors[i % departmentColors.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </DialogTrigger>
              <DialogContent className="w-screen h-screen max-w-none p-6 sm:rounded-none">
                <DialogHeader>
                  <DialogTitle>Projets par Département — Agrandi (Échap pour fermer)</DialogTitle>
                </DialogHeader>
                <div style={{ width: '100%', height: '80vh' }}>
                  <ResponsiveContainer>
                    <BarChart data={departmentData} margin={{ top: 24, right: 32, left: 20, bottom: 100 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 14 }} angle={-35} textAnchor="end" interval={0} height={100} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count">
                        <LabelList dataKey="count" position="top" />
                        {departmentData.map((d, i) => <Cell key={d.name} fill={departmentColors[i % departmentColors.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Projets par Statut</CardTitle>
          </CardHeader>
          <CardContent>
            <Dialog>
              <DialogTrigger asChild>
                <div style={{ width: '100%', height: 240, cursor: 'zoom-in' }} className="flex items-center focus:outline-none md:h-[260px]" tabIndex={0}>
                  <ResponsiveContainer>
                    <BarChart data={statusData} layout="vertical" margin={{ top: 16, right: 16, left: 60, bottom: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" allowDecimals={false} />
                      <YAxis dataKey="name" type="category" width={140} />
                      <Tooltip />
                      <Bar dataKey="count">
                        <LabelList dataKey="count" position="right" />
                        {statusData.map((s, i) => (
                          <Cell key={s.name} fill={statusColorMap[s.name] ?? pieColors[i % pieColors.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </DialogTrigger>
              <DialogContent className="w-screen h-screen max-w-none p-6 sm:rounded-none">
                <DialogHeader>
                  <DialogTitle>Projets par Statut — Agrandi (Échap pour fermer)</DialogTitle>
                </DialogHeader>
                <div style={{ width: '100%', height: '80vh' }}>
                  <ResponsiveContainer>
                    <BarChart data={statusData} layout="vertical" margin={{ top: 20, right: 32, left: 160, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" allowDecimals={false} />
                      <YAxis dataKey="name" type="category" width={200} />
                      <Tooltip />
                      <Bar dataKey="count">
                        <LabelList dataKey="count" position="right" />
                        {statusData.map((s, i) => (
                          <Cell key={s.name} fill={statusColorMap[s.name] ?? pieColors[i % pieColors.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Projets par Type</CardTitle>
          </CardHeader>
          <CardContent>
            <Dialog>
              <DialogTrigger asChild>
                <div style={{ width: '100%', height: 240, cursor: 'zoom-in' }} className="flex items-center justify-center focus:outline-none md:h-[260px]" tabIndex={0}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={typeData} dataKey="count" nameKey="name" cx="50%" cy="45%" outerRadius={80} label>
                        {typeData.map((s, i) => (
                          <Cell key={s.name} fill={typeColorMap[s.name] ?? pieColors[i % pieColors.length]} />
                        ))}
                      </Pie>
                      <Legend layout="horizontal" verticalAlign="bottom" align="center" />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </DialogTrigger>
              <DialogContent className="w-screen h-screen max-w-none p-6 sm:rounded-none">
                <DialogHeader>
                  <DialogTitle>Projets par Type — Agrandi (Échap pour fermer)</DialogTitle>
                </DialogHeader>
                <div style={{ width: '100%', height: '80vh' }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={typeData} dataKey="count" nameKey="name" cx="50%" cy="45%" outerRadius={220} label>
                        {typeData.map((s, i) => (
                          <Cell key={s.name} fill={typeColorMap[s.name] ?? pieColors[i % pieColors.length]} />
                        ))}
                      </Pie>
                      <Legend layout="horizontal" verticalAlign="bottom" align="center" />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>

      {/* Projets par Jalons (milestone) */}
      <Card>
        <CardHeader>
          <CardTitle>Projets par Jalons</CardTitle>
        </CardHeader>
        <CardContent>
          <div style={{ width: '100%', height: 240 }} className="md:h-[260px]">
            <Dialog>
              <DialogTrigger asChild>
                <div style={{ width: '100%', height: '100%', cursor: 'zoom-in' }} tabIndex={0} className="focus:outline-none">
                  <ResponsiveContainer>
                    <BarChart data={topNWithOthers(aggregateCounts(projects, 'milestone'), 10)} margin={{ top: 24, right: 16, left: 10, bottom: 70 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} angle={-25} textAnchor="end" interval={0} height={60} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count">
                        <LabelList dataKey="count" position="top" />
                        {topNWithOthers(aggregateCounts(projects, 'milestone'), 10).map((d, i) => <Cell key={d.name} fill={milestoneColors[i % milestoneColors.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </DialogTrigger>
              <DialogContent className="w-screen h-screen max-w-none p-6 sm:rounded-none">
                <DialogHeader>
                  <DialogTitle>Projets par Jalons — Agrandi (Échap pour fermer)</DialogTitle>
                </DialogHeader>
                <div style={{ width: '100%', height: '80vh' }}>
                  <ResponsiveContainer>
                    <BarChart data={topNWithOthers(aggregateCounts(projects, 'milestone'), 10)} margin={{ top: 24, right: 32, left: 20, bottom: 100 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 14 }} angle={-35} textAnchor="end" interval={0} height={100} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count">
                        <LabelList dataKey="count" position="top" />
                        {topNWithOthers(aggregateCounts(projects, 'milestone'), 10).map((d, i) => <Cell key={d.name} fill={milestoneColors[i % milestoneColors.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </CardContent>
      </Card>
      </div>

      {/* EB and Risks section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-4">
        {/* EB par Statut */}
        <Card>
          <CardHeader>
            <CardTitle>EB par Statut</CardTitle>
          </CardHeader>
          <CardContent>
            {ebStatusData.length === 0 ? (
              <div className="text-sm text-muted-foreground">Aucune EB</div>
            ) : (
            <Dialog>
              <DialogTrigger asChild>
                <div style={{ width: '100%', height: 240, cursor: 'zoom-in' }} className="flex items-center focus:outline-none md:h-[260px]" tabIndex={0}>
                  <ResponsiveContainer>
                    <BarChart data={ebStatusData} layout="vertical" margin={{ top: 16, right: 16, left: 80, bottom: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" allowDecimals={false} />
                      <YAxis dataKey="name" type="category" width={160} />
                      <Tooltip />
                      <Bar dataKey="count">
                        <LabelList dataKey="count" position="right" />
                        {ebStatusData.map((s, i) => (
                          <Cell key={s.name} fill={ebStatusColorMap[s.name] ?? pieColors[i % pieColors.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </DialogTrigger>
              <DialogContent className="w-screen h-screen max-w-none p-6 sm:rounded-none">
                <DialogHeader>
                  <DialogTitle>EB par Statut — Agrandi (Échap pour fermer)</DialogTitle>
                </DialogHeader>
                <div style={{ width: '100%', height: '80vh' }}>
                  <ResponsiveContainer>
                    <BarChart data={ebStatusData} layout="vertical" margin={{ top: 24, right: 32, left: 200, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" allowDecimals={false} />
                      <YAxis dataKey="name" type="category" width={240} />
                      <Tooltip />
                      <Bar dataKey="count">
                        <LabelList dataKey="count" position="right" />
                        {ebStatusData.map((s, i) => (
                          <Cell key={s.name} fill={ebStatusColorMap[s.name] ?? pieColors[i % pieColors.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </DialogContent>
            </Dialog>
            )}
          </CardContent>
        </Card>

        {/* Risques par Statut (pie chart for variety) */}
        <Card>
          <CardHeader>
            <CardTitle>Risques par Statut</CardTitle>
          </CardHeader>
          <CardContent>
            {riskStatusData.length === 0 ? (
              <div className="text-sm text-muted-foreground">Aucun risque</div>
            ) : (
            <Dialog>
              <DialogTrigger asChild>
                <div style={{ width: '100%', height: 240, cursor: 'zoom-in' }} className="flex items-center justify-center focus:outline-none md:h-[260px]" tabIndex={0}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={riskStatusData} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                        {riskStatusData.map((s, i) => (
                          <Cell key={s.name} fill={riskStatusColorMap[s.name] ?? pieColors[i % pieColors.length]} />
                        ))}
                      </Pie>
                      <Legend layout="horizontal" verticalAlign="bottom" align="center" />
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </DialogTrigger>
              <DialogContent className="w-screen h-screen max-w-none p-6 sm:rounded-none">
                <DialogHeader>
                  <DialogTitle>Risques par Statut — Agrandi (Échap pour fermer)</DialogTitle>
                </DialogHeader>
                <div style={{ width: '100%', height: '80vh' }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={riskStatusData} dataKey="count" nameKey="name" cx="50%" cy="45%" outerRadius={220} label>
                        {riskStatusData.map((s, i) => (
                          <Cell key={s.name} fill={riskStatusColorMap[s.name] ?? pieColors[i % pieColors.length]} />
                        ))}
                      </Pie>
                      <Legend layout="horizontal" verticalAlign="bottom" align="center" />
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </DialogContent>
            </Dialog>
            )}
          </CardContent>
        </Card>

        {/* Risques par Criticité */}
        <Card>
          <CardHeader>
            <CardTitle>Risques par Criticité</CardTitle>
          </CardHeader>
          <CardContent>
            {riskCriticalityData.length === 0 ? (
              <div className="text-sm text-muted-foreground">Aucun risque</div>
            ) : (
            <Dialog>
              <DialogTrigger asChild>
                <div style={{ width: '100%', height: 240, cursor: 'zoom-in' }} className="flex items-center focus:outline-none md:h-[260px]" tabIndex={0}>
                  <ResponsiveContainer>
                    <BarChart data={riskCriticalityData} layout="vertical" margin={{ top: 16, right: 16, left: 80, bottom: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" allowDecimals={false} />
                      <YAxis dataKey="name" type="category" width={160} />
                      <Tooltip />
                      <Bar dataKey="count">
                        <LabelList dataKey="count" position="right" />
                        {riskCriticalityData.map((s, i) => (
                          <Cell key={s.name} fill={riskCritColorMap[s.name] ?? pieColors[i % pieColors.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </DialogTrigger>
              <DialogContent className="w-screen h-screen max-w-none p-6 sm:rounded-none">
                <DialogHeader>
                  <DialogTitle>Risques par Criticité — Agrandi (Échap pour fermer)</DialogTitle>
                </DialogHeader>
                <div style={{ width: '100%', height: '80vh' }}>
                  <ResponsiveContainer>
                    <BarChart data={riskCriticalityData} layout="vertical" margin={{ top: 24, right: 32, left: 200, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" allowDecimals={false} />
                      <YAxis dataKey="name" type="category" width={240} />
                      <Tooltip />
                      <Bar dataKey="count">
                        <LabelList dataKey="count" position="right" />
                        {riskCriticalityData.map((s, i) => (
                          <Cell key={s.name} fill={riskCritColorMap[s.name] ?? pieColors[i % pieColors.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </DialogContent>
            </Dialog>
            )}
          </CardContent>
        </Card>

        {/* Section déplacée: Top projets par risques Critiques (ouverts) -> Tableau de bord opérationnel */}
      </div>

      {/* Evolutions temporelles: risques et EB */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-4 mt-4">
        {/* Evolution Risques: ouverts vs clôturés */}
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Évolution des Risques (Ouverts vs Clôturés)</CardTitle>
            <div className="flex items-center gap-2">
              <label className="text-sm">Début</label>
              <input type="date" value={riskStartDate} onChange={(e:any) => setRiskStartDate(e.target.value)} className="border rounded px-2 py-1 text-sm" />
              <label className="text-sm">Fin</label>
              <input type="date" value={riskEndDate} onChange={(e:any) => setRiskEndDate(e.target.value)} className="border rounded px-2 py-1 text-sm" />
              <select value={riskGranularity} onChange={(e:any) => setRiskGranularity(e.target.value)} className="border rounded px-2 py-1 text-sm">
                <option value="month">Par mois</option>
                <option value="quarter">Par trimestre</option>
                <option value="year">Par année</option>
              </select>
            </div>
          </CardHeader>
          <CardContent>
            <div style={{ width: '100%', height: 260 }} className="md:h-[300px]">
              <ResponsiveContainer>
                <LineChart data={riskEvolutionByPeriod} margin={{ top: 20, right: 24, left: 10, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" angle={-35} textAnchor="end" height={60} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="opened" name="Ouverts" stroke="#ef4444" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="closed" name="Clôturés" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Evolution EB: soumises vs implémentées */}
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Évolution des EB (Soumises vs Implémentées)</CardTitle>
            <div className="flex items-center gap-2">
              <label className="text-sm">Début</label>
              <input type="date" value={ebStartDate} onChange={(e:any) => setEbStartDate(e.target.value)} className="border rounded px-2 py-1 text-sm" />
              <label className="text-sm">Fin</label>
              <input type="date" value={ebEndDate} onChange={(e:any) => setEbEndDate(e.target.value)} className="border rounded px-2 py-1 text-sm" />
              <select value={ebGranularity} onChange={(e:any) => setEbGranularity(e.target.value)} className="border rounded px-2 py-1 text-sm">
                <option value="month">Par mois</option>
                <option value="quarter">Par trimestre</option>
                <option value="year">Par année</option>
              </select>
            </div>
          </CardHeader>
          <CardContent>
            <div style={{ width: '100%', height: 260 }} className="md:h-[300px]">
              <ResponsiveContainer>
                <LineChart data={ebEvolutionByPeriod} margin={{ top: 20, right: 24, left: 10, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" angle={-35} textAnchor="end" height={60} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="submitted" name="Soumises" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="implemented" name="Implémentées" stroke="#16a34a" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* No project table on dashboard; the Projects menu contains the list */}
    </div>
  );
}