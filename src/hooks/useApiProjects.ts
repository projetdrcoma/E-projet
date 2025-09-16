import { useEffect, useState } from 'react';
import { Project } from '../types/project';

const API_URL = 'http://localhost:3001';

export function useApiProjects() {
  // Mettre à jour un projet
  const updateProject = async (id: number, project: Partial<Project>) => {
    setError(null);
    try {
      const res = await fetch(`${API_URL}/projects/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project),
      });
      const updated = await res.json();
  setProjects(prev => prev.map(p => String(p.id) === String(id) ? updated : p));
      return updated;
    } catch (err) {
      setError('Erreur lors de la modification du projet');
      return null;
    }
  };
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Récupérer tous les projets
  const fetchProjects = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/projects`);
      const data = await res.json();
      setProjects(data);
    } catch (err) {
      setError('Erreur lors du chargement des projets');
    } finally {
      setLoading(false);
    }
  };

  // Ajouter un projet
  const addProject = async (project: Partial<Project>) => {
    setError(null);
    try {
      const res = await fetch(`${API_URL}/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project),
      });
      const newProject = await res.json();
      setProjects(prev => [...prev, newProject]);
      return newProject;
    } catch (err) {
      setError('Erreur lors de l’ajout du projet');
      return null;
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  // Listen for task updates and refresh projects (so dashboard reflects changes)
  useEffect(() => {
    const handler = (e: any) => {
      const payload = e?.detail;
      // if a task was updated/created/deleted, refresh projects to update counts
      if (payload) fetchProjects();
    };
    window.addEventListener('task:updated', handler as EventListener);
    return () => window.removeEventListener('task:updated', handler as EventListener);
  }, []);

  return { projects, loading, error, fetchProjects, addProject, updateProject };
}
