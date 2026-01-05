import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { useApiTasks } from '../hooks/useApiTasks';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Plus, Edit, Trash2, CheckCircle, Circle } from 'lucide-react';
import SubtaskList from './SubtaskList';
import { CenteredSpinner } from '@/components/ui/spinner';
import TaskReminders from './TaskReminders';

import supabase from '../lib/supabase';
import useLocalStorage from '../hooks/useLocalStorage';
import { Project, Task, SubTask, TaskPhase } from '../types/project';
import { camelizeKeys } from '../lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';

interface TaskListProps {
  project: Project;
  openTaskId?: string | null;
}

export function TaskList({ project, openTaskId }: TaskListProps) {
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

  // Filters (persisted to localStorage)
  const [statusFilter, setStatusFilter] = useLocalStorage<'all' | 'not-started' | 'in-progress' | 'done'>('tasklist:statusFilter', 'all');
  const [overdueOnly, setOverdueOnly] = useLocalStorage<boolean>('tasklist:overdueOnly', false);
  const [searchText, setSearchText] = useLocalStorage<string>('tasklist:searchText', '');
  const [assigneeFilter, setAssigneeFilter] = useLocalStorage<string>('tasklist:assigneeFilter', 'all');
  const [phaseFilter, setPhaseFilter] = useLocalStorage<'all' | TaskPhase>('tasklist:phaseFilter', 'all');
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();

  const resetFilters = () => {
    setSearchText('');
    setStatusFilter('all');
    setOverdueOnly(false);
    setAssigneeFilter('all');
    setPhaseFilter('all');
    setSearchParams({}, { replace: true });
  };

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
    setStatusFilter(st as 'all' | 'not-started' | 'in-progress' | 'done');
    setOverdueOnly(od);
    setAssigneeFilter(asg);
    setPhaseFilter(ph as 'all' | TaskPhase);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // push filter changes to URL (debounce not necessary for these small app)
  useEffect(() => {
    const params: Record<string, string> = {};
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

  // If parent requested to open a specific task by id, open it when tasks are available
  useEffect(() => {
    if (!openTaskId) return;
    if (!tasks || tasks.length === 0) return;
    const found = tasks.find(t => String(t.id) === String(openTaskId));
    if (found) {
      // small delay to ensure state and rendering are stable
      setTimeout(() => {
        // expand and scroll the card into view
        setExpandedTaskId(Number(found.id));
        const el = document.querySelector(`[data-task-id="${found.id}"]`);
        if (el) {
          (el as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        // open the edit dialog
        handleEditTask(found);
        // remove openTask from URL to prevent reopening on refresh
        try {
          const url = new URL(window.location.href);
          if (url.searchParams.has('openTask')) {
            url.searchParams.delete('openTask');
            window.history.replaceState({}, '', url.toString());
          }
        } catch (e) {
          console.warn('Could not update URL to remove openTask', e);
        }
      }, 50);
    }
  }, [openTaskId, tasks]);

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
            <select aria-label="Filtre statut" title="Filtre statut" value={statusFilter} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setStatusFilter(e.target.value as 'all' | 'not-started' | 'in-progress' | 'done')} className="border px-2 py-1 rounded">
              <option value="all">Tous</option>
              <option value="not-started">Non commencé</option>
              <option value="in-progress">En cours</option>
              <option value="done">Terminé</option>
            </select>
            <select aria-label="Filtre assigné" title="Filtre assigné" value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)} className="border px-2 py-1 rounded">
              <option value="all">Tous les assignés</option>
              {assignees.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
            <select aria-label="Filtre phase" title="Filtre phase" value={phaseFilter} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setPhaseFilter(e.target.value as 'all' | TaskPhase)} className="border px-2 py-1 rounded">
              <option value="all">Toutes les phases</option>
              {phases.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
            <label className="text-sm flex items-center gap-2">
              <input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} />
              En retard seulement
            </label>
            <Button variant="outline" size="sm" onClick={resetFilters}>Réinitialiser</Button>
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
                    onValueChange={(value: string) => setTaskForm(prev => ({ ...prev, phase: value as TaskPhase }))}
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
                    value={taskForm.actualStartDate ? taskForm.actualStartDate.split('T')[0] : ''}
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
                    value={taskForm.actualEndDate ? taskForm.actualEndDate.split('T')[0] : ''}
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
        <CenteredSpinner label="Chargement des tâches..." />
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
            <Card key={task.id} data-task-id={task.id}>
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
                        <div className="flex items-center gap-2">
                          <Badge className="bg-red-100 text-red-800">En retard</Badge>
                          <button
                            className="text-xs underline text-red-700 hover:text-red-800"
                            onClick={() => {
                              setExpandedTaskId(task.id);
                              setTimeout(() => {
                                const el = document.getElementById(`delay-editor-${task.id}`);
                                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              }, 50);
                            }}
                            title="Ajouter un motif de retard"
                          >
                            Ajouter motif retard
                          </button>
                        </div>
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
                      <TaskDelayEditor task={task} isOverdue={isTaskOverdue(task)} anchorId={`delay-editor-${task.id}`} onSaved={() => {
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

type DelayReason = { id: number; label: string };

function TaskDelayEditor({ task, onSaved, isOverdue, anchorId }: { task: Task; onSaved?: () => void; isOverdue?: boolean; anchorId?: string }) {
  const [reasons, setReasons] = useState<DelayReason[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [daysImpact, setDaysImpact] = useState<number>(0);
  const [hasExisting, setHasExisting] = useState(false);
  const { toast } = useToast();

  const taskProjectId = (() => {
    const t = task as unknown as Record<string, unknown>;
    return (t['project_id'] ?? t['projectId'] ?? null) as unknown;
  })();

  useEffect(() => {
  (async () => {
    try {
      const supabase = (await import('../lib/supabase')).default;
      const { data: reasonsRows } = await supabase.from('delay_reasons').select('*').order('id', { ascending: true });
      const safe = ((reasonsRows ?? []) as Array<Record<string, unknown>>)
        .map((r) => {
          const id = Number(r['id'] ?? 0);
          const label = String(r['label'] ?? r['name'] ?? '');
          return { id, label };
        })
        .filter((r) => Number.isFinite(r.id) && r.id > 0 && r.label.length > 0);
      setReasons(safe);
    } catch (e) {
      console.warn('Could not load delay reasons', e);
      setReasons([]);
    }
    // load existing delay; if none, fetch task and compute daysImpact client-side
      try {
      const supabase = (await import('../lib/supabase')).default;
      // try reading latest from task_delays; there may be multiple rows -> pick last one to avoid 406 from maybeSingle
      const { data: existing, error: exErr } = await supabase
        .from('task_delays')
        .select('*')
        .eq('task_id', task.id)
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (exErr) throw exErr;
      if (existing) {
        const e = camelizeKeys(existing as Record<string, unknown>) as Record<string, unknown>;
        const reasonId = Number(e['reasonId'] ?? e['reason_id'] ?? 0);
        if (reasonId) setSelected(reasonId);
        setNote(String(e['note'] ?? ''));
        setDaysImpact(Number(e['daysImpact'] ?? e['days_impact'] ?? 0));
        setHasExisting(true);
      } else {
        // compute from task
        const { data: t, error: tErr } = await supabase.from('tasks').select('*').eq('id', task.id).maybeSingle();
        if (!t || tErr) {
          // nothing to compute
        } else {
          const tt = camelizeKeys(t as Record<string, unknown>) as Record<string, unknown>;
          const due = tt['dueDate'] as string | undefined;
          let end = tt['actualEndDate'] as string | undefined;
          if (!end && (Number((t as Record<string, unknown>)['progress'] ?? 0) === 100 || String((t as Record<string, unknown>)['progress']) === '100')) end = new Date().toISOString();
          if (due && end) {
            const msPerDay = 1000 * 60 * 60 * 24;
            const diff = Math.ceil((new Date(end).getTime() - new Date(due).getTime()) / msPerDay);
            setDaysImpact(Math.max(0, diff));
          }
        }
      }
    } catch (e) {
      console.warn('Could not load task delay or task info', e);
    }
  })();
  }, [task.id]);

  const save = async () => {
    if (!selected) return;
      try {
      const supabase = (await import('../lib/supabase')).default;
      // upsert into task_delays
  const payload = { task_id: task.id, reason_id: selected, days_impact: daysImpact, note };
  const { data, error } = await supabase.from('task_delays').upsert([payload], { onConflict: 'task_id' }).select().single();
      if (error) throw error;
      toast({ title: 'Motif enregistré', variant: 'default' });
      // broadcast change so project details and charts refresh
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: { id: task.id, projectId: taskProjectId } }));
      if (onSaved) onSaved();
    } catch (e) {
      toast({ title: 'Erreur', description: String(e), variant: 'destructive' });
    }
  };

  const remove = async () => {
    try {
      const supabase = (await import('../lib/supabase')).default;
  const { error } = await supabase.from('task_delays').delete().eq('task_id', task.id);
      if (error) throw error;
      // clear local state and notify listeners
      setSelected(null);
      setNote('');
      setDaysImpact(0);
      toast({ title: 'Motif supprimé', variant: 'default' });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: { id: task.id, projectId: taskProjectId } }));
      if (onSaved) onSaved();
    } catch (e) {
      toast({ title: 'Erreur', description: String(e), variant: 'destructive' });
    }
  };

  const canEdit = !!isOverdue || hasExisting;

  return (
    <div id={anchorId} className="mt-4 border-t pt-4">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-sm font-medium">Motif de retard (Phase 1)</h4>
        {!canEdit && (
          <span className="text-xs text-muted-foreground">La tâche n'est pas en retard — édition désactivée</span>
        )}
      </div>
      <div className="flex gap-2 items-center">
        <select aria-label="Motif de retard" title="Motif de retard" disabled={!canEdit} value={selected ?? ''} onChange={(e) => setSelected(e.target.value ? Number(e.target.value) : null)} className="border px-2 py-1 rounded disabled:bg-gray-100">
          <option value="">-- Aucune --</option>
          {reasons.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
  <input disabled={!canEdit} type="number" className="border px-2 py-1 rounded w-28 disabled:bg-gray-100" value={daysImpact} onChange={(e) => setDaysImpact(parseInt(e.target.value) || 0)} placeholder="Jours impact (calculé)" />
        <input disabled={!canEdit} className="border px-2 py-1 rounded flex-1 disabled:bg-gray-100" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optionnelle)" />
        <Button size="sm" onClick={save} disabled={!canEdit} title={canEdit ? '' : 'Disponible uniquement pour les tâches en retard'}>Enregistrer</Button>
        <Button size="sm" variant="outline" onClick={remove}>Supprimer</Button>
      </div>
    </div>
  );
}