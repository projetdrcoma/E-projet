import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApiTasks } from '../hooks/useApiTasks';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Plus, Edit, Trash2, CheckCircle, Circle } from 'lucide-react';
import SubtaskList from './SubtaskList';
import TaskReminders from './TaskReminders';

const API_URL = 'http://localhost:3001';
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

  // Utility: human label for progress status and corresponding badge color
  function getStatusLabel(progress: number | string) {
    const p = Number(progress) || 0;
    if (p === 0) return 'Non commencé';
    if (p === 100) return 'Terminé';
    return 'En cours';
  }

  function getStatusColor(progress: number | string) {
    const p = Number(progress) || 0;
    if (p === 0) return 'bg-gray-100 text-gray-800';
    if (p === 100) return 'bg-green-100 text-green-800';
    return 'bg-blue-100 text-blue-800';
  }

  // A task is considered overdue when:
  // - it's not finished and the due date is past
  // - OR it was finished but the actual end date is after the due date
  function isTaskOverdue(task: Task) {
    if (!task || !task.dueDate) return false;
    const due = new Date(task.dueDate);
    const now = new Date();
    const progress = Number(task.progress || 0);
    // incomplete and past due
    if (progress < 100 && due < now) return true;
    // completed but finished after due date
    if (progress >= 100 && task.actualEndDate) {
      const end = new Date(task.actualEndDate);
      return end > due;
    }
    return false;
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
  const [expandedTaskId, setExpandedTaskId] = useState<number | null>(null);
  const [taskForm, setTaskForm] = useState<{
    name: string;
    description: string;
    phase: TaskPhase;
    progress: number;
    dueDate: string;
    assignee: string;
  actualStartDate?: string;
  actualEndDate?: string;
  }>({
    name: '',
    description: '',
    phase: 'Conception',
    progress: 0,
    dueDate: '',
    assignee: '',
  actualStartDate: '',
  actualEndDate: '',
  });

  // Extend task form to include actual start/end dates
  // (we'll add them dynamically to the object via setTaskForm)

  const phases = ['Conception', 'Développement', 'Test/Correction', 'Déploiement'];

  // Filters
  const [statusFilter, setStatusFilter] = useState<'all' | 'not-started' | 'in-progress' | 'done'>('all');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [phaseFilter, setPhaseFilter] = useState<'all' | TaskPhase>('all');
  const [searchParams, setSearchParams] = useSearchParams();

  const applyStatus = (task: Task) => {
    const p = Number(task.progress || 0);
    if (statusFilter === 'all') return true;
    if (statusFilter === 'not-started') return p === 0;
    if (statusFilter === 'done') return p === 100;
    if (statusFilter === 'in-progress') return p > 0 && p < 100;
    return true;
  };

  // derive lists for selects
  const assignees = Array.from(new Set((tasks || []).map(t => t.assignee).filter(Boolean))).sort();

  const filteredTasks = (tasks || []).filter(t => {
    if (!applyStatus(t)) return false;
    if (overdueOnly && !isTaskOverdue(t)) return false;
    if (searchText) {
      const q = searchText.toLowerCase();
      const name = (t.name || '').toLowerCase();
      const desc = (t.description || '').toLowerCase();
      if (!name.includes(q) && !desc.includes(q)) return false;
    }
    if (assigneeFilter !== 'all' && (t.assignee || '') !== assigneeFilter) return false;
    if (phaseFilter !== 'all' && (t.phase || '') !== phaseFilter) return false;
    return true;
  });

  // initialize filters from URL params on mount
  useEffect(() => {
    const s = searchParams.get('s') || '';
    const st = searchParams.get('status') || 'all';
    const od = searchParams.get('overdue') === '1';
    const asg = searchParams.get('assignee') || 'all';
    const ph = (searchParams.get('phase') as TaskPhase) || 'all';
    setSearchText(s);
    setStatusFilter(st as any);
    setOverdueOnly(od);
    setAssigneeFilter(asg);
    setPhaseFilter(ph as any);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // push filter changes to URL (debounce not necessary for these small app)
  useEffect(() => {
    const params: any = {};
    if (searchText) params.s = searchText;
    if (statusFilter && statusFilter !== 'all') params.status = statusFilter;
    if (overdueOnly) params.overdue = '1';
    if (assigneeFilter && assigneeFilter !== 'all') params.assignee = assigneeFilter;
    if (phaseFilter && phaseFilter !== 'all') params.phase = phaseFilter;
    setSearchParams(params, { replace: true });
  }, [searchText, statusFilter, overdueOnly, assigneeFilter, phaseFilter, setSearchParams]);

  const handleAddTask = () => {
    setEditingTask(null);
    setTaskForm({
      name: '',
      description: '',
      phase: 'Conception',
      progress: 0,
  dueDate: '',
  assignee: '',
  actualStartDate: '',
  actualEndDate: '',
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
  actualStartDate: task.actualStartDate ? (task.actualStartDate.split('T')[0]) : '',
  actualEndDate: task.actualEndDate ? (task.actualEndDate.split('T')[0]) : '',
    });
    setIsTaskDialogOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-lg font-semibold">Tâches du Projet</h3>
          <div className="text-sm text-muted-foreground">Affichage: {filteredTasks.length} / {(tasks || []).length}</div>
          <div className="flex items-center gap-3 mt-2 flex-wrap">
            <label className="text-sm">Filtrer:</label>
            <input
              placeholder="Recherche par nom/description"
              className="border px-2 py-1 rounded"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)} className="border px-2 py-1 rounded">
              <option value="all">Tous</option>
              <option value="not-started">Non commencé</option>
              <option value="in-progress">En cours</option>
              <option value="done">Terminé</option>
            </select>
            <select value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)} className="border px-2 py-1 rounded">
              <option value="all">Tous les assignés</option>
              {assignees.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
            <select value={phaseFilter} onChange={(e) => setPhaseFilter(e.target.value as any)} className="border px-2 py-1 rounded">
              <option value="all">Toutes les phases</option>
              {phases.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
            <label className="text-sm flex items-center gap-2">
              <input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} />
              En retard seulement
            </label>
          </div>
        </div>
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
                  <Label htmlFor="taskActualStart">Date de début effective</Label>
                  <Input
                    id="taskActualStart"
                    type="date"
                    value={(taskForm as any).actualStartDate ? (taskForm as any).actualStartDate.split('T')[0] : ''}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, actualStartDate: e.target.value }))}
                  />
                </div>
                <div>
                  <Label htmlFor="taskDueDate">Date d'Échéance</Label>
                  <Input
                    id="taskDueDate"
                    type="date"
                    value={taskForm.dueDate}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, dueDate: e.target.value }))}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="taskAssignee">Assigné à</Label>
                  <Input
                    id="taskAssignee"
                    value={taskForm.assignee}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, assignee: e.target.value }))}
                    placeholder="Nom de la personne"
                  />
                </div>
                <div>
                  <Label htmlFor="taskActualEnd">Date de fin effective</Label>
                  <Input
                    id="taskActualEnd"
                    type="date"
                    value={(taskForm as any).actualEndDate ? (taskForm as any).actualEndDate.split('T')[0] : ''}
                    onChange={(e) => setTaskForm(prev => ({ ...prev, actualEndDate: e.target.value }))}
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
          {filteredTasks.map((task) => (
            <Card key={task.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-lg">{task.name}</CardTitle>
                      {task.actualStartDate && task.actualEndDate ? (
                        <Badge className="bg-gray-100 text-gray-800">{Math.round((new Date(task.actualEndDate).getTime() - new Date(task.actualStartDate).getTime()) / (1000*60*60*24))}j</Badge>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge className={getPhaseColor(task.phase)}>
                        {task.phase}
                      </Badge>
                      <Badge className={getStatusColor(task.progress)}>
                        {getStatusLabel(task.progress)}
                      </Badge>
                      {/* Overdue indicator (includes tasks finished late) */}
                      {isTaskOverdue(task) ? (
                        <Badge className="bg-red-100 text-red-800">En retard</Badge>
                      ) : null}
                    </div>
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
                  {task.actualStartDate && task.actualEndDate ? (
                    <div className="text-sm text-muted-foreground">
                      Durée: {Math.round((new Date(task.actualEndDate).getTime() - new Date(task.actualStartDate).getTime()) / (1000*60*60*24))}j
                    </div>
                  ) : null}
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
                <div>
                  <button className="text-sm text-primary underline" onClick={() => setExpandedTaskId(expandedTaskId === task.id ? null : task.id)}>
                    {expandedTaskId === task.id ? 'Masquer les sous-tâches' : 'Afficher les sous-tâches'}
                  </button>
                  {expandedTaskId === task.id ? (
                    <div className="mt-3">
                      <SubtaskList taskId={task.id} />
                      <TaskReminders taskId={task.id} />
                      <TaskDelayEditor task={task} onSaved={() => {
                        // refresh tasks via the hook by fetching the task
                        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: { id: task.id } }));
                      }} />
                    </div>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
// Removed duplicate and stray JSX after main return block
}

function TaskDelayEditor({ task, onSaved }: { task: any; onSaved?: () => void }) {
  const [reasons, setReasons] = useState<any[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [daysImpact, setDaysImpact] = useState<number>(0);
  const { toast } = useToast();

  useEffect(() => {
  fetch(`${API_URL}/delay_reasons`).then(r => r.json()).then(setReasons).catch(() => setReasons([]));
  // load existing delay; if none, fetch task and compute daysImpact client-side
  fetch(`${API_URL}/tasks/${task.id}/delay`).then(r => {
      if (!r.ok) return null;
      return r.json();
    }).then((d:any) => {
      if (d) {
        setSelected(d.reasonId);
        setNote(d.note || '');
        setDaysImpact(d.daysImpact || 0);
      } else {
        // compute from task
    fetch(`${API_URL}/tasks/${task.id}`).then(r => r.json()).then((t:any) => {
          if (!t) return;
          const due = t.dueDate;
          let end = t.actualEndDate;
          if (!end && (t.progress === 100 || t.progress === '100')) end = new Date().toISOString();
          if (due && end) {
            const msPerDay = 1000 * 60 * 60 * 24;
            const diff = Math.ceil((new Date(end).getTime() - new Date(due).getTime()) / msPerDay);
            setDaysImpact(Math.max(0, diff));
          }
        }).catch(() => {});
      }
  }).catch(() => {});
  }, [task.id]);

  const save = async () => {
    if (!selected) return;
    try {
  const res = await fetch(`${API_URL}/tasks/${task.id}/delay`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reasonId: selected, daysImpact, note })
      });
      if (!res.ok) throw new Error(`Server responded ${res.status}`);
  toast({ title: 'Motif enregistré', variant: 'default' });
      // broadcast change so project details and charts refresh
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: { id: task.id, projectId: task.projectId } }));
      if (onSaved) onSaved();
    } catch (e) {
      toast({ title: 'Erreur', description: String(e), variant: 'destructive' });
    }
  };

  const remove = async () => {
    try {
  // call DELETE endpoint to remove the task delay record
  const res = await fetch(`${API_URL}/tasks/${task.id}/delay`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`Server responded ${res.status}`);
  // clear local state and notify listeners
  setSelected(null);
  setNote('');
  setDaysImpact(0);
  toast({ title: 'Motif supprimé', variant: 'default' });
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: { id: task.id, projectId: task.projectId } }));
  if (onSaved) onSaved();
    } catch (e) {
      toast({ title: 'Erreur', description: String(e), variant: 'destructive' });
    }
  };

  return (
    <div className="mt-4 border-t pt-4">
      <h4 className="text-sm font-medium mb-2">Motif de retard (Phase 1)</h4>
      <div className="flex gap-2 items-center">
        <select value={selected ?? ''} onChange={(e) => setSelected(e.target.value ? Number(e.target.value) : null)} className="border px-2 py-1 rounded">
          <option value="">-- Aucune --</option>
          {reasons.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
  <input type="number" className="border px-2 py-1 rounded w-28" value={daysImpact} onChange={(e) => setDaysImpact(parseInt(e.target.value) || 0)} placeholder="Jours impact (calculé)" />
        <input className="border px-2 py-1 rounded flex-1" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optionnelle)" />
        <Button size="sm" onClick={save}>Enregistrer</Button>
        <Button size="sm" variant="outline" onClick={remove}>Supprimer</Button>
      </div>
    </div>
  );
}