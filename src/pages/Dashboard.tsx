import { useApiProjects } from '../hooks/useApiProjects';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Link } from 'react-router-dom';
import { Eye, AlertTriangle, Clock, CheckCircle } from 'lucide-react';

export default function Dashboard() {
  // Fonction de suppression de projet
  // (Déjà déclarée plus haut, suppression de la duplication)
  const { projects, loading, error } = useApiProjects();

  // Fonctions de calcul simplifiées (à adapter selon structure backend)
  const calculateProjectProgress = (project) => 0;
  const calculateTimeConsumed = (project) => 0;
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
    return tasks.filter(t => isTaskOverdue(t)).length;
  };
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

  // Fonction de suppression de projet
  const handleDeleteProject = async (id) => {
    if (!window.confirm('Voulez-vous vraiment supprimer ce projet ?')) return;
    try {
      await fetch(`http://localhost:3001/projects/${id}`, { method: 'DELETE' });
      window.location.reload();
    } catch (e) {
      alert('Erreur lors de la suppression du projet');
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-foreground">Tableau de Bord Global</h1>
      </div>

      {/* Statistiques générales */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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

      {/* Liste des projets */}
      <Card>
        <CardHeader>
          <CardTitle>Liste des Projets</CardTitle>
        </CardHeader>
        <CardContent>
          {projects.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground mb-4">Aucun projet créé pour le moment</p>
              <Link to="/projects/new">
                <Button>Créer votre premier projet</Button>
              </Link>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nom du Projet</TableHead>
                  <TableHead>Département</TableHead>
                  <TableHead>Chef de Projet</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Avancement</TableHead>
                  <TableHead>Délai Consommé</TableHead>
                  <TableHead>Tâches en Retard</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {projects.map((project) => {
                  const progress = project.currentProgress != null ? project.currentProgress : calculateProjectProgress(project);
                  const timeConsumed = project.timeConsumed != null ? project.timeConsumed : calculateTimeConsumed(project);
                  const overdueTasks = project.overdueCount != null ? project.overdueCount : getOverdueTasks(project);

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
                          <Progress 
                            value={timeConsumed} 
                            className={`w-16 ${timeConsumed > progress ? 'text-red-500' : ''}`} 
                          />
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
          )}
        </CardContent>
      </Card>
    </div>
  );
}