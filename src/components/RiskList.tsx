import { useState } from 'react';
import supabase from '../lib/supabase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Plus, Edit, Trash2, AlertTriangle } from 'lucide-react';
import { Project, Risk, RiskLevel3, RiskStatus, RiskCriticality, RiskEffectiveness } from '../types/project';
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
    // Nouveaux champs pour le suivi des actions
    preventiveMeasures?: string;
    responsiblePerson?: string;
    actionDeadline?: string;
    monitoringMethod?: string;
    effectivenessRating?: RiskEffectiveness;
    observations?: string;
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
    preventiveMeasures: '',
    responsiblePerson: '',
    actionDeadline: '',
    monitoringMethod: '',
    effectivenessRating: undefined,
    observations: '',
  });
  const levels3: RiskLevel3[] = ['mineur','modéré','majeur'];
  const statusOptions: RiskStatus[] = ['Ouvert','Clôturé'];
  const effectivenessOptions: RiskEffectiveness[] = ['Très faible', 'Faible', 'Modéré', 'Élevé', 'Très élevé'];

  const toDateOnly = (value?: string | null) => {
    if (!value) return null;
    // Accept either YYYY-MM-DD or ISO strings; always return YYYY-MM-DD
    const str = String(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const d = new Date(str);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString().split('T')[0];
  };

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
      preventiveMeasures: '',
      responsiblePerson: '',
      actionDeadline: '',
      monitoringMethod: '',
      effectivenessRating: undefined,
      observations: '',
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
      dateIdentified: toDateOnly(risk.dateIdentified) ?? '',
      dateClosed: toDateOnly(risk.dateClosed) ?? '',
      preventiveMeasures: risk.preventiveMeasures || '',
      responsiblePerson: risk.responsiblePerson || '',
      actionDeadline: toDateOnly(risk.actionDeadline) ?? '',
      monitoringMethod: risk.monitoringMethod || '',
      effectivenessRating: risk.effectivenessRating,
      observations: risk.observations || '',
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
    const payload: Record<string, unknown> = {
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
      // DATE columns: send YYYY-MM-DD strings
      date_identified: riskForm.dateIdentified ? riskForm.dateIdentified : null,
      date_closed: riskForm.status === 'Clôturé' ? (riskForm.dateClosed ? riskForm.dateClosed : new Date().toISOString().split('T')[0]) : null,
      preventive_measures: riskForm.preventiveMeasures || null,
      responsible_person: riskForm.responsiblePerson || null,
      action_deadline: riskForm.actionDeadline ? riskForm.actionDeadline : null,
      monitoring_method: riskForm.monitoringMethod || null,
      effectiveness_rating: riskForm.effectivenessRating || null,
      observations: riskForm.observations || null,
    };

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
    } catch (e: unknown) {
      toast({ title: 'Erreur', description: String(e), variant: 'destructive' });
    }
  };

  const handleDeleteRisk = async (riskId: string) => {
    try {
      const { error } = await supabase.from('risks').delete().eq('id', riskId);
      if (error) throw error;
      toast({ title: 'Succès', description: 'Risque supprimé avec succès' });
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: { projectId: project.id } }));
    } catch (e: unknown) {
      toast({ title: 'Erreur', description: String(e), variant: 'destructive' });
    }
  };

  const badgeColor = (lvl: RiskLevel3 | RiskCriticality | RiskEffectiveness) => {
    const value = String(lvl).toLowerCase();
    if (['majeur','élevé','eleve','critique','très élevé'].some(k => value.includes(k))) return 'bg-red-500/10 text-red-600 border-red-500/20';
    if (['modéré','modere','élevé'].some(k => value.includes(k))) return 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20';
    if (['mineur','non significatif','faible','très faible'].some(k => value.includes(k))) return 'bg-green-500/10 text-green-600 border-green-500/20';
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
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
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

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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

              {/* Section Suivi des Actions */}
              <div className="border-t pt-4 mt-4">
                <h4 className="text-sm font-medium mb-3">Suivi des Actions</h4>

                <div className="space-y-4">
                  <div>
                    <Label htmlFor="preventiveMeasures">Mesures Préventives</Label>
                    <Textarea
                      id="preventiveMeasures"
                      value={riskForm.preventiveMeasures ?? ''}
                      onChange={(e) => setRiskForm(prev => ({ ...prev, preventiveMeasures: e.target.value }))}
                      placeholder="Mesures préventives à mettre en place"
                      rows={2}
                    />
                  </div>

                  <div>
                    <Label htmlFor="riskMitigation">Plan d'Atténuation</Label>
                    <Textarea
                      id="riskMitigation"
                      value={riskForm.mitigation ?? ''}
                      onChange={(e) => setRiskForm(prev => ({ ...prev, mitigation: e.target.value }))}
                      placeholder="Plan d'atténuation du risque"
                      rows={2}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="responsiblePerson">Responsable</Label>
                      <Input
                        id="responsiblePerson"
                        value={riskForm.responsiblePerson ?? ''}
                        onChange={(e) => setRiskForm(prev => ({ ...prev, responsiblePerson: e.target.value }))}
                        placeholder="Personne responsable"
                      />
                    </div>
                    <div>
                      <Label htmlFor="actionDeadline">Échéance Actions</Label>
                      <Input
                        id="actionDeadline"
                        type="date"
                        value={riskForm.actionDeadline ?? ''}
                        onChange={(e) => setRiskForm(prev => ({ ...prev, actionDeadline: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div>
                    <Label>Méthode Surveillance</Label>
                    <Input
                      value={riskForm.monitoringMethod ?? ''}
                      onChange={(e) => setRiskForm(prev => ({ ...prev, monitoringMethod: e.target.value }))}
                      placeholder="Méthode de surveillance"
                    />
                  </div>

                  <div>
                    <Label>Évaluation Efficacité</Label>
                    <Select value={riskForm.effectivenessRating} onValueChange={(value) => setRiskForm(prev => ({ ...prev, effectivenessRating: value as RiskEffectiveness }))}>
                      <SelectTrigger>
                        <SelectValue placeholder="Non évalué" />
                      </SelectTrigger>
                      <SelectContent>
                        {effectivenessOptions.map(rating => (<SelectItem key={rating} value={rating}>{rating}</SelectItem>))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="observations">Observations</Label>
                    <Textarea
                      id="observations"
                      value={riskForm.observations ?? ''}
                      onChange={(e) => setRiskForm(prev => ({ ...prev, observations: e.target.value }))}
                      placeholder="Observations et notes supplémentaires"
                      rows={2}
                    />
                  </div>
                </div>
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
                    <span className="text-sm">{risk.dateIdentified ? new Date(risk.dateIdentified).toLocaleDateString('fr-FR') : '—'}</span>
                  </div>
                  {risk.status === 'Clôturé' && risk.dateClosed && (
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground">Clôturé le:</span>
                      <span className="text-sm">{new Date(risk.dateClosed).toLocaleDateString('fr-FR')}</span>
                    </div>
                  )}
                </div>

                {/* Section Suivi des Actions */}
                {(risk.preventiveMeasures || risk.mitigation || risk.responsiblePerson || risk.monitoringMethod || risk.effectivenessRating || risk.observations) && (
                  <div className="border-t pt-3">
                    <h4 className="text-sm font-medium mb-3">Suivi des Actions</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                      {risk.preventiveMeasures && (
                        <div>
                          <span className="text-muted-foreground">Mesures préventives:</span>
                          <p className="mt-1">{risk.preventiveMeasures}</p>
                        </div>
                      )}
                      {risk.mitigation && (
                        <div>
                          <span className="text-muted-foreground">Plan d'atténuation:</span>
                          <p className="mt-1">{risk.mitigation}</p>
                        </div>
                      )}
                      {risk.responsiblePerson && (
                        <div>
                          <span className="text-muted-foreground">Responsable:</span>
                          <p className="mt-1 font-medium">{risk.responsiblePerson}</p>
                        </div>
                      )}
                      {risk.actionDeadline && (
                        <div>
                          <span className="text-muted-foreground">Échéance:</span>
                          <p className="mt-1">{new Date(risk.actionDeadline).toLocaleDateString('fr-FR')}</p>
                        </div>
                      )}
                      {risk.monitoringMethod && (
                        <div>
                          <span className="text-muted-foreground">Surveillance:</span>
                          <p className="mt-1">{risk.monitoringMethod}</p>
                        </div>
                      )}
                      {risk.effectivenessRating && (
                        <div>
                          <span className="text-muted-foreground">Efficacité:</span>
                          <Badge className={`mt-1 ml-2 ${badgeColor(risk.effectivenessRating)}`}>
                            {risk.effectivenessRating}
                          </Badge>
                        </div>
                      )}
                    </div>
                    {risk.observations && (
                      <div className="mt-3">
                        <span className="text-sm text-muted-foreground">Observations:</span>
                        <p className="text-sm mt-1">{risk.observations}</p>
                      </div>
                    )}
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