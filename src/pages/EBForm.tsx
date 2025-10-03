import { FormEvent, useMemo, useState } from 'react';
import { Department } from '@/types/project';
import { useNavigate } from 'react-router-dom';
import { useSupabaseEB } from '@/hooks/useSupabaseEB';
import { EBRequestType } from '@/types/eb';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useApiProjects } from '@/hooks/useApiProjects';

const departments: Department[] = [
  'SERVICE CLIENTS',
  'RECOUVREMENT',
  'BACK OFFICE',
  'CLIENTS À VALEUR',
  'INTERVENTION',
  'TRANSVERSES/OMG'
];

export default function EBForm() {
  const navigate = useNavigate();
  const { createEB } = useSupabaseEB();
  const { projects } = useApiProjects();
  const [department, setDepartment] = useState('');
  const [requester, setRequester] = useState('');
  const [requestType, setRequestType] = useState<EBRequestType>('Evolution');
  const [description, setDescription] = useState('');
  const [objective, setObjective] = useState('');
  const [impactedTool, setImpactedTool] = useState('');
  const [impactIfNotTreated, setImpactIfNotTreated] = useState('');
  const [projectId, setProjectId] = useState<string | number | null>(null);
  const [submissionDate, setSubmissionDate] = useState<string>(() => new Date().toISOString().slice(0,10));
  const [projectFilter, setProjectFilter] = useState('');

  const filteredProjects = useMemo(() => {
    const list = projects || [];
    const q = projectFilter.trim().toLowerCase();
    if (!q) return list.filter(p => p.status !== 'Terminé');
    return list.filter(p => p.status !== 'Terminé' && (p.name?.toLowerCase().includes(q) || String(p.id).includes(q)));
  }, [projects, projectFilter]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await createEB({
      department,
      requester,
      requestType,
      status: 'Soumise',
      description,
      objective,
      impactedTool,
      impactIfNotTreated,
      projectId: requestType === 'Evolution' ? (projectId ?? null) : null,
      submissionDate: new Date(submissionDate).toISOString(),
    } as any);
    navigate('/eb');
  };

  return (
    <div className="w-full max-w-3xl mx-auto p-4 md:p-6">
      <Card>
        <CardHeader>
          <CardTitle>Nouvelle Expression de Besoin</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={onSubmit}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm">Département</label>
                <Select value={department} onValueChange={v => setDepartment(v as Department)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner un département" />
                  </SelectTrigger>
                  <SelectContent>
                    {departments.map((dept) => (
                      <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm">Demandeur</label>
                <Input value={requester} onChange={e => setRequester(e.target.value)} required />
              </div>
              <div>
                <label className="text-sm">Type de demande</label>
                <Select value={requestType} onValueChange={v => setRequestType(v as EBRequestType)}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner un type" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Evolution">Evolution</SelectItem>
                    <SelectItem value="Projet">Projet</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm">Date de soumission</label>
                <Input type="date" value={submissionDate} onChange={e => setSubmissionDate(e.target.value)} />
              </div>
            </div>

            <div>
              <label className="text-sm">Description</label>
              <Textarea value={description} onChange={e => setDescription(e.target.value)} rows={4} />
            </div>
            <div>
              <label className="text-sm">Objectif</label>
              <Textarea value={objective} onChange={e => setObjective(e.target.value)} rows={3} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm">Outil impacté</label>
                <Input value={impactedTool} onChange={e => setImpactedTool(e.target.value)} />
              </div>
              <div>
                <label className="text-sm">Impact si non traité</label>
                <Textarea value={impactIfNotTreated} onChange={e => setImpactIfNotTreated(e.target.value)} rows={3} />
              </div>
            </div>

            {/* Rattachement projet selon type */}
            {requestType === 'Evolution' ? (
              <div className="space-y-2">
                <label className="text-sm">Rattacher à un projet existant</label>
                <div className="flex items-center gap-2">
                  <Input
                    className="max-w-xs"
                    placeholder="Rechercher…"
                    value={projectFilter}
                    onChange={e => setProjectFilter(e.target.value)}
                  />
                  <Select
                    disabled
                    value={projectId ? String(projectId) : 'none'}
                    onValueChange={(v)=> setProjectId(v === 'none' ? null : (isNaN(Number(v)) ? v : Number(v)))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={'Validez l’EB (dans la fiche) pour rattacher un projet'} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Aucun</SelectItem>
                      {filteredProjects.map(p => (
                        <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="text-sm">Créer un projet à partir de cette EB</label>
                <div>
                  <Button
                    type="submit"
                    disabled
                    title={'Le projet ne peut être créé que lorsque l’EB est Validée (depuis la fiche EB)'}
                  >
                    Enregistrer puis créer le projet
                  </Button>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => history.back()}>Annuler</Button>
              <Button type="submit">Enregistrer</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
