import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useSupabasePrograms } from '@/hooks/useSupabasePrograms';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ArrowLeft, Edit } from 'lucide-react';
import supabase from '@/lib/supabase';
import { useToast } from '@/hooks/use-toast';
import { Checkbox } from '@/components/ui/checkbox';

export default function ProgramDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { getProgram } = useSupabasePrograms();
  const [state, setState] = useState<{ program: any, projects: any[] }>({ program: null, projects: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    (async () => {
      setLoading(true); setError(null);
      try {
        const res = await getProgram(id);
        setState(res as any);
      } catch (e: any) {
        setError(e?.message || 'Erreur lors du chargement du programme');
      } finally { setLoading(false); }
    })();
  }, [id]);

  const aggregates = useMemo(() => {
    const totalTasks = state.projects.reduce((acc, p:any) => acc + ((p.tasks||[]).length || 0), 0);
    const avgProgress = (() => {
      const flat = state.projects.flatMap((p:any) => (p.tasks||[]));
      if (flat.length === 0) return 0;
      const sum = flat.reduce((acc:any, t:any) => acc + (Number(t.progress) || 0), 0);
      return Math.round(sum / flat.length);
    })();
    return { totalTasks, avgProgress };
  }, [state.projects]);

  return (
    <div className="p-4 md:p-6 w-full max-w-6xl mx-auto space-y-4">
      <div className="flex items-center gap-4">
        <Button variant="ghost" onClick={() => navigate(-1)} size="sm"> 
          <ArrowLeft className="h-4 w-4 mr-2" />
          Retour
        </Button>
        <h1 className="text-2xl md:text-3xl font-bold">Programme</h1>
        <div className="ml-auto flex items-center gap-2">
          {id && (
            <Link to={`/programs/${id}/edit`} ><Button variant="outline"><Edit className="h-4 w-4 mr-2"/>Modifier</Button></Link>
          )}
          {id && (
            <Link to={`/projects/new?programId=${encodeURIComponent(String(id))}`}><Button className="ml-2">Nouveau Projet (dans ce programme)</Button></Link>
          )}
        </div>
      </div>

      {loading && <div className="text-muted-foreground">Chargement…</div>}
      {error && <div className="text-destructive">{error}</div>}

      {state.program && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-3">
              <span>{state.program.name}</span>
              {state.program.code && <span className="text-sm text-muted-foreground">({state.program.code})</span>}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {state.program.description && <div className="whitespace-pre-wrap">{state.program.description}</div>}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-2">
              <div>Projets: <span className="font-medium text-foreground">{state.projects.length}</span></div>
              <div>Tâches totales: <span className="font-medium text-foreground">{aggregates.totalTasks}</span></div>
              <div>Avancement moyen: <span className="font-medium text-foreground">{aggregates.avgProgress}%</span></div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Projets du programme</CardTitle>
        </CardHeader>
        <CardContent>
          {state.projects.length === 0 ? (
            <div className="text-sm text-muted-foreground">Aucun projet rattaché à ce programme.</div>
          ) : (
            <div className="divide-y divide-border rounded-md border border-border">
              {state.projects.map((p:any) => (
                <div key={p.id} className="p-3 flex items-center justify-between">
                  <Link to={`/projects/${p.id}`} className="min-w-0 block mr-4">
                    <div className="font-medium truncate">{p.name}</div>
                    <div className="text-xs text-muted-foreground truncate">{p.department} • {p.projectManager}</div>
                  </Link>
                  <div className="flex items-center gap-2">
                    <Button variant="destructive" size="sm" onClick={async () => {
                      if (!confirm('Détacher ce projet du programme ?')) return;
                      try {
                        const { error } = await supabase.from('projects').update({ program_id: null }).eq('id', p.id);
                        if (error) throw error;
                        // refresh program details
                        const res = await getProgram(id as string);
                        setState(res as any);
                      } catch (e:any) {
                        console.error(e);
                        alert('Erreur lors du détachement: ' + String(e.message || e));
                      }
                    }}>Détacher</Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-4">
            <AttachProjectsDialog programId={id} onAttached={async () => {
              const res = await getProgram(id as string);
              setState(res as any);
            }} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function AttachProjectsDialog({ programId, onAttached }: { programId?: string; onAttached?: () => void }) {
  const [open, setOpen] = useState(false);
  const [available, setAvailable] = useState<any[]>([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    (async () => {
      try {
        const { data } = await supabase.from('projects').select('id, name, department, project_manager, program_id');
        // available = those not in this program
        setAvailable((data || []).filter((p:any) => String(p.program_id) !== String(programId)));
      } catch (e) { console.error(e); }
    })();
  }, [open, programId]);

  const filtered = available.filter(p => p.name.toLowerCase().includes(query.toLowerCase()));
  const toggle = (id:string) => setSelected(s => ({ ...s, [id]: !s[id] }));
  const selectAll = () => {
    const map: Record<string, boolean> = {};
    filtered.forEach(p => map[String(p.id)] = true);
    setSelected(map);
  };
  const clear = () => setSelected({});

  const doAttach = async () => {
    const ids = Object.entries(selected).filter(([,v])=>v).map(([k])=>k);
    if (ids.length === 0) return toast({ title: 'Sélectionnez des projets à rattacher', variant: 'destructive' });
    try {
      const { error } = await supabase.from('projects').update({ program_id: programId }).in('id', ids);
      if (error) throw error;
      toast({ title: 'Projets rattachés' });
      setOpen(false);
      if (onAttached) await onAttached();
    } catch (e:any) {
      toast({ title: 'Erreur', description: String(e.message || e), variant: 'destructive' });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Rattacher des projets</Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Rattacher des projets au programme</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <input value={query} onChange={(e) => setQuery(e.target.value)} className="flex-1 border px-2 py-1 rounded" placeholder="Rechercher un projet..." />
            <Button size="sm" onClick={selectAll}>Tout</Button>
            <Button size="sm" variant="outline" onClick={clear}>Effacer</Button>
          </div>
          <div className="max-h-72 overflow-auto divide-y divide-border rounded border border-border">
            {filtered.map(p => (
              <div key={p.id} className="p-2 flex items-center justify-between">
                <div className="min-w-0">
                  <div className="font-medium truncate">{p.name}</div>
                  <div className="text-xs text-muted-foreground truncate">{p.department} • {p.project_manager}</div>
                </div>
                <div>
                  <Checkbox checked={!!selected[String(p.id)]} onCheckedChange={() => toggle(String(p.id))} />
                </div>
              </div>
            ))}
            {filtered.length === 0 && <div className="p-4 text-sm text-muted-foreground">Aucun projet trouvé</div>}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Annuler</Button>
            <Button onClick={doAttach}>Rattacher ({Object.values(selected).filter(Boolean).length})</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Subcomponent: manage attaching/detaching projects to a programme
function ProgramProjectsManager({ programId, initialProjects }: { programId?: string; initialProjects: any[] }) {
  const [allProjects, setAllProjects] = useState<any[]>([]);
  const [selectedAttach, setSelectedAttach] = useState<Record<string, boolean>>({});
  const [selectedDetach, setSelectedDetach] = useState<Record<string, boolean>>({});
  const [searchAttach, setSearchAttach] = useState<string>('');
  const [searchDetach, setSearchDetach] = useState<string>('');
  const { toast } = useToast();

  useEffect(() => {
    (async () => {
      try {
        const { data } = await supabase.from('projects').select('id, name, department, project_manager, program_id');
        setAllProjects(data || []);
      } catch (e) { /* ignore */ }
    })();
  }, []);

  // derive lists from current allProjects so UI updates immediately after changes
  const attached = allProjects.filter(p => String(p.program_id) === String(programId));
  const unattached = allProjects.filter(p => String(p.program_id) !== String(programId));

  const filteredAttached = attached.filter(p => p.name.toLowerCase().includes(searchDetach.toLowerCase()));
  const filteredUnattached = unattached.filter(p => p.name.toLowerCase().includes(searchAttach.toLowerCase()));

  const toggleAttach = (id: string) => setSelectedAttach(s => ({ ...s, [id]: !s[id] }));
  const toggleDetach = (id: string) => setSelectedDetach(s => ({ ...s, [id]: !s[id] }));

  const selectAllAttach = () => {
    const map: Record<string, boolean> = {};
    filteredUnattached.forEach(p => map[String(p.id)] = true);
    setSelectedAttach(map);
  };
  const clearAttach = () => setSelectedAttach({});
  const selectAllDetach = () => {
    const map: Record<string, boolean> = {};
    filteredAttached.forEach(p => map[String(p.id)] = true);
    setSelectedDetach(map);
  };
  const clearDetach = () => setSelectedDetach({});

  const doAttach = async () => {
    const ids = Object.entries(selectedAttach).filter(([,v])=>v).map(([k])=>k);
    if (ids.length === 0) return toast({ title: 'Sélectionnez des projets à rattacher', variant: 'destructive' });
    try {
      const { error } = await supabase.from('projects').update({ program_id: programId }).in('id', ids);
      if (error) throw error;
      toast({ title: 'Projets rattachés' });
      // refresh list
      const { data } = await supabase.from('projects').select('id, name, department, project_manager, program_id');
      setAllProjects(data || []);
      setSelectedAttach({});
    } catch (e:any) {
      toast({ title: 'Erreur', description: String(e.message || e), variant: 'destructive' });
    }
  };

  const doDetach = async () => {
    const ids = Object.entries(selectedDetach).filter(([,v])=>v).map(([k])=>k);
    if (ids.length === 0) return toast({ title: 'Sélectionnez des projets à détacher', variant: 'destructive' });
    try {
      const { error } = await supabase.from('projects').update({ program_id: null }).in('id', ids);
      if (error) throw error;
      toast({ title: 'Projets détachés' });
      const { data } = await supabase.from('projects').select('id, name, department, project_manager, program_id');
      setAllProjects(data || []);
      setSelectedDetach({});
    } catch (e:any) {
      toast({ title: 'Erreur', description: String(e.message || e), variant: 'destructive' });
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="font-medium">Projets rattachés ({attached.length})</h4>
          <div className="flex items-center gap-2">
            <input value={searchDetach} onChange={(e) => setSearchDetach(e.target.value)} placeholder="Rechercher…" className="border px-2 py-1 rounded text-sm" />
            <Button size="sm" onClick={selectAllDetach}>Tout</Button>
            <Button variant="destructive" size="sm" onClick={doDetach}>Détacher</Button>
          </div>
        </div>
        <div className="divide-y divide-border rounded-md border border-border max-h-96 overflow-auto">
          {filteredAttached.map(p => (
            <div key={p.id} className="p-2 flex items-center justify-between">
              <div className="min-w-0">
                <div className="font-medium truncate">{p.name}</div>
                <div className="text-xs text-muted-foreground truncate">{p.department} • {p.project_manager}</div>
              </div>
              <div className="ml-3 flex items-center gap-2">
                <Checkbox checked={!!selectedDetach[String(p.id)]} onCheckedChange={() => toggleDetach(String(p.id))} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="font-medium">Projets disponibles ({unattached.length})</h4>
          <div className="flex items-center gap-2">
            <input value={searchAttach} onChange={(e) => setSearchAttach(e.target.value)} placeholder="Rechercher…" className="border px-2 py-1 rounded text-sm" />
            <Button size="sm" onClick={selectAllAttach}>Tout</Button>
            <Button size="sm" onClick={doAttach}>Rattacher</Button>
          </div>
        </div>
        <div className="divide-y divide-border rounded-md border border-border max-h-96 overflow-auto">
          {filteredUnattached.map(p => (
            <div key={p.id} className="p-2 flex items-center justify-between">
              <div className="min-w-0">
                <div className="font-medium truncate">{p.name}</div>
                <div className="text-xs text-muted-foreground truncate">{p.department} • {p.project_manager}{p.program_id ? ` (rattaché à ${p.program_id})` : ''}</div>
              </div>
              <div className="ml-3">
                <Checkbox checked={!!selectedAttach[String(p.id)]} onCheckedChange={() => toggleAttach(String(p.id))} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
