import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useProjectDetails } from '../hooks/useProjectDetails';
import { Button } from '@/components/ui/button';
import { CenteredSpinner } from '@/components/ui/spinner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Edit, Plus, AlertTriangle, TrendingUp, Calendar, Users } from 'lucide-react';
import { TaskList } from '../components/TaskList';
import { ProjectChart } from '../components/ProjectChart';
import { RiskList } from '../components/RiskList';
import ProjectEBList from '../components/ProjectEBList';
import { ProgressList } from '../components/ProgressList';
import { SlippageList } from '../components/SlippageList';
import DelayStats from '../components/DelayStats';

import { computeProjectProgressWeighted, computeTimeConsumed } from '@/lib/projectUtils';
import useLocalStorage from '@/hooks/useLocalStorage';

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { details: project, loading, error, fetchDetails } = useProjectDetails(id);
  const [selectedSlippageId, setSelectedSlippageId] = useState<number | null>(null);
  // read configured weights early to avoid changing hook order between renders
  const [weights] = useLocalStorage('pg:phaseWeights', undefined as any);

  // Tabs: go directly to "tasks" if an openTask param is present
  const initialTab = (searchParams.get('openTask') ? 'tasks' : 'synthese');
  const [tab, setTab] = useState<string>(initialTab);
  // Capture initial openTask param once to avoid losing it when children update URL params
  const openTaskIdRef = useRef<string | undefined>(searchParams.get('openTask') ?? undefined);

  // Use shared helpers to compute progress and time consumed

  // Nombre de tâches en retard
  const isTaskOverdue = (task) => {
    if (!task) return false;
    const dueVal = task.dueDate || task.due_date;
    if (!dueVal) return false;
    const due = new Date(dueVal);
    const now = new Date();
    const progress = Number(task.progress || 0);
    if (progress < 100 && due < now) return true;
    const endVal = task.actualEndDate || task.actual_end_date;
    if (progress >= 100 && endVal) {
      const end = new Date(endVal);
      return end > due;
    }
    return false;
  };

  const getOverdueTasks = (project) => {
    const tasks = project.tasks || [];
    return tasks.filter(task => isTaskOverdue(task)).length;
  };

  if (loading) {
    return (
      <div className="p-4 md:p-6 w-full">
        <CenteredSpinner label="Chargement du projet..." />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="p-4 md:p-6 w-full">
        <div className="text-center py-12">
          <h2 className="text-xl md:text-2xl font-bold mb-4">Projet non trouvé</h2>
          <Link to="/">
            <Button>Retour au tableau de bord</Button>
          </Link>
        </div>
      </div>
    );
  }

  const progress = computeProjectProgressWeighted(project, weights);
  const timeConsumed = computeTimeConsumed(project);
  const overdueTasks = getOverdueTasks(project);
  const newEbLink = `/eb/new?projectId=${project.id}&department=${encodeURIComponent(project.department || '')}&type=Evolution`;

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

  

  return (
    <div className="p-4 md:p-6 w-full space-y-4 md:space-y-6">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 w-full sm:w-auto">
          <Button variant="ghost" onClick={() => navigate('/projects')} size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Retour
          </Button>
          <div className="flex-1">
            <h1 className="text-2xl md:text-3xl font-bold">{project.name}</h1>
            <p className="text-sm text-muted-foreground">{project.description}</p>
          </div>
        </div>
        
        <div className="flex gap-2 w-full sm:w-auto">
          <Link to={`/projects/${project.id}/edit`}>
            <Button variant="outline">
              <Edit className="h-4 w-4 mr-2" />
              Modifier
            </Button>
          </Link>
          <Link to={`/projects/${project.id}/summary`}>
            <Button variant="outline">
              {/* simple summary icon */}
              <Calendar className="h-4 w-4 mr-2" />
              Résumé
            </Button>
          </Link>
        </div>
      </div>
      {/* Onglets pour les détails avec une Synthèse en premier */}
  <Tabs value={tab} onValueChange={setTab} className="w-full">
          <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="synthese">Synthèse</TabsTrigger>
          <TabsTrigger value="tasks">Tâches ({(project.tasks || []).length})</TabsTrigger>
          <TabsTrigger value="risks">Risques ({(project.risks || []).length})</TabsTrigger>
          <TabsTrigger value="evolutions">EB rattaché</TabsTrigger>
          <TabsTrigger value="info">Informations</TabsTrigger>
        </TabsList>

        <TabsContent value="synthese" className="space-y-4 md:space-y-6">
          {/* Informations générales */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Avancement</CardTitle>
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold mb-2">{progress}%</div>
                <Progress value={progress} className="w-full" />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Délai Consommé</CardTitle>
                <Calendar className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold mb-2">{timeConsumed}%</div>
                <Progress 
                  value={timeConsumed} 
                  className={`w-full ${timeConsumed > progress ? 'text-red-500' : ''}`} 
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Tâches en Retard</CardTitle>
                <AlertTriangle className="h-4 w-4 text-red-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-red-600">{overdueTasks}</div>
                <p className="text-xs text-muted-foreground">sur {(project.tasks || []).length} tâches</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Chef de Projet</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-lg font-medium">{project.projectManager}</div>
                <Badge className={getStatusColor(project.status)}>
                  {project.status}
                </Badge>
              </CardContent>
            </Card>
          </div>

          {/* Graphique d'avancement */}
          <Card>
            <CardHeader>
              <CardTitle>Graphique d'Avancement</CardTitle>
            </CardHeader>
            <CardContent>
              {/* Slippage selector: choose which glissement to plot (defaults to latest) */}
              {project && project.slippages && project.slippages.length > 0 && (
                <div className="mb-4">
                  <label className="text-sm mr-2">Glissement à afficher :</label>
                    <select title="Sélectionner un glissement" aria-label="Sélectionner un glissement" value={selectedSlippageId ?? ''} onChange={(e) => setSelectedSlippageId(e.target.value ? Number(e.target.value) : null)} className="border px-2 py-1 rounded">
                    <option value="">Dernier (par défaut)</option>
                    {project.slippages.map((s:any) => (
                      <option key={s.id} value={s.id}>{`${new Date(s.dateRecorded || s.date_recorded).toLocaleDateString('fr-FR')} → ${new Date(s.newEndDate || s.new_end || s.newEnd).toLocaleDateString('fr-FR')} (${s.days}j)`}</option>
                    ))}
                  </select>
                </div>
              )}
              <ProjectChart project={project} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Avancement Réel (points)</CardTitle>
            </CardHeader>
            <CardContent>
              <ProgressList projectId={id} onChange={fetchDetails} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Glissements</CardTitle>
            </CardHeader>
            <CardContent>
              <SlippageList projectId={id} project={project} onChange={fetchDetails} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Analyse des motifs de retard</CardTitle>
            </CardHeader>
            <CardContent>
              <DelayStats projectId={id} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tasks">
          <TaskList project={project} openTaskId={openTaskIdRef.current} />
        </TabsContent>

        <TabsContent value="risks">
          <RiskList project={project} />
        </TabsContent>

        <TabsContent value="evolutions">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-semibold">EB rattaché au projet</h3>
            <Link to={newEbLink}>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Nouveau EB
              </Button>
            </Link>
          </div>
          <ProjectEBList projectId={project.id} />
        </TabsContent>

        <TabsContent value="info">
          <Card>
            <CardHeader>
              <CardTitle>Informations du Projet</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <div>
                    <Label className="text-sm font-medium text-muted-foreground">Département</Label>
                    <p className="text-sm">{project.department}</p>
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-muted-foreground">Type</Label>
                    <p className="text-sm">{project.type}</p>
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-muted-foreground">Jalon</Label>
                    <p className="text-sm">{project.milestone}</p>
                  </div>
                </div>
                
                <div className="space-y-3">
                  <div>
                    <Label className="text-sm font-medium text-muted-foreground">Date de Début Prévue</Label>
                    <p className="text-sm">{formatDateSafe(project.plannedStartDate)}</p>
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-muted-foreground">Date de Fin Prévue</Label>
                    <p className="text-sm">{formatDateSafe(project.plannedEndDate)}</p>
                  </div>
                  {project.actualStartDate && (
                    <div>
                      <Label className="text-sm font-medium text-muted-foreground">Date de Début Réelle</Label>
                      <p className="text-sm">{formatDateSafe(project.actualStartDate)}</p>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Label({ children, className }: { children: React.ReactNode; className?: string }) {
  return <label className={className}>{children}</label>;
}

function formatDateSafe(d: any) {
  try {
    if (!d) return '—';
    const date = new Date(d);
    if (isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('fr-FR');
  } catch (e) {
    return '—';
  }
}