import React, { useMemo } from 'react';
import { useApiProjects } from '../hooks/useApiProjects';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Link } from 'react-router-dom';
import { AlertTriangle, Clock, CheckCircle } from 'lucide-react';
import { getOverdueTasks } from '@/lib/projectUtils';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell, Legend, CartesianGrid, LabelList } from 'recharts';
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogHeader } from '@/components/ui/dialog';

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

  // No project list on dashboard — dashboards shows only stats and charts.

  return (
    <div className="p-4 md:p-6 w-full space-y-4 md:space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">Tableau de Bord Global</h1>
      </div>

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
                <div style={{ width: '100%', height: 240, cursor: 'zoom-in' }} className="flex items-center justify-center focus:outline-none md:h-[260px]" tabIndex={0}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={statusData} dataKey="count" nameKey="name" cx="50%" cy="45%" outerRadius={80} label>
                        {statusData.map((s, i) => (
                          <Cell key={s.name} fill={statusColorMap[s.name] ?? pieColors[i % pieColors.length]} />
                        ))}
                      </Pie>
                      <Legend layout="horizontal" verticalAlign="bottom" align="center" />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </DialogTrigger>
              <DialogContent className="w-screen h-screen max-w-none p-6 sm:rounded-none">
                <DialogHeader>
                  <DialogTitle>Projets par Statut — Agrandi (Échap pour fermer)</DialogTitle>
                </DialogHeader>
                <div style={{ width: '100%', height: '80vh' }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={statusData} dataKey="count" nameKey="name" cx="50%" cy="45%" outerRadius={220} label>
                          {statusData.map((s, i) => (
                            <Cell key={s.name} fill={statusColorMap[s.name] ?? pieColors[i % pieColors.length]} />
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

      {/* No project table on dashboard; the Projects menu contains the list */}
    </div>
  );
}