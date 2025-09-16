import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useProjectDetails } from '../hooks/useProjectDetails';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Edit, Plus, AlertTriangle, TrendingUp, Calendar, Users } from 'lucide-react';
import { TaskList } from '../components/TaskList';
import { ProjectChart } from '../components/ProjectChart';
import { RiskList } from '../components/RiskList';
import { EvolutionList } from '../components/EvolutionList';
import { ProgressList } from '../components/ProgressList';
import { SlippageList } from '../components/SlippageList';
import DelayStats from '../components/DelayStats';

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { details: project, loading, error, fetchDetails } = useProjectDetails(id);
  const [selectedSlippageId, setSelectedSlippageId] = useState<number | null>(null);

  // Calcul du taux d'avancement (moyenne des tâches)
  const calculateProjectProgress = (project) => {
    const tasks = project.tasks || [];
    if (tasks.length === 0) return 0;
    const totalProgress = tasks.reduce((sum, task) => sum + (task.progress || 0), 0);
    return Math.round(totalProgress / tasks.length);
  };

  // Calcul du délai consommé
  const calculateTimeConsumed = (project) => {
    if (!project.plannedStartDate || !project.plannedEndDate) return 0;
    const now = new Date();
    const start = new Date(project.plannedStartDate);
    const end = new Date(project.plannedEndDate);
    if (now < start) return 0;
    if (now > end) return 100;
    const totalDuration = end.getTime() - start.getTime();
    const elapsed = now.getTime() - start.getTime();
    return Math.round((elapsed / totalDuration) * 100);
  };

  // Nombre de tâches en retard
  const isTaskOverdue = (task) => {
    if (!task || !task.dueDate) return false;
    const due = new Date(task.dueDate);
    const now = new Date();
    const progress = Number(task.progress || 0);
    if (progress < 100 && due < now) return true;
    if (progress >= 100 && task.actualEndDate) {
      const end = new Date(task.actualEndDate);
      return end > due;
    }
    return false;
  };

  const getOverdueTasks = (project) => {
    const tasks = project.tasks || [];
    return tasks.filter(task => isTaskOverdue(task)).length;
  };

  if (!project) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="text-center py-12">
          <h2 className="text-2xl font-bold mb-4">Projet non trouvé</h2>
          <Link to="/">
            <Button>Retour au tableau de bord</Button>
          </Link>
        </div>
      </div>
    );
  }

  const progress = calculateProjectProgress(project);
  const timeConsumed = calculateTimeConsumed(project);
  const overdueTasks = getOverdueTasks(project);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Terminé':
        return 'bg-green-500/10 text-green-600 border-green-500/20';
      case 'En cours':
        return 'bg-blue-500/10 text-blue-600 border-blue-500/20';
      case 'En attente':
        return 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20';
      case 'Annulé':
        return 'bg-red-500/10 text-red-600 border-red-500/20';
      default:
        return 'bg-gray-500/10 text-gray-600 border-gray-500/20';
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* En-tête */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => navigate('/')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Retour
          </Button>
          <div>
            <h1 className="text-3xl font-bold">{project.name}</h1>
            <p className="text-muted-foreground">{project.description}</p>
          </div>
        </div>
        
        <div className="flex gap-2">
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

      {/* Informations générales */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
              <select value={selectedSlippageId ?? ''} onChange={(e) => setSelectedSlippageId(e.target.value ? Number(e.target.value) : null)} className="border px-2 py-1 rounded">
                <option value="">Dernier (par défaut)</option>
                {project.slippages.map((s:any) => (
                  <option key={s.id} value={s.id}>{`${new Date(s.dateRecorded).toLocaleDateString('fr-FR')} → ${new Date(s.newEndDate).toLocaleDateString('fr-FR')} (${s.days}j)`}</option>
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

      {/* Onglets pour les détails */}
      <Tabs defaultValue="tasks" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="tasks">Tâches ({(project.tasks || []).length})</TabsTrigger>
          <TabsTrigger value="risks">Risques ({(project.risks || []).length})</TabsTrigger>
          <TabsTrigger value="evolutions">Évolutions ({(project.evolutions || []).length})</TabsTrigger>
          <TabsTrigger value="info">Informations</TabsTrigger>
        </TabsList>

        <TabsContent value="tasks">
          <TaskList project={project} />
        </TabsContent>

        <TabsContent value="risks">
          <RiskList project={project} />
        </TabsContent>

        <TabsContent value="evolutions">
          <EvolutionList project={project} />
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
                    <p className="text-sm">{new Date(project.plannedStartDate).toLocaleDateString('fr-FR')}</p>
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-muted-foreground">Date de Fin Prévue</Label>
                    <p className="text-sm">{new Date(project.plannedEndDate).toLocaleDateString('fr-FR')}</p>
                  </div>
                  {project.actualStartDate && (
                    <div>
                      <Label className="text-sm font-medium text-muted-foreground">Date de Début Réelle</Label>
                      <p className="text-sm">{new Date(project.actualStartDate).toLocaleDateString('fr-FR')}</p>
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