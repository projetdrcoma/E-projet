import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSupabasePrograms } from '@/hooks/useSupabasePrograms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Save, Trash } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export default function ProgramForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEditing = Boolean(id);
  const { programs, addProgram, updateProgram, deleteProgram, fetchPrograms, getProgram } = useSupabasePrograms();
  const { toast } = useToast();

  const [form, setForm] = useState({
    name: '',
    code: '',
    description: '',
    startDate: '',
    endDate: '',
  });

  useEffect(() => {
    if (isEditing && id) {
      (async () => {
        const { program } = await getProgram(id);
        if (program) {
          setForm({
            name: program.name || '',
            code: program.code || '',
            description: program.description || '',
            startDate: program.startDate ? new Date(program.startDate).toISOString().slice(0,10) : '',
            endDate: program.endDate ? new Date(program.endDate).toISOString().slice(0,10) : '',
          });
        }
      })();
    }
  }, [id, isEditing]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name) {
      toast({ title: 'Nom requis', variant: 'destructive' });
      return;
    }
    if (isEditing && id) {
      const updated = await updateProgram(id, {
        name: form.name,
        code: form.code || null,
        description: form.description || null,
        startDate: form.startDate ? new Date(form.startDate).toISOString() : null,
        endDate: form.endDate ? new Date(form.endDate).toISOString() : null,
      });
      if (!updated) { toast({ title: 'Échec de la modification', variant: 'destructive' }); return; }
      toast({ title: 'Programme modifié' });
    } else {
      const created = await addProgram({
        name: form.name,
        code: form.code || null,
        description: form.description || null,
        startDate: form.startDate ? new Date(form.startDate).toISOString() : null,
        endDate: form.endDate ? new Date(form.endDate).toISOString() : null,
      });
      if (!created) { toast({ title: 'Échec de la création', variant: 'destructive' }); return; }
      toast({ title: 'Programme créé' });
    }
    await fetchPrograms();
    navigate('/programs');
  };

  const onDelete = async () => {
    if (!isEditing || !id) return;
    if (!confirm('Supprimer ce programme ?')) return;
    const ok = await deleteProgram(id);
    if (ok) { toast({ title: 'Programme supprimé' }); navigate('/programs'); }
  };

  return (
    <div className="p-4 md:p-6 w-full max-w-3xl mx-auto">
      <div className="flex items-center gap-4 mb-4 md:mb-6">
        <Button variant="ghost" onClick={() => navigate(-1)} size="sm"> 
          <ArrowLeft className="h-4 w-4 mr-2" />
          Retour
        </Button>
        <h1 className="text-2xl md:text-3xl font-bold">{isEditing ? 'Modifier le programme' : 'Nouveau programme'}</h1>
      </div>
      <form onSubmit={onSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Informations du programme</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Nom *</Label>
              <Input id="name" value={form.name} onChange={(e)=>setForm(f=>({...f, name: e.target.value}))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="code">Code</Label>
              <Input id="code" value={form.code} onChange={(e)=>setForm(f=>({...f, code: e.target.value}))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" value={form.description} onChange={(e)=>setForm(f=>({...f, description: e.target.value}))} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="startDate">Date de début</Label>
                <Input id="startDate" type="date" value={form.startDate} onChange={(e)=>setForm(f=>({...f, startDate: e.target.value}))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="endDate">Date de fin</Label>
                <Input id="endDate" type="date" value={form.endDate} onChange={(e)=>setForm(f=>({...f, endDate: e.target.value}))} />
              </div>
            </div>
            <div className="flex justify-between">
              {isEditing ? (
                <Button type="button" variant="destructive" onClick={onDelete}><Trash className="h-4 w-4 mr-2"/>Supprimer</Button>
              ) : <div />}
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={()=>navigate('/programs')}>Annuler</Button>
                <Button type="submit"><Save className="h-4 w-4 mr-2"/>{isEditing ? 'Enregistrer' : 'Créer'}</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
