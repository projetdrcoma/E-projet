import { useState, useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApiProjects } from '../hooks/useApiProjects';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Save } from 'lucide-react';
import { Project, Department, ProjectManager, ProjectType, Milestone, ProjectStatus, Program } from '../types/project';
import { camelizeKeys } from '../lib/utils';
import { useToast } from '@/hooks/use-toast';

const departments: Department[] = [
  'SERVICE CLIENTS',
  'RECOUVREMENT', 
  'BACK OFFICE',
  'CLIENTS À VALEUR',
  'INTERVENTION',
  'TRANSVERSES/OMG'
];
const projectManagers: ProjectManager[] = ['Mamy Hery', 'Sarobidy', 'Zara'];
const projectTypes: ProjectType[] = ['Agile', 'Waterfall', 'Hybride'];
const milestones: Milestone[] = [
  'PLANIFICATION DU PROJET (T-1/T0)',
  'MISE EN ŒUVRE (T1/T2)',
  'DEPLOIEMENT/MEP (T3)',
  'ÉVALUATION (T4)',
  'CLOTURE'
];
const statuses: ProjectStatus[] = ['Non commencé', 'En cours', 'Suspendu', 'Annulé', 'Terminé'];

export default function ProjectForm() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const { addProject, updateProject, fetchProjects } = useApiProjects();
  const { toast } = useToast();
  const isEditing = Boolean(id);
  const [programs, setPrograms] = useState<Program[]>([]);

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    department: '' as Department,
    projectManager: '' as ProjectManager,
    type: '' as ProjectType,
    milestone: '' as Milestone,
    status: 'Non commencé' as ProjectStatus,
    plannedStartDate: '',
    plannedEndDate: '',
    actualStartDate: '',
    actualEndDate: '',
    ebReference: '',
    programId: null as number | string | null,
  });

  // Pré-remplir le formulaire en mode édition
  useEffect(() => {
    if (isEditing && id) {
      (async () => {
        try {
          const supabase = (await import('../lib/supabase')).default;
          const { data: project, error } = await supabase.from('projects').select('*').eq('id', id).maybeSingle();
          if (error) throw error;
          if (project) {
            // Normalize keys so we support both snake_case and camelCase responses
            const proj = camelizeKeys(project) as Record<string, unknown>;
            const fmt = (d: unknown) => d ? new Date(String(d)).toISOString().slice(0,10) : '';
            setFormData({
              name: String(proj['name'] ?? proj['nom'] ?? ''),
              description: String(proj['description'] ?? ''),
              department: String(proj['department'] ?? ''),
              projectManager: String(proj['projectManager'] ?? proj['project_manager'] ?? ''),
              type: String(proj['type'] ?? ''),
              milestone: String(proj['milestone'] ?? ''),
              status: String(proj['status'] ?? 'Non commencé') as ProjectStatus,
              plannedStartDate: fmt(proj['plannedStartDate'] ?? proj['planned_start_date']),
              plannedEndDate: fmt(proj['plannedEndDate'] ?? proj['planned_end_date']),
              actualStartDate: fmt(proj['actualStartDate'] ?? proj['actual_start_date']),
              actualEndDate: fmt(proj['actualEndDate'] ?? proj['actual_end_date']),
              ebReference: String(proj['ebReference'] ?? proj['eb_reference'] ?? ''),
              programId: proj['programId'] ?? proj['program_id'] ?? null,
            });
          }
        } catch (e) {
          console.warn('Could not load project for edit:', e);
        }
      })();
    }
  }, [id, isEditing]);

  // Charger la liste des Programmes pour le select
  useEffect(() => {
    (async () => {
      try {
        const supabase = (await import('../lib/supabase')).default;
        // Tenter la vue d'agrégat si elle existe, sinon fallback sur la table programmes
        const res = await supabase.from('view_program_progress').select('*');
        const data = res.data as Array<Record<string, unknown>> | null;
        if (Array.isArray(data)) {
          setPrograms(data.map((r) => ({
            id: r['programme_id'] as number,
            name: String(r['programme_name'] ?? ''),
            projectsCount: Number(r['projects_count'] ?? 0),
            totalTasks: Number(r['total_tasks'] ?? 0),
            programmeProgress: Number(r['programme_progress'] ?? 0),
          })));
          return;
        }
      } catch (e) { console.warn('view_program_progress not available', e); }
      try {
        const supabase = (await import('../lib/supabase')).default;
        const res = await supabase.from('programmes').select('*');
        const data = res.data as Array<Record<string, unknown>> | null;
        setPrograms((data || []).map((r) => ({ id: Number(r['id']), name: String(r['name'] ?? '') })));
      } catch (e) { console.warn('Could not load programmes', e); }
    })();
  }, []);

  // Pré-remplir depuis un EB si fromEb est présent
  useEffect(() => {
    const fromEb = search.get('fromEb');
    const programId = search.get('programId');
    if (programId) {
      setFormData(prev => ({ ...prev, programId }));
    }
    if (!fromEb) return;
    (async () => {
      try {
        const supabase = (await import('../lib/supabase')).default;
        const { data: eb, error } = await supabase
          .from('ebs')
          .select('*')
          .eq('id', fromEb)
          .maybeSingle();
        if (error || !eb) return;
        const utils = await import('../lib/utils');
        const c = utils.camelizeKeys(eb) as Record<string, unknown>;
        setFormData(prev => ({
          ...prev,
          name: '', // Ne plus pré-remplir le nom avec la référence EB
          description: [String(c['description'] ?? ''), String(c['objective'] ?? '')].filter(Boolean).join('\n\n') || prev.description,
          department: String(c['department'] ?? prev.department),
          ebReference: String(c['reference'] ?? ''), // Stocker la référence EB dans le champ dédié
        }));
      } catch (e) { console.warn('Could not prefill from EB', e); }
    })();
  }, [search]);

  const handleInputChange = (field: string, value: string) => {
    // When status becomes 'Terminé', ensure milestone is set to CLOTURE
    if (field === 'status' && value === 'Terminé') {
      setFormData(prev => ({ ...prev, status: value as ProjectStatus, milestone: 'CLOTURE' as Milestone }));
      return;
    }
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.department || !formData.projectManager || 
        !formData.type || !formData.milestone || !formData.plannedStartDate || 
        !formData.plannedEndDate) {
      toast({
        title: "Erreur",
        description: "Veuillez remplir tous les champs obligatoires",
        variant: "destructive",
      });
      return;
    }
      // If project is marked as Terminé, actualEndDate must be provided
      if (formData.status === 'Terminé' && !formData.actualEndDate) {
        toast({ title: 'Erreur', description: 'Pour un projet Terminé, la date de fin réelle est obligatoire.', variant: 'destructive' });
        return;
      }
    try {
      if (isEditing && id) {
        const updated = await updateProject(Number(id), {
          name: formData.name,
          description: formData.description,
          department: formData.department,
          projectManager: formData.projectManager,
          type: formData.type,
            milestone: formData.status === 'Terminé' ? 'CLOTURE' : formData.milestone,
          status: formData.status,
          plannedStartDate: new Date(formData.plannedStartDate).toISOString(),
          plannedEndDate: new Date(formData.plannedEndDate).toISOString(),
          actualStartDate: formData.actualStartDate ? new Date(formData.actualStartDate).toISOString() : undefined,
          actualEndDate: formData.actualEndDate ? new Date(formData.actualEndDate).toISOString() : undefined,
          ebReference: formData.ebReference || undefined,
          programId: formData.programId ?? null,
        });
        if (!updated) {
          console.error('Project update failed', fetchProjects);
          toast({ title: 'Erreur', description: 'La modification du projet a échoué.', variant: 'destructive' });
          return;
        }
        // If project is marked as Terminé, set linked EBs to Implémentée
        try {
          if (formData.status === 'Terminé') {
            const supabase = (await import('../lib/supabase')).default;
            await supabase.from('ebs').update({ status: 'Implémentée' }).eq('project_id', id);
          }
        } catch (e) { console.warn('Could not update linked EB statuses:', e); }
        toast({ title: 'Projet modifié avec succès' });
      } else {
        const created = await addProject({
          name: formData.name,
          description: formData.description,
          department: formData.department,
          projectManager: formData.projectManager,
          type: formData.type,
          milestone: formData.status === 'Terminé' ? 'CLOTURE' : formData.milestone,
          status: formData.status,
          plannedStartDate: new Date(formData.plannedStartDate).toISOString(),
          plannedEndDate: new Date(formData.plannedEndDate).toISOString(),
          actualStartDate: formData.actualStartDate ? new Date(formData.actualStartDate).toISOString() : undefined,
          actualEndDate: formData.actualEndDate ? new Date(formData.actualEndDate).toISOString() : undefined,
          ebReference: formData.ebReference || undefined,
          programId: formData.programId ?? null,
        });
        if (!created) {
          console.error('Project create failed');
          toast({ title: 'Erreur', description: 'Impossible de créer le projet. Vérifiez les logs.', variant: 'destructive' });
          return;
        }
        // Si on vient d'un EB, lier le projet créé
        const fromEb = search.get('fromEb');
        if (fromEb) {
          try {
            const supabase = (await import('../lib/supabase')).default;
            await supabase.from('ebs').update({ project_id: created.id }).eq('id', fromEb);
          } catch (e) {
            console.warn('Lien EB -> Projet échoué', e);
          }
        }
        toast({ title: 'Projet enregistré avec succès' });
      }
      await fetchProjects();
      navigate(-1);
    } catch (err) {
      toast({ title: 'Erreur lors de l’enregistrement', description: String(err), variant: 'destructive' });
    }
  };

  return (
    <div className="p-4 md:p-6 w-full max-w-4xl mx-auto">
      <div className="flex items-center gap-4 mb-4 md:mb-6">
        <Button variant="ghost" onClick={() => navigate('/')} size="sm"> 
          <ArrowLeft className="h-4 w-4 mr-2" />
          Retour
        </Button>
        <h1 className="text-2xl md:text-3xl font-bold">
          {isEditing ? 'Modifier le Projet' : 'Nouveau Projet'}
        </h1>
      </div>
      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Informations Générales</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Nom du Projet *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => handleInputChange('name', e.target.value)}
                  placeholder="Nom du projet"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="department">Département *</Label>
                <Select value={formData.department} onValueChange={(value) => handleInputChange('department', value)}>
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
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => handleInputChange('description', e.target.value)}
                placeholder="Description du projet"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ebReference">Référence EB</Label>
              <Input
                id="ebReference"
                value={formData.ebReference}
                onChange={(e) => handleInputChange('ebReference', e.target.value)}
                placeholder="Référence de l'Expression de Besoin (ex: EB-IT-2024-001)"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="program">Programme</Label>
              <Select value={formData.programId == null ? '__none__' : String(formData.programId)} onValueChange={(value) => handleInputChange('programId', value === '__none__' ? null : (isNaN(Number(value)) ? value : Number(value)) as any)}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner un programme (optionnel)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Aucun</SelectItem>
                  {programs.map((p)=> (
                    <SelectItem key={String(p.id)} value={String(p.id)}>
                      {p.name}{typeof p.programmeProgress === 'number' ? ` — ${p.programmeProgress}%` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="projectManager">Chef de projet *</Label>
              <Select value={formData.projectManager} onValueChange={(value) => handleInputChange('projectManager', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner un chef de projet" />
                </SelectTrigger>
                <SelectContent>
                  {projectManagers.map((manager) => (
                    <SelectItem key={manager} value={manager}>{manager}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="type">Type *</Label>
              <Select value={formData.type} onValueChange={(value) => handleInputChange('type', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner un type" />
                </SelectTrigger>
                <SelectContent>
                  {projectTypes.map((type) => (
                    <SelectItem key={type} value={type}>{type}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="milestone">Jalon *</Label>
              <Select value={formData.milestone} onValueChange={(value) => handleInputChange('milestone', value)} disabled={formData.status === 'Terminé'}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner un jalon" />
                </SelectTrigger>
                <SelectContent>
                  {milestones.map((milestone) => (
                    <SelectItem key={milestone} value={milestone}>{milestone}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {formData.status === 'Terminé' && (
                <div className="text-xs text-muted-foreground mt-1">Le jalon est automatiquement défini sur "CLOTURE" pour les projets terminés.</div>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="status">Statut</Label>
              <Select value={formData.status} onValueChange={(value) => handleInputChange('status', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner un statut" />
                </SelectTrigger>
                <SelectContent>
                  {statuses.map((status) => (
                    <SelectItem key={status} value={status}>{status}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="plannedStartDate">Date de Début Prévisionnelle *</Label>
                <Input
                  id="plannedStartDate"
                  type="date"
                  value={formData.plannedStartDate}
                  onChange={(e) => handleInputChange('plannedStartDate', e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="plannedEndDate">Date de Fin Prévisionnelle *</Label>
                <Input
                  id="plannedEndDate"
                  type="date"
                  value={formData.plannedEndDate}
                  onChange={(e) => handleInputChange('plannedEndDate', e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="actualStartDate">Date de Début Réelle</Label>
                <Input
                  id="actualStartDate"
                  type="date"
                  value={formData.actualStartDate}
                  onChange={(e) => handleInputChange('actualStartDate', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="actualEndDate">Date de Fin Réelle{formData.status === 'Terminé' ? ' *' : ''}</Label>
                <Input
                  id="actualEndDate"
                  type="date"
                  value={formData.actualEndDate}
                  onChange={(e) => handleInputChange('actualEndDate', e.target.value)}
                  required={formData.status === 'Terminé'}
                />
                {formData.status === 'Terminé' && !formData.actualEndDate && (
                  <div className="text-xs text-destructive mt-1">La date de fin réelle est obligatoire pour un projet terminé.</div>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-4">
              <Button type="button" variant="outline" onClick={() => navigate('/')}> 
                Annuler
              </Button>
              <Button type="submit">
                <Save className="h-4 w-4 mr-2" />
                {isEditing ? 'Modifier' : 'Créer'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}