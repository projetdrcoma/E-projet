import { useState } from 'react';
import { useProjects } from '../hooks/useProjects';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Plus, Edit, Trash2, TrendingUp, Calendar } from 'lucide-react';
import { Project, Evolution } from '../types/project';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';

interface EvolutionListProps {
  project: Project;
}

export function EvolutionList({ project }: EvolutionListProps) {
  const { updateProject } = useProjects();
  const { toast } = useToast();
  const [isEvolutionDialogOpen, setIsEvolutionDialogOpen] = useState(false);
  const [editingEvolution, setEditingEvolution] = useState<Evolution | null>(null);
  const [evolutionForm, setEvolutionForm] = useState({
    description: '',
    impact: '',
    impactOnSchedule: 0,
  });

  const handleAddEvolution = () => {
    setEditingEvolution(null);
    setEvolutionForm({
      description: '',
      impact: '',
      impactOnSchedule: 0,
    });
    setIsEvolutionDialogOpen(true);
  };

  const handleEditEvolution = (evolution: Evolution) => {
    setEditingEvolution(evolution);
    setEvolutionForm({
      description: evolution.description,
      impact: evolution.impact,
      impactOnSchedule: evolution.impactOnSchedule,
    });
    setIsEvolutionDialogOpen(true);
  };

  const handleSaveEvolution = () => {
    if (!evolutionForm.description.trim()) {
      toast({
        title: "Erreur",
        description: "La description de l'évolution est obligatoire",
        variant: "destructive",
      });
      return;
    }

    const newEvolution: Evolution = {
      id: editingEvolution?.id || crypto.randomUUID(),
      description: evolutionForm.description,
      impact: evolutionForm.impact,
      impactOnSchedule: evolutionForm.impactOnSchedule,
      dateAdded: editingEvolution?.dateAdded || new Date().toISOString(),
    };

    const updatedEvolutions = editingEvolution
      ? project.evolutions.map(evolution => evolution.id === editingEvolution.id ? newEvolution : evolution)
      : [...project.evolutions, newEvolution];

    // Si l'évolution impacte le planning, mettre à jour les dates prévisionnelles
    if (evolutionForm.impactOnSchedule !== 0 && !editingEvolution) {
      const currentEndDate = new Date(project.plannedEndDate);
      const newEndDate = new Date(currentEndDate);
      newEndDate.setDate(currentEndDate.getDate() + evolutionForm.impactOnSchedule);
      
      updateProject(project.id, { 
        evolutions: updatedEvolutions,
        plannedEndDate: newEndDate.toISOString()
      });

      toast({
        title: "Évolution ajoutée",
        description: `L'évolution a été ajoutée. ${evolutionForm.impactOnSchedule > 0 ? 
          `La date de fin a été reportée de ${evolutionForm.impactOnSchedule} jour(s).` :
          `La date de fin a été avancée de ${Math.abs(evolutionForm.impactOnSchedule)} jour(s).`}`,
      });
    } else {
      updateProject(project.id, { evolutions: updatedEvolutions });
      
      toast({
        title: "Succès",
        description: editingEvolution ? "Évolution modifiée avec succès" : "Évolution ajoutée avec succès",
      });
    }

    setIsEvolutionDialogOpen(false);
  };

  const handleDeleteEvolution = (evolutionId: string) => {
    const updatedEvolutions = project.evolutions.filter(evolution => evolution.id !== evolutionId);
    updateProject(project.id, { evolutions: updatedEvolutions });
    
    toast({
      title: "Succès",
      description: "Évolution supprimée avec succès",
    });
  };

  const getImpactColor = (impact: number) => {
    if (impact > 0) {
      return 'bg-red-500/10 text-red-600 border-red-500/20';
    } else if (impact < 0) {
      return 'bg-green-500/10 text-green-600 border-green-500/20';
    }
    return 'bg-gray-500/10 text-gray-600 border-gray-500/20';
  };

  const totalImpact = project.evolutions.reduce((sum, evolution) => sum + evolution.impactOnSchedule, 0);

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-3">
          <h3 className="text-lg font-semibold">Évolutions du Projet</h3>
          {totalImpact !== 0 && (
            <Badge className={getImpactColor(totalImpact)}>
              <Calendar className="h-3 w-3 mr-1" />
              {totalImpact > 0 ? '+' : ''}{totalImpact} jour(s)
            </Badge>
          )}
        </div>
        
        <Dialog open={isEvolutionDialogOpen} onOpenChange={setIsEvolutionDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={handleAddEvolution}>
              <Plus className="h-4 w-4 mr-2" />
              Ajouter une Évolution
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {editingEvolution ? 'Modifier l\'Évolution' : 'Nouvelle Évolution'}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="evolutionDescription">Description de l'Évolution *</Label>
                <Textarea
                  id="evolutionDescription"
                  value={evolutionForm.description}
                  onChange={(e) => setEvolutionForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Description de l'évolution"
                  rows={3}
                />
              </div>

              <div>
                <Label htmlFor="evolutionImpact">Impact sur le Projet</Label>
                <Textarea
                  id="evolutionImpact"
                  value={evolutionForm.impact}
                  onChange={(e) => setEvolutionForm(prev => ({ ...prev, impact: e.target.value }))}
                  placeholder="Impact de l'évolution sur le projet"
                  rows={3}
                />
              </div>

              <div>
                <Label htmlFor="scheduleImpact">Impact sur le Planning (en jours)</Label>
                <Input
                  id="scheduleImpact"
                  type="number"
                  value={evolutionForm.impactOnSchedule}
                  onChange={(e) => setEvolutionForm(prev => ({ ...prev, impactOnSchedule: parseInt(e.target.value) || 0 }))}
                  placeholder="0"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Nombre positif = retard, nombre négatif = avance
                </p>
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setIsEvolutionDialogOpen(false)}>
                  Annuler
                </Button>
                <Button onClick={handleSaveEvolution}>
                  {editingEvolution ? 'Modifier' : 'Ajouter'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {project.evolutions.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <TrendingUp className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground mb-4">Aucune évolution enregistrée</p>
            <Button onClick={handleAddEvolution}>
              <Plus className="h-4 w-4 mr-2" />
              Ajouter la première évolution
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {project.evolutions
            .sort((a, b) => new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime())
            .map((evolution) => (
            <Card key={evolution.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <TrendingUp className="h-5 w-5 text-blue-600" />
                    <CardTitle className="text-lg">Évolution</CardTitle>
                    {evolution.impactOnSchedule !== 0 && (
                      <Badge className={getImpactColor(evolution.impactOnSchedule)}>
                        <Calendar className="h-3 w-3 mr-1" />
                        {evolution.impactOnSchedule > 0 ? '+' : ''}{evolution.impactOnSchedule} jour(s)
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => handleEditEvolution(evolution)}>
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={() => handleDeleteEvolution(evolution.id)}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              
              <CardContent className="space-y-4">
                <div>
                  <h4 className="text-sm font-medium mb-2">Description:</h4>
                  <p className="text-sm">{evolution.description}</p>
                </div>
                
                {evolution.impact && (
                  <div>
                    <h4 className="text-sm font-medium mb-2">Impact:</h4>
                    <p className="text-sm text-muted-foreground">{evolution.impact}</p>
                  </div>
                )}
                
                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    <span>Ajoutée le {new Date(evolution.dateAdded).toLocaleDateString('fr-FR')}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}