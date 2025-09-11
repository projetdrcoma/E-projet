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

  return { details, loading, error, fetchDetails };
}
