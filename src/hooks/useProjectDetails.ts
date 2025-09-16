import { useEffect, useState } from 'react';

const API_URL = 'http://localhost:3001';

export function useProjectDetails(projectId) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchDetails = async () => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/projects/${projectId}/details`);
      const data = await res.json();
      setDetails(data);
    } catch (err) {
      setError('Erreur lors du chargement des détails du projet');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchDetails(); }, [projectId]);

  // Listen for task updates and refetch project details when a task changes
  useEffect(() => {
    const handler = (e: any) => {
      const payload = e?.detail;
      if (!payload) return;
      // If the event contains a full task with projectId or an id only, refetch to update project totals and chart
      if (payload.projectId || payload.id) {
        fetchDetails();
      }
    };
    window.addEventListener('task:updated', handler as EventListener);
    return () => window.removeEventListener('task:updated', handler as EventListener);
  }, [projectId]);

  // Periodic refresh to catch tasks that become overdue without user action
  useEffect(() => {
    if (!projectId) return;
    // refresh every 5 minutes
    const interval = setInterval(() => {
      fetchDetails();
    }, 1000 * 60 * 5);

    // also schedule a fetch at next midnight to catch day rollover
    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const msUntilMidnight = tomorrow.getTime() - now.getTime();
    const midnightTimeout = setTimeout(function midnightHandler() {
      fetchDetails();
      // schedule next midnight
      setTimeout(midnightHandler, 1000 * 60 * 60 * 24);
    }, msUntilMidnight + 1000);

    return () => {
      clearInterval(interval);
      clearTimeout(midnightTimeout as any);
    };
  }, [projectId]);

  return { details, loading, error, fetchDetails };
}
