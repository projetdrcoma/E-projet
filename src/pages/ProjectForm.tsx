import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useApiProjects } from '../hooks/useApiProjects';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Save } from 'lucide-react';
import { Project, Department, ProjectManager, ProjectType, Milestone, ProjectStatus } from '../types/project';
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
const projectTypes: ProjectType[] = ['Agile', 'TTM', 'Mixte'];
const milestones: Milestone[] = [
  'PLANIFICATION DU PROJET (T-1/T0)',
  'MISE EN ŒUVRE (T1/T2)',
  'DEPLOIEMENT/MEP (T3)',
  'ÉVALUATION (T4)',
  'CLOTURE'
];
const statuses: ProjectStatus[] = ['Non commencé', 'En cours', 'En attente', 'Annulé', 'Terminé'];

export default function ProjectForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addProject, updateProject, fetchProjects } = useApiProjects();
  const { toast } = useToast();
  const isEditing = Boolean(id);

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
  });

  // Pré-remplir le formulaire en mode édition
  useEffect(() => {
    if (isEditing && id) {
      fetch(`http://localhost:3001/projects`)
        .then(res => res.json())
        .then(projects => {
          const project = projects.find(p => String(p.id) === String(id));
          if (project) {
            setFormData({
              name: project.name || '',
              description: project.description || '',
              department: project.department || '',
              projectManager: project.projectManager || '',
              type: project.type || '',
              milestone: project.milestone || '',
              status: project.status || 'Non commencé',
              plannedStartDate: project.plannedStartDate ? new Date(project.plannedStartDate).toISOString().slice(0,10) : '',
              plannedEndDate: project.plannedEndDate ? new Date(project.plannedEndDate).toISOString().slice(0,10) : '',
              actualStartDate: project.actualStartDate ? new Date(project.actualStartDate).toISOString().slice(0,10) : '',
              actualEndDate: project.actualEndDate ? new Date(project.actualEndDate).toISOString().slice(0,10) : '',
            });
          }
        });
    }
  }, [id, isEditing]);

  const handleInputChange = (field: string, value: string) => {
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
    try {
      if (isEditing && id) {
        await updateProject(Number(id), {
          name: formData.name,
          description: formData.description,
          department: formData.department,
          projectManager: formData.projectManager,
          type: formData.type,
          milestone: formData.milestone,
          status: formData.status,
          plannedStartDate: new Date(formData.plannedStartDate).toISOString(),
          plannedEndDate: new Date(formData.plannedEndDate).toISOString(),
          actualStartDate: formData.actualStartDate ? new Date(formData.actualStartDate).toISOString() : undefined,
          actualEndDate: formData.actualEndDate ? new Date(formData.actualEndDate).toISOString() : undefined,
        });
        toast({ title: 'Projet modifié avec succès' });
      } else {
        await addProject({
          name: formData.name,
          description: formData.description,
          department: formData.department,
          projectManager: formData.projectManager,
          type: formData.type,
          milestone: formData.milestone,
          status: formData.status,
          plannedStartDate: new Date(formData.plannedStartDate).toISOString(),
          plannedEndDate: new Date(formData.plannedEndDate).toISOString(),
          actualStartDate: formData.actualStartDate ? new Date(formData.actualStartDate).toISOString() : undefined,
          actualEndDate: formData.actualEndDate ? new Date(formData.actualEndDate).toISOString() : undefined,
        });
        toast({ title: 'Projet enregistré avec succès' });
      }
      fetchProjects();
      navigate(-1);
    } catch (err) {
      toast({ title: 'Erreur lors de l’enregistrement', description: String(err), variant: 'destructive' });
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-4 mb-6">
        <Button variant="ghost" onClick={() => navigate('/')}> 
          <ArrowLeft className="h-4 w-4 mr-2" />
          Retour
        </Button>
        <h1 className="text-3xl font-bold">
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
              <Select value={formData.milestone} onValueChange={(value) => handleInputChange('milestone', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner un jalon" />
                </SelectTrigger>
                <SelectContent>
                  {milestones.map((milestone) => (
                    <SelectItem key={milestone} value={milestone}>{milestone}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
                <Label htmlFor="actualEndDate">Date de Fin Réelle</Label>
                <Input
                  id="actualEndDate"
                  type="date"
                  value={formData.actualEndDate}
                  onChange={(e) => handleInputChange('actualEndDate', e.target.value)}
                />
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