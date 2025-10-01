import useLocalStorage from '@/hooks/useLocalStorage';
import { Project, ProjectProgress } from '../types/project';

export function useProjects() {
  const [projects, setProjects] = useLocalStorage<Project[]>('projects', []);
  const [projectProgress, setProjectProgress] = useLocalStorage<ProjectProgress[]>('projectProgress', []);

  const addProject = (project: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>) => {
    const newProject: Project = {
      ...project,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setProjects(prev => [...prev, newProject]);
    return newProject;
  };

  const updateProject = (id: string, updates: Partial<Project>) => {
    setProjects(prev =>
      prev.map(project =>
        project.id === id
          ? { ...project, ...updates, updatedAt: new Date().toISOString() }
          : project
      )
    );
  };

  const deleteProject = (id: string) => {
    setProjects(prev => prev.filter(project => project.id !== id));
    setProjectProgress(prev => prev.filter(progress => progress.projectId !== id));
  };

  const getProject = (id: string) => {
    return projects.find(project => project.id === id);
  };

  const calculateProjectProgress = (project: Project): number => {
    if (project.tasks.length === 0) return 0;
    const totalProgress = project.tasks.reduce((sum, task) => sum + task.progress, 0);
    return Math.round(totalProgress / project.tasks.length);
  };

  const calculateTimeConsumed = (project: Project): number => {
    const now = new Date();
    const start = new Date(project.plannedStartDate);
    const end = new Date(project.plannedEndDate);
    
    if (now < start) return 0;
    if (now > end) return 100;
    
    const totalDuration = end.getTime() - start.getTime();
    const elapsed = now.getTime() - start.getTime();
    
    return Math.round((elapsed / totalDuration) * 100);
  };

  const getOverdueTasks = (project: Project): number => {
    const now = new Date();
    return project.tasks.filter(task => 
      task.dueDate && 
      new Date(task.dueDate) < now && 
      task.progress < 100
    ).length;
  };

  const recordProgress = (projectId: string, progress: number, plannedProgress: number) => {
    const today = new Date().toISOString().split('T')[0];
    const existingIndex = projectProgress.findIndex(
      p => p.projectId === projectId && p.date === today
    );

    const newProgress: ProjectProgress = {
      projectId,
      date: today,
      progress,
      plannedProgress,
    };

    if (existingIndex >= 0) {
      setProjectProgress(prev =>
        prev.map((p, index) => index === existingIndex ? newProgress : p)
      );
    } else {
      setProjectProgress(prev => [...prev, newProgress]);
    }
  };

  const getProjectProgressHistory = (projectId: string): ProjectProgress[] => {
    return projectProgress
      .filter(p => p.projectId === projectId)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  };

  return {
    projects,
    addProject,
    updateProject,
    deleteProject,
    getProject,
    calculateProjectProgress,
    calculateTimeConsumed,
    getOverdueTasks,
    recordProgress,
    getProjectProgressHistory,
  };
}