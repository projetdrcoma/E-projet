import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useProjects } from '../hooks/useProjects';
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

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { getProject, calculateProjectProgress, calculateTimeConsumed, getOverdueTasks } = useProjects();
  
  const project = id ? getProject(id) : null;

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
            <p className="text-xs text-muted-foreground">sur {project.tasks.length} tâches</p>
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
          <ProjectChart projectId={project.id} />
        </CardContent>
      </Card>

      {/* Onglets pour les détails */}
      <Tabs defaultValue="tasks" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="tasks">Tâches ({project.tasks.length})</TabsTrigger>
          <TabsTrigger value="risks">Risques ({project.risks.length})</TabsTrigger>
          <TabsTrigger value="evolutions">Évolutions ({project.evolutions.length})</TabsTrigger>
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