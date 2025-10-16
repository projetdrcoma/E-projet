import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSupabaseEB } from '@/hooks/useSupabaseEB';
import { EBStatus, EBRequestType } from '@/types/eb';
import { CenteredSpinner } from '@/components/ui/spinner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EBStatusBadge } from '@/components/EBStatusBadge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const ALL = '__all__';

export default function EBList() {
  const { items, loading, error, deleteEB } = useSupabaseEB();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<string>(ALL);
  const [type, setType] = useState<string>(ALL);

  const filtered = useMemo(() => {
    return (items || []).filter(eb => {
      const matchesQ = q
        ? [eb.reference, eb.department, eb.requester, eb.description, eb.objective]
            .filter(Boolean)
            .some(v => String(v).toLowerCase().includes(q.toLowerCase()))
        : true;
      const matchesStatus = status === ALL ? true : eb.status === status;
      const matchesType = type === ALL ? true : eb.requestType === type;
      return matchesQ && matchesStatus && matchesType;
    });
  }, [items, q, status, type]);

  return (
    <div className="w-full p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Expressions de Besoin</h1>
        <Link to="/eb/new"><Button>Nouveau EB</Button></Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filtrer</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <Input placeholder="Recherche..." value={q} onChange={e => setQ(e.target.value)} />
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger><SelectValue placeholder="Statut" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Tous les statuts</SelectItem>
                {(['Soumise','Validée','Rejetée','Implémentée'] as EBStatus[]).map(s => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger><SelectValue placeholder="Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Tous les types</SelectItem>
                {(['Evolution','Projet'] as EBRequestType[]).map(t => (
                  <SelectItem key={t} value={t}>{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          {loading && <CenteredSpinner label="Chargement des EB..." />}
          {error && <div className="p-6 text-sm text-destructive">{error}</div>}
          {!loading && !error && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left border-b">
                    <th className="py-2 pr-2">Référence</th>
                    <th className="py-2 pr-2">Titre</th>
                    <th className="py-2 pr-2">Département</th>
                    <th className="py-2 pr-2">Demandeur</th>
                    <th className="py-2 pr-2">Type</th>
                    <th className="py-2 pr-2">Statut</th>
                    <th className="py-2 pr-2">Projet lié</th>
                    <th className="py-2 pr-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(eb => (
                    <tr key={eb.id} className="border-b hover:bg-muted/40">
                      <td className="py-2 pr-2 font-medium">{eb.reference}</td>
                      <td className="py-2 pr-2">{eb.title ?? '-'}</td>
                      <td className="py-2 pr-2">{eb.department}</td>
                      <td className="py-2 pr-2">{eb.requester}</td>
                      <td className="py-2 pr-2">{eb.requestType}</td>
                      <td className="py-2 pr-2"><EBStatusBadge status={eb.status as EBStatus} /></td>
                      <td className="py-2 pr-2">{eb.project?.name ?? '-'}</td>
                      <td className="py-2 pr-2 text-right space-x-2">
                        <Link to={`/eb/${eb.id}`}>
                          <Button size="sm" variant="outline">Modifier</Button>
                        </Link>
                        {eb.project ? (
                          <Link to={`/projects/${eb.project.id}`}>
                            <Button size="sm" variant="ghost">Ouvrir projet</Button>
                          </Link>
                        ) : eb.requestType === 'Projet' && eb.status === 'Validée' ? (
                          <Link to={`/projects/new?fromEb=${eb.id}`}>
                            <Button size="sm">Créer projet</Button>
                          </Link>
                        ) : eb.requestType === 'Projet' ? (
                          <Button size="sm" disabled title="EB doit être validé pour créer un projet">Créer projet</Button>
                        ) : null}
                        <Button size="sm" variant="destructive" onClick={async ()=>{
                          if (!window.confirm('Supprimer cet EB ?')) return;
                          try { await deleteEB(String(eb.id)); } catch (e) { alert('Suppression impossible'); }
                        }}>Supprimer</Button>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-muted-foreground">Aucun EB trouvé</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
