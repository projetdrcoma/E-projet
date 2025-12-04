import React, { useMemo, useState, useEffect } from 'react';
import { CenteredSpinner } from '@/components/ui/spinner';
import { useApiProjects } from '../hooks/useApiProjects';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Link } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { computeProjectProgressWeighted, computeTimeConsumed, computeDelayDays } from '@/lib/projectUtils';
import supabase from '../lib/supabase';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from '@/components/ui/select';
import useLocalStorage from '@/hooks/useLocalStorage';

export default function Projects() {
  const { projects, loading } = useApiProjects();
  const [weights] = useLocalStorage('pg:phaseWeights', undefined as any);

  const [q, setQ] = useLocalStorage<string>('projects.q', '');
  const [filterManager, setFilterManager] = useLocalStorage<string>('projects.filterManager', '');
  const [filterDepartment, setFilterDepartment] = useLocalStorage<string>('projects.filterDepartment', '');
  const [filterStatus, setFilterStatus] = useLocalStorage<string>('projects.filterStatus', '');
  const [filterType, setFilterType] = useLocalStorage<string>('projects.filterType', '');
  const [programsMap, setProgramsMap] = useState<Record<string, string>>({});

  useEffect(() => {
    (async () => {
      try {
        const { data } = await supabase.from('programmes').select('id, name');
        if (Array.isArray(data)) {
          const map: Record<string, string> = {};
          data.forEach((p:any) => { if (p?.id) map[String(p.id)] = p.name; });
          setProgramsMap(map);
        }
      } catch (e) {
        // ignore silently
      }
    })();
  }, []);

  // Client-side pagination
  const [page, setPage] = useLocalStorage<number>('projects.page', 1);
  const pageSize = 10;

  const managers = useMemo(() => Array.from(new Set(projects.map(p => p.projectManager).filter(Boolean))), [projects]);
  const departments = useMemo(() => Array.from(new Set(projects.map(p => p.department).filter(Boolean))), [projects]);
  const statuses = useMemo(() => Array.from(new Set(projects.map(p => p.status).filter(Boolean))), [projects]);
  // Normalize project types for consistent filtering (Agile / Waterfall / Hybride / Inconnu / others)
  const canonicalizeType = (t: any) => {
    if (!t && t !== 0) return 'Inconnu';
    const s = String(t).trim().toLowerCase();
    if (s === '' || s === 'unknown' || s === 'inconnu') return 'Inconnu';
    if (s === 'mixte' || s === 'hybride' || s === 'hybrid') return 'Hybride';
    if (s.includes('agile')) return 'Agile';
    if (s.includes('water') || s.includes('cascade') || s.includes('waterfall')) return 'Waterfall';
    return s.charAt(0).toUpperCase() + s.slice(1);
  };
  const types = useMemo(() => Array.from(new Set(projects.map(p => canonicalizeType(p?.type)).filter(Boolean))), [projects]);

  const filteredProjects = useMemo(() => {
    // apply same canonicalization for type when filtering
    return projects.filter(p => {
      if (q && !p.name?.toLowerCase().includes(q.toLowerCase())) return false;
      if (filterManager && String(p.projectManager) !== String(filterManager)) return false;
      if (filterDepartment && String(p.department) !== String(filterDepartment)) return false;
      if (filterStatus && String(p.status) !== String(filterStatus)) return false;
      if (filterType) {
        const ct = canonicalizeType(p?.type);
        if (String(ct) !== String(filterType)) return false;
      }
      return true;
    });
  }, [projects, q, filterManager, filterDepartment, filterStatus, filterType]);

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

              <Select value={filterType || '__all__'} onValueChange={(v) => { setFilterType(v === '__all__' ? '' : v); setPage(1); }}>
                <SelectTrigger className="w-full sm:w-[160px]">
                  <SelectValue>{filterType || 'Tous les types'}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Tous les types</SelectItem>
                  {types.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>

              <Button variant="ghost" onClick={() => { setQ(''); setFilterManager(''); setFilterDepartment(''); setFilterStatus(''); setFilterType(''); setPage(1); }} className="w-full sm:w-auto">Effacer</Button>
            </div>
          </div>

          {loading ? (
            <CenteredSpinner label="Chargement des projets..." />
          ) : filteredProjects.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground mb-4">Aucun projet trouvé</p>
              <Link to="/projects/new">
                <Button>Créer un projet</Button>
              </Link>
            </div>
          ) : (
            <>
            <div className="overflow-x-auto">
            <Table className="w-full max-w-full min-w-0">
              <TableHeader>
                <TableRow>
                  <TableHead className="whitespace-normal align-top">Nom du Projet</TableHead>
                  <TableHead className="whitespace-normal">Département</TableHead>
                  <TableHead className="whitespace-normal">Chef de Projet</TableHead>
                  <TableHead className="whitespace-normal">Statut</TableHead>
                  <TableHead className="whitespace-normal">Avancement</TableHead>
                  <TableHead className="whitespace-normal">Délai Consommé</TableHead>
                  <TableHead className="whitespace-normal">Durée de retard</TableHead>
                  <TableHead className="whitespace-normal text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredProjects.slice((page-1)*pageSize, page*pageSize).map((project) => {
                  let progress = project.currentProgress != null ? Number(project.currentProgress) : computeProjectProgressWeighted(project, weights);
                  let timeConsumed = computeTimeConsumed(project);
                  let delayDays = computeDelayDays(project);

                  if (!Number.isFinite(progress) || isNaN(progress)) progress = 0;
                  if (!Number.isFinite(timeConsumed) || isNaN(timeConsumed)) timeConsumed = 0;
                  progress = Math.max(0, Math.min(100, Math.round(progress)));
                  timeConsumed = Math.max(0, Math.min(100, Math.round(timeConsumed)));
                  if (!Number.isFinite(delayDays) || isNaN(delayDays)) delayDays = 0;
                  delayDays = Math.max(0, Math.floor(delayDays));

                  return (
                    <TableRow key={project.id}>
                      <TableCell className="font-medium break-words md:max-w-[260px] max-w-[220px] min-w-0">
                        <div className="truncate">{project.name}</div>
                        {project.programId && programsMap[String(project.programId)] && (
                          <div className="text-xs text-muted-foreground truncate">Programme: {programsMap[String(project.programId)]}</div>
                        )}
                      </TableCell>
                      <TableCell className="max-w-[120px] min-w-0">
                        <Badge className={`${getDepartmentColor(project.department)} text-xs px-2 py-1 truncate inline-block max-w-full overflow-hidden`}>
                          <span className="truncate block">{project.department}</span>
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-[120px] min-w-0">
                        <span title={project.projectManager} className="truncate block text-sm">{project.projectManager}</span>
                      </TableCell>
                      <TableCell>
                        <Badge className={getStatusColor(project.status)}>
                          {project.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress value={progress} className="w-16 md:w-20" />
                          <span className="text-sm text-muted-foreground">{progress}%</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress value={timeConsumed} className={`w-16 md:w-20 ${timeConsumed > progress ? 'text-red-500' : ''}`} />
                          <span className="text-sm text-muted-foreground">{timeConsumed}%</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {delayDays > 0 ? (
                          <Badge variant="destructive">{delayDays} j</Badge>
                        ) : (
                          <span className="text-muted-foreground">0 j</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2 min-w-0">
                          <Link to={`/projects/${project.id}`}>
                            <Button variant="ghost" size="icon" aria-label={`Voir ${project.name}`}>
                              <Eye className="h-4 w-4" />
                            </Button>
                          </Link>
                          <Button variant="destructive" size="icon" aria-label={`Supprimer ${project.name}`} onClick={() => handleDeleteProject(project.id)}>
                            {/* trash icon */}
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 6h18M8 6v12a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V6M10 6V4a2 2 0 0 1 2-2h0a2 2 0 0 1 2 2v2" />
                            </svg>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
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
