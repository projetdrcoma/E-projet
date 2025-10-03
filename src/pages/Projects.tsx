import React, { useMemo, useState } from 'react';
import { useApiProjects } from '../hooks/useApiProjects';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Link } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { computeProjectProgressWeighted, computeTimeConsumed, getOverdueTasks } from '@/lib/projectUtils';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from '@/components/ui/select';
import useLocalStorage from '@/hooks/useLocalStorage';

export default function Projects() {
  const { projects } = useApiProjects();
  const [weights] = useLocalStorage('pg:phaseWeights', undefined as any);

  const [q, setQ] = useLocalStorage<string>('projects.q', '');
  const [filterManager, setFilterManager] = useLocalStorage<string>('projects.filterManager', '');
  const [filterDepartment, setFilterDepartment] = useLocalStorage<string>('projects.filterDepartment', '');
  const [filterStatus, setFilterStatus] = useLocalStorage<string>('projects.filterStatus', '');

  // Client-side pagination
  const [page, setPage] = useLocalStorage<number>('projects.page', 1);
  const pageSize = 10;

  const managers = useMemo(() => Array.from(new Set(projects.map(p => p.projectManager).filter(Boolean))), [projects]);
  const departments = useMemo(() => Array.from(new Set(projects.map(p => p.department).filter(Boolean))), [projects]);
  const statuses = useMemo(() => Array.from(new Set(projects.map(p => p.status).filter(Boolean))), [projects]);

  const filteredProjects = useMemo(() => {
    return projects.filter(p => {
      if (q && !p.name?.toLowerCase().includes(q.toLowerCase())) return false;
      if (filterManager && String(p.projectManager) !== String(filterManager)) return false;
      if (filterDepartment && String(p.department) !== String(filterDepartment)) return false;
      if (filterStatus && String(p.status) !== String(filterStatus)) return false;
      return true;
    });
  }, [projects, q, filterManager, filterDepartment, filterStatus]);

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

  const handleDeleteProject = async (id) => {
    if (!window.confirm('Voulez-vous vraiment supprimer ce projet ?')) return;
    try {
      const { error } = await (await import('../lib/supabase')).default.from('projects').delete().eq('id', id);
      if (error) throw error;
      window.location.reload();
    } catch (e) {
      alert('Erreur lors de la suppression du projet: ' + String(e));
    }
  };

  return (
    <div className="p-4 md:p-6 w-full space-y-4 md:space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">Projets</h1>
        <Link to="/projects/new">
          <Button className="w-full sm:w-auto">Nouveau Projet</Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Liste des Projets</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3 mb-4">
            <div className="w-full">
              <Input placeholder="Recherche par nom de projet" value={q} onChange={(e:any) => { setQ(e.target.value); setPage(1); }} />
            </div>
            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
              <Select value={filterManager || '__all__'} onValueChange={(v) => { setFilterManager(v === '__all__' ? '' : v); setPage(1); }}>
                <SelectTrigger className="w-full sm:w-[160px]">
                  <SelectValue>{filterManager || 'Tous les chefs'}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Tous les chefs</SelectItem>
                  {managers.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                </SelectContent>
              </Select>

              <Select value={filterDepartment || '__all__'} onValueChange={(v) => { setFilterDepartment(v === '__all__' ? '' : v); setPage(1); }}>
                <SelectTrigger className="w-full sm:w-[200px]">
                  <SelectValue>{filterDepartment || 'Tous les départements'}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Tous les départements</SelectItem>
                  {departments.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>

              <Select value={filterStatus || '__all__'} onValueChange={(v) => { setFilterStatus(v === '__all__' ? '' : v); setPage(1); }}>
                <SelectTrigger className="w-full sm:w-[160px]">
                  <SelectValue>{filterStatus || 'Tous les statuts'}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Tous les statuts</SelectItem>
                  {statuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>

              <Button variant="ghost" onClick={() => { setQ(''); setFilterManager(''); setFilterDepartment(''); setFilterStatus(''); setPage(1); }} className="w-full sm:w-auto">Effacer</Button>
            </div>
          </div>

          {filteredProjects.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground mb-4">Aucun projet trouvé</p>
              <Link to="/projects/new">
                <Button>Créer un projet</Button>
              </Link>
            </div>
          ) : (
            <>
            <div className="overflow-x-auto -mx-4 sm:mx-0">
              <div className="inline-block min-w-full align-middle">
                <div className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[200px]">Nom du Projet</TableHead>
                  <TableHead className="min-w-[150px]">Département</TableHead>
                  <TableHead className="min-w-[150px]">Chef de Projet</TableHead>
                  <TableHead className="min-w-[120px]">Statut</TableHead>
                  <TableHead className="min-w-[140px]">Avancement</TableHead>
                  <TableHead className="min-w-[140px]">Délai Consommé</TableHead>
                  <TableHead className="min-w-[140px]">Tâches en Retard</TableHead>
                  <TableHead className="min-w-[160px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredProjects.slice((page-1)*pageSize, page*pageSize).map((project) => {
                  let progress = project.currentProgress != null ? Number(project.currentProgress) : computeProjectProgressWeighted(project, weights);
                  let timeConsumed = project.timeConsumed != null ? Number(project.timeConsumed) : computeTimeConsumed(project);
                  let overdueTasks = project.overdueCount != null ? Number(project.overdueCount) : getOverdueTasks(project);

                  if (!Number.isFinite(progress) || isNaN(progress)) progress = 0;
                  if (!Number.isFinite(timeConsumed) || isNaN(timeConsumed)) timeConsumed = 0;
                  progress = Math.max(0, Math.min(100, Math.round(progress)));
                  timeConsumed = Math.max(0, Math.min(100, Math.round(timeConsumed)));

                  return (
                    <TableRow key={project.id}>
                      <TableCell className="font-medium">{project.name}</TableCell>
                      <TableCell>
                        <Badge className={getDepartmentColor(project.department)}>
                          {project.department}
                        </Badge>
                      </TableCell>
                      <TableCell>{project.projectManager}</TableCell>
                      <TableCell>
                        <Badge className={getStatusColor(project.status)}>
                          {project.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress value={progress} className="w-16" />
                          <span className="text-sm text-muted-foreground">{progress}%</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress value={timeConsumed} className={`w-16 ${timeConsumed > progress ? 'text-red-500' : ''}`} />
                          <span className="text-sm text-muted-foreground">{timeConsumed}%</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {overdueTasks > 0 ? (
                          <Badge variant="destructive">{overdueTasks}</Badge>
                        ) : (
                          <span className="text-muted-foreground">0</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Link to={`/projects/${project.id}`}>
                            <Button variant="ghost" size="sm">
                              <Eye className="h-4 w-4" />
                            </Button>
                          </Link>
                          <Button variant="destructive" size="sm" onClick={() => handleDeleteProject(project.id)}>
                            Supprimer
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
                </div>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-between mt-4 gap-3">
              <div className="text-sm text-muted-foreground">Affichage {Math.min((page-1)*pageSize+1, filteredProjects.length)} - {Math.min(page*pageSize, filteredProjects.length)} sur {filteredProjects.length}</div>
              <div className="flex gap-2">
                <Button disabled={page <= 1} onClick={() => setPage(Math.max(1, page - 1))} size="sm">Préc</Button>
                <span className="px-2 py-1 text-sm">{page} / {Math.max(1, Math.ceil(filteredProjects.length / pageSize))}</span>
                <Button disabled={page >= Math.ceil(filteredProjects.length / pageSize)} onClick={() => setPage(Math.min(Math.ceil(filteredProjects.length / pageSize), page + 1))} size="sm">Suiv</Button>
              </div>
            </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
