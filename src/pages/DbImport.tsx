import React, { useEffect, useState } from 'react';
import { useApiProjects } from '../hooks/useApiProjects';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const API_URL = 'http://localhost:3001';

export default function DbImport() {
  const { projects } = useApiProjects();
  const [projectId, setProjectId] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<any>(null);
  const [uploading, setUploading] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if (projects && projects.length > 0) setProjectId(String(projects[0].id));
  }, [projects]);

  const downloadTemplate = async () => {
  if (!projectId) return;
  const res = await fetch(`${API_URL}/db/template?projectId=${projectId}`);
    if (!res.ok) {
      setMessage('Erreur lors du téléchargement du template');
      return;
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
  a.download = `tasks_template_project_${projectId}.xlsx`;
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  const upload = async () => {
    if (!file || !projectId) {
      setMessage('Sélectionnez un projet et un fichier');
      return;
    }
    setUploading(true);
    setResult(null);
    setMessage('');
    try {
      const fd = new FormData();
      fd.append('projectId', String(projectId));
      fd.append('file', file);
      const res = await fetch(`${API_URL}/db/import`, { method: 'POST', body: fd });
      const data = await res.json();
      setResult(data);
      if (res.ok) {
        setMessage(`Importé: ${data.inserted || 0} tâches`);
        // notify other parts of the app to refresh
        window.dispatchEvent(new Event('task:updated'));
      } else {
        setMessage(data.error || 'Erreur à limport');
      }
    } catch (e:any) {
      setMessage(String(e));
      setResult({ error: String(e) });
    } finally {
      setUploading(false);
    }
  };

  const clearProjectTasks = async () => {
    if (!projectId) {
      setMessage('Sélectionnez un projet');
      return;
    }
    if (!confirm('Supprimer toutes les tâches de ce projet ? Cette action est irréversible.')) return;
    setClearing(true);
    setResult(null);
    try {
      const res = await fetch(`${API_URL}/db/clear?projectId=${encodeURIComponent(String(projectId))}`, { method: 'DELETE' });
      const data = await res.json();
      setResult({ cleared: data });
      setMessage(`Tâches supprimées: ${data.deleted || 0}`);
      window.dispatchEvent(new Event('task:updated'));
    } catch (e:any) {
      setMessage(String(e));
      setResult({ error: String(e) });
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">Import Massif de Tâches</h1>
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div>
          <Label>Projet</Label>
          <Select value={projectId ?? ''} onValueChange={(v) => setProjectId(v || null)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {projects.map(p => (
                <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Template</Label>
          <div className="flex gap-2">
              <Button onClick={downloadTemplate}>Télécharger le template XLSX</Button>
          </div>
        </div>
      </div>

      <div className="mb-4">
  <Label>Fichier XLSX rempli</Label>
  <Input type="file" accept=".xlsx, .xls" onChange={(e:any) => setFile(e.target.files?.[0] ?? null)} />
      </div>

  <div className="flex gap-2">
  <Button onClick={upload} disabled={uploading}>{uploading ? 'Importation...' : 'Importer'}</Button>
    <Button variant="outline" onClick={() => { setFile(null); setMessage(''); setResult(null); }}>Réinitialiser</Button>
    <Button variant="destructive" onClick={clearProjectTasks} disabled={clearing}>{clearing ? 'Suppression...' : 'Vider la table'}</Button>
  </div>

      {message && <div className="mt-4 text-sm text-muted-foreground">{message}</div>}
      {result && (
        <div className="mt-4">
          <h3 className="font-semibold">Détails de l'import</h3>
          <pre className="text-xs mt-2 bg-slate-800 p-2 rounded text-white">{JSON.stringify(result, null, 2)}</pre>
        </div>
      )}

      <div className="mt-6 text-sm text-muted-foreground">
        Template attendu : colonnes `name,description,phase,progress,dueDate,assignee,actualStartDate,actualEndDate` (date format YYYY-MM-DD) — format XLSX
      </div>
    </div>
  );
}
