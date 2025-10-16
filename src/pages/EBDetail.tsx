import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useSupabaseEB } from '@/hooks/useSupabaseEB';
import { useApiProjects } from '@/hooks/useApiProjects';
import { EBRequestType, EBStatus } from '@/types/eb';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function EBDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { items, fetchEBs, updateEB, deleteEB } = useSupabaseEB();
  const { projects } = useApiProjects();

  const [eb, setEb] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (initialized) return; // Ne pas écraser l'état local après initialisation
    
    const found = (items || []).find((e:any) => String(e.id) === String(id));
    if (found) {
      setEb(found);
      setInitialized(true);
    } else if (id) {
      // fetch from supabase directly once, then set state
      (async () => {
        try {
          const supabase = (await import('@/lib/supabase')).default;
          const { data, error } = await supabase
            .from('ebs')
            .select('*, project:projects(id,name)')
            .eq('id', id)
            .maybeSingle();
          if (!error && data) {
            const { camelizeKeys } = await import('@/lib/utils');
            const normalized: any = camelizeKeys(data);
            setEb({
              ...normalized,
              project: normalized.project ? { id: normalized.project.id, name: normalized.project.name } : null,
            });
            setInitialized(true);
          } else {
            await fetchEBs();
          }
        } catch {}
      })();
    }
  }, [id, items, fetchEBs, initialized]);

  if (!id) return <div className="p-6">ID manquant</div>;

  const handleChange = (field: string, value: any) => setEb((prev:any) => ({ ...prev, [field]: value }));

  // Allowed next statuses based on current status (enforce step-by-step transitions)
  const allowedNextStatuses: EBStatus[] = (() => {
    const current = (eb?.status as EBStatus) || 'Soumise';
    switch (current) {
      case 'Soumise':
        return ['Soumise', 'Validée', 'Rejetée'];
      case 'Validée':
        return ['Validée', 'Implémentée'];
      case 'Rejetée':
        return ['Rejetée'];
      case 'Implémentée':
        return ['Implémentée'];
      default:
        return ['Soumise', 'Validée', 'Rejetée', 'Implémentée'];
    }
  })();

  const STATUS_OPTS: EBStatus[] = ['Soumise', 'Validée', 'Rejetée', 'Implémentée'];
  // Utiliser eb.status directement, avec fallback si status inconnu
  const statusValue = eb?.status || 'Soumise';

  const onSave = async () => {
    if (!eb) return;
    setSaving(true);
    try {
      // Enforce validation requirements
      const isValidated = eb.status === 'Validée';
      const isRejected = eb.status === 'Rejetée';
      const isImplemented = eb.status === 'Implémentée';
      if (isValidated && !eb.validatorName) {
        alert('Veuillez renseigner le nom du validateur pour une EB validée.');
        setSaving(false);
        return;
      }
      if (isImplemented && (!eb.validatorName || !eb.validationDate)) {
        alert('Pour marquer une EB comme Implémentée, elle doit d’abord être Validée avec un validateur et une date de validation.');
        setSaving(false);
        return;
      }
      const computedValidationDate = isValidated
        ? (eb.validationDate || new Date().toISOString())
        : null;
      const computedRejectionDate = isRejected
        ? (eb.rejectionDate || new Date().toISOString())
        : null;
      const computedImplementationDate = isImplemented
        ? (eb.implementationDate || new Date().toISOString())
        : null;

      // Si type = Evolution, autoriser/attendre un projet existant; si type = Projet, on laisse vide (projet sera créé plus tard)
      const projectId = eb.requestType === 'Evolution' ? (eb.projectId ?? null) : null;
      const patch: any = {
        title: eb.title,
        department: eb.department,
        requester: eb.requester,
        description: eb.description,
        objective: eb.objective,
        impacted_tool: eb.impactedTool,
        impact_if_not_treated: eb.impactIfNotTreated,
        request_type: eb.requestType,
        status: eb.status,
        validator_name: eb.validatorName,
        validator_role: null,
        validation_date: computedValidationDate,
        rejection_date: computedRejectionDate,
        implementation_date: computedImplementationDate,
        project_id: projectId,
      };
      await updateEB(String(id), patch);
      // Ne pas appeler fetchEBs ici pour éviter d'écraser l'état local
      navigate('/eb');
    } catch (err:any) {
      console.error('EB update failed', err);
      alert('Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!id) return;
    if (!window.confirm('Supprimer cet EB ? Cette action est irréversible.')) return;
    try {
      await deleteEB(String(id));
      navigate('/eb');
    } catch (e) {
      console.error('EB delete failed', e);
      alert('Suppression impossible');
    }
  };

  const canCreateProjectFromEB = eb?.requestType === 'Projet' && eb?.status === 'Validée';
  const canLinkToProject = eb?.requestType === 'Evolution';
  const isValidated = eb?.status === 'Validée';

  return (
    <div className="w-full max-w-4xl mx-auto p-4 md:p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-semibold">Détail EB</h1>
        <div className="flex gap-2">
          <Link to="/eb"><Button variant="ghost">Retour</Button></Link>
          <Button variant="destructive" onClick={onDelete}>Supprimer</Button>
        </div>
      </div>
      {!eb && <Card><CardContent>Chargement…</CardContent></Card>}
      {eb && (
        <Card>
          <CardHeader>
            <CardTitle>{eb.title ? `${eb.title} (${eb.reference})` : eb.reference}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm">Département</label>
                <Input value={eb.department || ''} onChange={(e:any)=>handleChange('department', e.target.value)} />
              </div>
              <div>
                <label className="text-sm">Demandeur</label>
                <Input value={eb.requester || ''} onChange={(e:any)=>handleChange('requester', e.target.value)} />
              </div>
              <div>
                <label className="text-sm">Titre / Intitulé</label>
                <Input value={eb.title || ''} onChange={(e:any)=>handleChange('title', e.target.value)} />
              </div>
              <div>
                <label className="text-sm">Type</label>
                <Select value={(eb.requestType as EBRequestType) || undefined} onValueChange={(v)=>handleChange('requestType', v as EBRequestType)}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner un type" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Evolution">Evolution</SelectItem>
                    <SelectItem value="Projet">Projet</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm">Statut</label>
                <Select value={eb?.status || 'Soumise'} onValueChange={(v)=>handleChange('status', v as EBStatus)}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner un statut" /></SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTS.map(s => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="mt-4">
              <label className="text-sm">Description</label>
              <Textarea value={eb.description || ''} onChange={(e:any)=>handleChange('description', e.target.value)} rows={4} />
            </div>

            <div className="mt-4">
              <label className="text-sm">Objectif</label>
              <Textarea value={eb.objective || ''} onChange={(e:any)=>handleChange('objective', e.target.value)} rows={3} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              <div>
                <label className="text-sm">Outil impacté</label>
                <Input value={eb.impactedTool || ''} onChange={(e:any)=>handleChange('impactedTool', e.target.value)} />
              </div>
              <div>
                <label className="text-sm">Impact si non traité</label>
                <Textarea value={eb.impactIfNotTreated || ''} onChange={(e:any)=>handleChange('impactIfNotTreated', e.target.value)} rows={3} />
              </div>
            </div>

            {/* Dates & Validation simples selon statut */}
            <div className="mt-4">
              <label className="text-sm">Date de soumission</label>
              <Input type="date" value={eb.submissionDate ? new Date(eb.submissionDate).toISOString().slice(0,10) : ''} onChange={(e:any)=>handleChange('submissionDate', e.target.value ? new Date(e.target.value).toISOString() : null)} />
            </div>
            {(eb.status === 'Validée' || eb.status === 'Implémentée') && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
                <div>
                  <label className="text-sm">Validateur</label>
                  <Input value={eb.validatorName || ''} onChange={(e:any)=>handleChange('validatorName', e.target.value)} />
                </div>
                <div>
                  <label className="text-sm">Date de validation</label>
                  <Input type="date" value={eb.validationDate ? (new Date(eb.validationDate)).toISOString().slice(0,10) : ''} onChange={(e:any)=>handleChange('validationDate', e.target.value ? new Date(e.target.value).toISOString() : null)} />
                </div>
              </div>
            )}
            {eb.status === 'Rejetée' && (
              <div className="mt-4">
                <label className="text-sm">Date de rejet</label>
                <Input type="date" value={eb.rejectionDate ? (new Date(eb.rejectionDate)).toISOString().slice(0,10) : ''} onChange={(e:any)=>handleChange('rejectionDate', e.target.value ? new Date(e.target.value).toISOString() : null)} />
              </div>
            )}
            {eb.status === 'Implémentée' && (
              <div className="mt-4">
                <label className="text-sm">Date d’implémentation</label>
                <Input type="date" value={eb.implementationDate ? (new Date(eb.implementationDate)).toISOString().slice(0,10) : ''} onChange={(e:any)=>handleChange('implementationDate', e.target.value ? new Date(e.target.value).toISOString() : null)} />
              </div>
            )}

            {/* Rattachement projet / création selon type */}
            <div className="mt-6 space-y-2">
              <label className="text-sm">Projet</label>
              {canLinkToProject && (
                <div className="flex items-center gap-2">
                  <Select
                    disabled={!isValidated}
                    value={eb.projectId ? String(eb.projectId) : 'none'}
                    onValueChange={(v)=>handleChange('projectId', v === 'none' ? null : (isNaN(Number(v)) ? v : Number(v)))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={isValidated ? 'Rattacher à un projet existant' : 'Validez l’EB pour rattacher un projet'} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Aucun</SelectItem>
                      {(projects || [])
                        .filter(p => (p.status !== 'Terminé'))
                        .map(p => (
                          <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  {eb.projectId && (
                    <Link to={`/projects/${eb.projectId}`}><Button variant="ghost" size="sm">Ouvrir</Button></Link>
                  )}
                </div>
              )}
              {!canLinkToProject && (
                <div className="flex items-center gap-3">
                  <Input value={eb.projectId ? String(eb.projectId) : ''} readOnly placeholder="Projet non encore créé" />
                  <Button
                    variant="secondary"
                    onClick={() => navigate(`/projects/new?fromEb=${id}`)}
                    disabled={eb.status !== 'Validée'}
                    title={eb.status === 'Validée' ? 'Créer un projet à partir de cette EB' : 'Le projet ne peut être créé que si l’EB est Validée'}
                  >
                    Créer un projet à partir de cette EB
                  </Button>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <Button variant="outline" onClick={() => navigate('/eb')}>Annuler</Button>
              <Button onClick={onSave} disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
