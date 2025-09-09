import { useState } from 'react';
import { useProjects } from '../hooks/useProjects';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Plus, Edit, Trash2, AlertTriangle } from 'lucide-react';
import { Project, Risk } from '../types/project';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';

interface RiskListProps {
  project: Project;
}

export function RiskList({ project }: RiskListProps) {
  const { updateProject } = useProjects();
  const { toast } = useToast();
  const [isRiskDialogOpen, setIsRiskDialogOpen] = useState(false);
  const [editingRisk, setEditingRisk] = useState<Risk | null>(null);
  const [riskForm, setRiskForm] = useState<{
    description: string;
    severity: 'Low' | 'Medium' | 'High';
    probability: 'Low' | 'Medium' | 'High';
    mitigation: string;
    status: 'Open' | 'Closed';
  }>({
    description: '',
    severity: 'Medium',
    probability: 'Medium',
    mitigation: '',
    status: 'Open',
  });

  const severityLevels = ['Low', 'Medium', 'High'];
  const probabilityLevels = ['Low', 'Medium', 'High'];
  const statusOptions = ['Open', 'Closed'];

  const handleAddRisk = () => {
    setEditingRisk(null);
    setRiskForm({
      description: '',
      severity: 'Medium',
      probability: 'Medium',
      mitigation: '',
      status: 'Open',
    });
    setIsRiskDialogOpen(true);
  };

  const handleEditRisk = (risk: Risk) => {
    setEditingRisk(risk);
    setRiskForm({
      description: risk.description,
      severity: risk.severity,
      probability: risk.probability,
      mitigation: risk.mitigation,
      status: risk.status,
    });
    setIsRiskDialogOpen(true);
  };

  const handleSaveRisk = () => {
    if (!riskForm.description.trim()) {
      toast({
        title: "Erreur",
        description: "La description du risque est obligatoire",
        variant: "destructive",
      });
      return;
    }

    const newRisk: Risk = {
      id: editingRisk?.id || crypto.randomUUID(),
      description: riskForm.description,
      severity: riskForm.severity,
      probability: riskForm.probability,
      mitigation: riskForm.mitigation,
      status: riskForm.status,
      dateIdentified: editingRisk?.dateIdentified || new Date().toISOString(),
    };

    const updatedRisks = editingRisk
      ? project.risks.map(risk => risk.id === editingRisk.id ? newRisk : risk)
      : [...project.risks, newRisk];

    updateProject(project.id, { risks: updatedRisks });
    setIsRiskDialogOpen(false);
    
    toast({
      title: "Succès",
      description: editingRisk ? "Risque modifié avec succès" : "Risque ajouté avec succès",
    });
  };

  const handleDeleteRisk = (riskId: string) => {
    const updatedRisks = project.risks.filter(risk => risk.id !== riskId);
    updateProject(project.id, { risks: updatedRisks });
    
    toast({
      title: "Succès",
      description: "Risque supprimé avec succès",
    });
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'High':
        return 'bg-red-500/10 text-red-600 border-red-500/20';
      case 'Medium':
        return 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20';
      case 'Low':
        return 'bg-green-500/10 text-green-600 border-green-500/20';
      default:
        return 'bg-gray-500/10 text-gray-600 border-gray-500/20';
    }
  };

  const getStatusColor = (status: string) => {
    return status === 'Open' 
      ? 'bg-red-500/10 text-red-600 border-red-500/20'
      : 'bg-green-500/10 text-green-600 border-green-500/20';
  };

  const openRisks = project.risks.filter(risk => risk.status === 'Open');

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-3">
          <h3 className="text-lg font-semibold">Risques du Projet</h3>
          {openRisks.length > 0 && (
            <Badge variant="destructive" className="flex items-center gap-1">
              <AlertTriangle className="h-3 w-3" />
              {openRisks.length} risque(s) ouvert(s)
            </Badge>
          )}
        </div>
        
        <Dialog open={isRiskDialogOpen} onOpenChange={setIsRiskDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={handleAddRisk}>
              <Plus className="h-4 w-4 mr-2" />
              Ajouter un Risque
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {editingRisk ? 'Modifier le Risque' : 'Nouveau Risque'}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="riskDescription">Description du Risque *</Label>
                <Textarea
                  id="riskDescription"
                  value={riskForm.description}
                  onChange={(e) => setRiskForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Description du risque"
                  rows={3}
                />
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="riskSeverity">Gravité</Label>
                  <Select 
                    value={riskForm.severity} 
                    onValueChange={(value) => setRiskForm(prev => ({ ...prev, severity: value as any }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {severityLevels.map(level => (
                        <SelectItem key={level} value={level}>{level}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="riskProbability">Probabilité</Label>
                  <Select 
                    value={riskForm.probability} 
                    onValueChange={(value) => setRiskForm(prev => ({ ...prev, probability: value as any }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {probabilityLevels.map(level => (
                        <SelectItem key={level} value={level}>{level}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="riskStatus">Statut</Label>
                  <Select 
                    value={riskForm.status} 
                    onValueChange={(value) => setRiskForm(prev => ({ ...prev, status: value as any }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {statusOptions.map(status => (
                        <SelectItem key={status} value={status}>{status}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor="riskMitigation">Plan d'Atténuation</Label>
                <Textarea
                  id="riskMitigation"
                  value={riskForm.mitigation}
                  onChange={(e) => setRiskForm(prev => ({ ...prev, mitigation: e.target.value }))}
                  placeholder="Plan d'atténuation du risque"
                  rows={3}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setIsRiskDialogOpen(false)}>
                  Annuler
                </Button>
                <Button onClick={handleSaveRisk}>
                  {editingRisk ? 'Modifier' : 'Ajouter'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {project.risks.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <AlertTriangle className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground mb-4">Aucun risque identifié</p>
            <Button onClick={handleAddRisk}>
              <Plus className="h-4 w-4 mr-2" />
              Identifier le premier risque
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {project.risks.map((risk) => (
            <Card key={risk.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="h-5 w-5 text-yellow-600" />
                    <CardTitle className="text-lg">Risque</CardTitle>
                    <Badge className={getStatusColor(risk.status)}>
                      {risk.status}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => handleEditRisk(risk)}>
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={() => handleDeleteRisk(risk.id)}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              
              <CardContent className="space-y-4">
                <p className="text-sm">{risk.description}</p>
                
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">Gravité:</span>
                    <Badge className={getSeverityColor(risk.severity)}>
                      {risk.severity}
                    </Badge>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">Probabilité:</span>
                    <Badge className={getSeverityColor(risk.probability)}>
                      {risk.probability}
                    </Badge>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">Identifié le:</span>
                    <span className="text-sm">{new Date(risk.dateIdentified).toLocaleDateString('fr-FR')}</span>
                  </div>
                </div>

                {risk.mitigation && (
                  <div>
                    <h4 className="text-sm font-medium mb-2">Plan d'Atténuation:</h4>
                    <p className="text-sm text-muted-foreground">{risk.mitigation}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}