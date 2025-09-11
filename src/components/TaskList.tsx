import { useState } from 'react';
import { useApiTasks } from '../hooks/useApiTasks';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Plus, Edit, Trash2, CheckCircle, Circle } from 'lucide-react';
import { Project, Task, SubTask, TaskPhase } from '../types/project';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';

interface TaskListProps {
  project: Project;
}

export function TaskList({ project }: TaskListProps) {
  // Utility to get badge color by phase
  function getPhaseColor(phase: string) {
    switch (phase) {
      case 'Conception': return 'bg-blue-100 text-blue-800';
      case 'Développement': return 'bg-yellow-100 text-yellow-800';
      case 'Test/Correction': return 'bg-purple-100 text-purple-800';
      case 'Déploiement': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  }

  // Handler to save (add/edit) a task
  const handleSaveTask = async () => {
    if (!taskForm.name.trim()) {
      toast({ title: 'Le nom de la tâche est requis', variant: 'destructive' });
      return;
    }
    try {
      if (editingTask) {
        await updateTask(editingTask.id, { ...editingTask, ...taskForm });
        toast({ title: 'Tâche modifiée avec succès' });
      } else {
        await createTask({ ...taskForm, projectId: project.id });
        toast({ title: 'Tâche ajoutée avec succès' });
      }
      setIsTaskDialogOpen(false);
    } catch (err) {
      toast({ title: 'Erreur lors de la sauvegarde', description: String(err), variant: 'destructive' });
    }
  };

  // Handler to delete a task
  const handleDeleteTask = async (taskId: number) => {
    if (window.confirm('Supprimer cette tâche ?')) {
      try {
        await deleteTask(taskId);
        toast({ title: 'Tâche supprimée' });
      } catch (err) {
        toast({ title: 'Erreur lors de la suppression', description: String(err), variant: 'destructive' });
      }
    }
  };

  // Handler to toggle sub-task completion (stub, implement as needed)
  const handleToggleSubTask = (taskId: number, subTaskId: number) => {
    // TODO: Implement backend update for sub-task completion
    toast({ title: 'Fonctionnalité à implémenter', description: 'La gestion des sous-tâches n’est pas encore disponible.' });
  };
  const { tasks, loading, error, createTask, updateTask, deleteTask } = useApiTasks(project.id);
  const { toast } = useToast();
  const [isTaskDialogOpen, setIsTaskDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskForm, setTaskForm] = useState<{
    name: string;
    description: string;
    phase: TaskPhase;
    progress: number;
    dueDate: string;
    assignee: string;
  }>({
    name: '',
    description: '',
    phase: 'Conception',
    progress: 0,
    dueDate: '',
    assignee: '',
  });

  const phases = ['Conception', 'Développement', 'Test/Correction', 'Déploiement'];

  const handleAddTask = () => {
    setEditingTask(null);
    setTaskForm({
      name: '',
      description: '',
      phase: 'Conception',
      progress: 0,
      dueDate: '',
      assignee: '',
    });
    setIsTaskDialogOpen(true);
  };

  const handleEditTask = (task: Task) => {
    setEditingTask(task);
    setTaskForm({
      name: task.name,
      description: task.description,
      phase: task.phase,
      progress: task.progress,
      dueDate: task.dueDate?.split('T')[0] || '',
      assignee: task.assignee || '',
    });
    setIsTaskDialogOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold">Tâches du Projet</h3>
        <Dialog open={isTaskDialogOpen} onOpenChange={setIsTaskDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={handleAddTask}>
              <Plus className="h-4 w-4 mr-2" />
              Ajouter une Tâche
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {editingTask ? 'Modifier la Tâche' : 'Nouvelle Tâche'}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="taskName">Nom de la Tâche *</Label>
                <Input
                  id="taskName"
                  value={taskForm.name}
                  onChange={(e) => setTaskForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Nom de la tâche"
                />
              </div>
              <div>
                <Label htmlFor="taskDescription">Description</Label>
                <Textarea
                  id="taskDescription"
                  value={taskForm.description}
                  onChange={(e) => setTaskForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Description de la tâche"
                  rows={3}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="taskPhase">Phase</Label>
                  <Select 
                    value={taskForm.phase} 
                    onValueChange={(value) => setTaskForm(prev => ({ ...prev, phase: value as any }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {phases.map(phase => (
                        <SelectItem key={phase} value={phase}>{phase}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="taskProgress">Progrès (%)</Label>
                  <Input
                    id="taskProgress"
                    type="number"
                    min="0"
                    max="100"
                    value={taskForm.progress}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, progress: parseInt(e.target.value) || 0 }))}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="taskDueDate">Date d'Échéance</Label>
                  <Input
                    id="taskDueDate"
                    type="date"
                    value={taskForm.dueDate}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, dueDate: e.target.value }))}
                  />
                </div>
                <div>
                  <Label htmlFor="taskAssignee">Assigné à</Label>
                  <Input
                    id="taskAssignee"
                    value={taskForm.assignee}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, assignee: e.target.value }))}
                    placeholder="Nom de la personne"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setIsTaskDialogOpen(false)}>
                  Annuler
                </Button>
                <Button onClick={handleSaveTask}>
                  {editingTask ? 'Modifier' : 'Ajouter'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
      {loading ? (
        <div className="text-center py-8">Chargement des tâches...</div>
      ) : tasks.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <p className="text-muted-foreground mb-4">Aucune tâche créée</p>
            <Button onClick={handleAddTask}>
              <Plus className="h-4 w-4 mr-2" />
              Créer la première tâche
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {tasks.map((task) => (
            <Card key={task.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <CardTitle className="text-lg">{task.name}</CardTitle>
                    <Badge className={getPhaseColor(task.phase)}>
                      {task.phase}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => handleEditTask(task)}>
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={() => handleDeleteTask(task.id)}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {task.description && (
                  <p className="text-sm text-muted-foreground">{task.description}</p>
                )}
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">Progrès:</span>
                    <Progress value={task.progress} className="w-24" />
                    <span className="text-sm font-medium">{task.progress}%</span>
                  </div>
                  {task.dueDate && (
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground">Échéance:</span>
                      <span className="text-sm">{new Date(task.dueDate).toLocaleDateString('fr-FR')}</span>
                    </div>
                  )}
                  {task.assignee && (
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground">Assigné à:</span>
                      <span className="text-sm">{task.assignee}</span>
                    </div>
                  )}
                </div>
                {task.subTasks && task.subTasks.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-medium">Sous-tâches:</h4>
                    <div className="space-y-1">
                      {task.subTasks.map((subTask) => (
                        <div key={subTask.id} className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 w-6 p-0"
                            onClick={() => handleToggleSubTask(task.id, subTask.id)}
                          >
                            {subTask.completed ? (
                              <CheckCircle className="h-4 w-4 text-green-600" />
                            ) : (
                              <Circle className="h-4 w-4 text-muted-foreground" />
                            )}
                          </Button>
                          <span className={`text-sm ${subTask.completed ? 'line-through text-muted-foreground' : ''}`}>
                            {subTask.name}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
// Removed duplicate and stray JSX after main return block
}