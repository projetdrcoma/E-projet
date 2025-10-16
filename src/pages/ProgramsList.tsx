import { Link } from 'react-router-dom';
import { useSupabasePrograms } from '@/hooks/useSupabasePrograms';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Plus, Edit, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export default function ProgramsList() {
  const { programs, loading, error, deleteProgram, fetchPrograms } = useSupabasePrograms();
  const { toast } = useToast();

  const onDelete = async (id: number | string) => {
    if (!confirm('Supprimer ce programme et détacher les projets associés ?')) return;
    const ok = await deleteProgram(id);
    if (ok) {
      toast({ title: 'Programme supprimé' });
      await fetchPrograms();
    } else {
      toast({ title: 'Erreur lors de la suppression', variant: 'destructive' });
    }
  };

  return (
    <div className="p-4 md:p-6 w-full mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl md:text-3xl font-bold">Programmes</h1>
        <Link to="/programs/new"><Button><Plus className="h-4 w-4 mr-2"/>Nouveau Programme</Button></Link>
      </div>
      {loading && <div className="text-muted-foreground">Chargement…</div>}
      {error && <div className="text-destructive">{error}</div>}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {programs.map(p => (
          <Card key={String(p.id)} className="hover:shadow-md transition flex flex-col justify-between">
            <div>
              <CardHeader>
                <CardTitle className="truncate">{p.name}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground space-y-1">
                {typeof p.programmeProgress === 'number' && (
                  <div>Avancement: <span className="font-medium text-foreground">{p.programmeProgress}%</span></div>
                )}
                {typeof p.projectsCount === 'number' && (
                  <div>Projets: <span className="font-medium text-foreground">{p.projectsCount}</span></div>
                )}
              </CardContent>
            </div>

            <div className="p-3 border-t border-border flex items-center justify-between">
              <div className="text-xs text-muted-foreground">{p.code ? `Code: ${p.code}` : ''}</div>
              <div className="flex items-center gap-2">
                <Link to={`/programs/${p.id}`}>
                  <Button variant="ghost" size="sm">Voir</Button>
                </Link>
                <Link to={`/programs/${p.id}/edit`}>
                  <Button variant="outline" size="sm"><Edit className="h-4 w-4" /></Button>
                </Link>
                <Button variant="destructive" size="sm" onClick={() => onDelete(p.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
