import { useState } from 'react';
import supabase from '../lib/supabase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Plus, Edit, Trash2, AlertTriangle } from 'lucide-react';
import { Project, Risk, RiskLevel3, RiskStatus, RiskCriticality } from '../types/project';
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
  const { toast } = useToast();
  const [isRiskDialogOpen, setIsRiskDialogOpen] = useState(false);
  const [editingRisk, setEditingRisk] = useState<Risk | null>(null);
  const [riskForm, setRiskForm] = useState<{
    title: string;
    description: string;
    status: RiskStatus;
    impactClient: RiskLevel3;
    impactEntreprise: RiskLevel3;
    impactOperations: RiskLevel3;
    probability: RiskLevel3;
    mitigation?: string;
    dateIdentified?: string;
    dateClosed?: string;
  }>({
    title: '',
    description: '',
    status: 'Ouvert',
    impactClient: 'modéré',
    impactEntreprise: 'modéré',
    impactOperations: 'modéré',
    probability: 'modéré',
    mitigation: '',
    dateIdentified: '',
    dateClosed: '',
  });
  const levels3: RiskLevel3[] = ['mineur','modéré','majeur'];
  const statusOptions: RiskStatus[] = ['Ouvert','Clôturé'];

  const handleAddRisk = () => {
    setEditingRisk(null);
    setRiskForm({
      title: '',
      description: '',
      status: 'Ouvert',
      impactClient: 'modéré',
      impactEntreprise: 'modéré',
      impactOperations: 'modéré',
      probability: 'modéré',
      mitigation: '',
      dateIdentified: new Date().toISOString().split('T')[0],
      dateClosed: '',
    });
    setIsRiskDialogOpen(true);
  };

  const handleEditRisk = (risk: Risk) => {
    setEditingRisk(risk);
    setRiskForm({
      title: risk.title,
      description: risk.description,
      status: risk.status,
      impactClient: risk.impactClient,
      impactEntreprise: risk.impactEntreprise,
      impactOperations: risk.impactOperations,
      probability: risk.probability,
      mitigation: risk.mitigation,
      dateIdentified: risk.dateIdentified ? risk.dateIdentified.split('T')[0] : '',
      dateClosed: risk.dateClosed ? risk.dateClosed.split('T')[0] : '',
    });
    setIsRiskDialogOpen(true);
  };

  // compute criticality based on impacts and probability
  const computeCriticality = (impactClient: RiskLevel3, impactEntreprise: RiskLevel3, impactOperations: RiskLevel3, probability: RiskLevel3): RiskCriticality => {
    const score = (v: RiskLevel3) => v === 'mineur' ? 1 : v === 'modéré' ? 2 : 3;
    // Simple heuristic: average of top two impacts and probability
    const impacts = [score(impactClient), score(impactEntreprise), score(impactOperations)].sort((a,b)=>b-a);
    const avgImpact = Math.round((impacts[0] + impacts[1]) / 2);
    const p = score(probability);
    const total = avgImpact + p; // range 2..6
    if (total >= 6) return 'Critique';
    if (total === 5) return 'Élevé';
    if (total === 4) return 'Modéré';
    return 'Non significatif';
  };

  // Live computed criticality for the form (read-only display)
  const liveCrit = computeCriticality(
    riskForm.impactClient,
    riskForm.impactEntreprise,
    riskForm.impactOperations,
    riskForm.probability
  );

  const handleSaveRisk = async () => {
    if (!riskForm.title.trim()) {
      toast({
        title: "Erreur",
        description: "Le titre du risque est obligatoire",
        variant: "destructive",
      });
      return;
    }
    const criticality = computeCriticality(
      riskForm.impactClient,
      riskForm.impactEntreprise,
      riskForm.impactOperations,
      riskForm.probability
    );
    const payload = {
      project_id: project.id,
      title: riskForm.title,
      description: riskForm.description,
      status: riskForm.status,
      impact_client: riskForm.impactClient,
      impact_entreprise: riskForm.impactEntreprise,
      impact_operations: riskForm.impactOperations,
      probability: riskForm.probability,
      criticality,
      mitigation: riskForm.mitigation || null,
      date_identified: riskForm.dateIdentified ? new Date(riskForm.dateIdentified).toISOString() : null,
      date_closed: riskForm.status === 'Clôturé' ? (riskForm.dateClosed ? new Date(riskForm.dateClosed).toISOString() : new Date().toISOString()) : null,
    } as any;

    try {
      if (editingRisk) {
        const { error } = await supabase.from('risks').update(payload).eq('id', editingRisk.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('risks').insert([payload]);
        if (error) throw error;
      }
      setIsRiskDialogOpen(false);
      toast({ title: 'Succès', description: editingRisk ? 'Risque modifié avec succès' : 'Risque ajouté avec succès' });
      // refresh project details
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: { projectId: project.id } }));
    } catch (e:any) {
      toast({ title: 'Erreur', description: String(e?.message || e), variant: 'destructive' });
    }
  };

  const handleDeleteRisk = async (riskId: string) => {
    try {
      const { error } = await supabase.from('risks').delete().eq('id', riskId);
      if (error) throw error;
      toast({ title: 'Succès', description: 'Risque supprimé avec succès' });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: { projectId: project.id } }));
    } catch (e:any) {
      toast({ title: 'Erreur', description: String(e?.message || e), variant: 'destructive' });
    }
  };

  const badgeColor = (lvl: RiskLevel3 | RiskCriticality) => {
    const value = String(lvl).toLowerCase();
    if (['majeur','élevé','eleve','critique'].some(k => value.includes(k))) return 'bg-red-500/10 text-red-600 border-red-500/20';
    if (['modéré','modere'].some(k => value.includes(k))) return 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20';
    if (['mineur','non significatif'].some(k => value.includes(k))) return 'bg-green-500/10 text-green-600 border-green-500/20';
    return 'bg-gray-500/10 text-gray-600 border-gray-500/20';
  };

  const getStatusColor = (status: RiskStatus) => status === 'Ouvert'
    ? 'bg-red-500/10 text-red-600 border-red-500/20'
    : 'bg-green-500/10 text-green-600 border-green-500/20';

  const openRisks = (project.risks || []).filter(risk => risk.status === 'Ouvert');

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
                <Label htmlFor="riskTitle">Titre *</Label>
                <Input
                  id="riskTitle"
                  value={riskForm.title}
                  onChange={(e) => setRiskForm(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="Titre du risque"
                />
              </div>
              <div>
                <Label htmlFor="riskDescription">Description du Risque *</Label>
                <Textarea
                  id="riskDescription"
                  value={riskForm.description ?? ''}
                  onChange={(e) => setRiskForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Description du risque"
                  rows={3}
                />
              </div>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                  <Label>Impact Client</Label>
                  <Select value={riskForm.impactClient} onValueChange={(value) => setRiskForm(prev => ({ ...prev, impactClient: value as RiskLevel3 }))}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {levels3.map(level => (<SelectItem key={level} value={level}>{level}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Impact Entreprise</Label>
                  <Select value={riskForm.impactEntreprise} onValueChange={(value) => setRiskForm(prev => ({ ...prev, impactEntreprise: value as RiskLevel3 }))}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {levels3.map(level => (<SelectItem key={level} value={level}>{level}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Impact Métiers Opérationnels</Label>
                  <Select value={riskForm.impactOperations} onValueChange={(value) => setRiskForm(prev => ({ ...prev, impactOperations: value as RiskLevel3 }))}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {levels3.map(level => (<SelectItem key={level} value={level}>{level}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Probabilité</Label>
                  <Select value={riskForm.probability} onValueChange={(value) => setRiskForm(prev => ({ ...prev, probability: value as RiskLevel3 }))}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {levels3.map(level => (<SelectItem key={level} value={level}>{level}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Statut</Label>
                  <Select value={riskForm.status} onValueChange={(value) => setRiskForm(prev => ({ ...prev, status: value as RiskStatus }))}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {statusOptions.map(status => (<SelectItem key={status} value={status}>{status}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Criticité calculée (lecture seule) */}
              <div>
                <Label>Criticité (calculée)</Label>
                <div className="mt-1">
                  <Badge className={badgeColor(liveCrit)}>{liveCrit}</Badge>
                </div>
              </div>

              <div>
                <Label htmlFor="riskMitigation">Plan d'Atténuation</Label>
                <Textarea
                  id="riskMitigation"
                  value={riskForm.mitigation ?? ''}
                  onChange={(e) => setRiskForm(prev => ({ ...prev, mitigation: e.target.value }))}
                  placeholder="Plan d'atténuation du risque"
                  rows={3}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label>Date d'identification</Label>
                  <Input
                    type="date"
                    value={riskForm.dateIdentified || ''}
                    onChange={(e) => setRiskForm(prev => ({ ...prev, dateIdentified: e.target.value }))}
                  />
                </div>
                {riskForm.status === 'Clôturé' && (
                  <div>
                    <Label>Date de clôture</Label>
                    <Input
                      type="date"
                      value={riskForm.dateClosed || ''}
                      onChange={(e) => setRiskForm(prev => ({ ...prev, dateClosed: e.target.value }))}
                    />
                  </div>
                )}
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

      {(project.risks || []).length === 0 ? (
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
          {(project.risks || []).map((risk) => (
            <Card key={risk.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="h-5 w-5 text-yellow-600" />
                    <CardTitle className="text-lg">{risk.title}</CardTitle>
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

                {/* Affichage compact: uniquement la criticité + date */}
                <div className="flex items-center gap-6">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">Criticité:</span>
                    <Badge className={badgeColor(risk.criticality)}>
                      {risk.criticality}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">Identifié le:</span>
                    <span className="text-sm">{new Date(risk.dateIdentified).toLocaleDateString('fr-FR')}</span>
                  </div>
                  {risk.status === 'Clôturé' && risk.dateClosed && (
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground">Clôturé le:</span>
                      <span className="text-sm">{new Date(risk.dateClosed).toLocaleDateString('fr-FR')}</span>
                    </div>
                  )}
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