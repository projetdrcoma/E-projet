import React, { useEffect, useState } from 'react';
import useLocalStorage from '@/hooks/useLocalStorage';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import supabase from '@/lib/supabase';
import { CenteredSpinner } from '@/components/ui/spinner';
import { useAuth } from '@/context/AuthContext';

export default function Settings() {
  const [weights, setWeights] = useLocalStorage('pg:phaseWeights', {
    conception: 20,
    development: 45,
    testing: 20,
    deployment: 15,
  });

  const update = (k: string, v: number) => {
    const nv = Math.max(0, Math.min(100, Number(v) || 0));
    setWeights({ ...weights, [k]: nv });
  };

  const sum = (Number(weights.conception||0) + Number(weights.development||0) + Number(weights.testing||0) + Number(weights.deployment||0));

  const normalize = () => {
    const raw = [Number(weights.conception||0), Number(weights.development||0), Number(weights.testing||0), Number(weights.deployment||0)];
    const total = raw.reduce((s,n)=>s+(Number(n)||0),0) || 1;
    const scaled = raw.map(n => Math.round((Number(n||0) / total) * 100));
    // adjust rounding to ensure sum=100 by adding/subtracting the diff to the largest entry
    const diff = 100 - scaled.reduce((s,n)=>s+n,0);
    if (diff !== 0) {
      const idx = scaled.reduce((maxIdx, val, i, arr) => val > arr[maxIdx] ? i : maxIdx, 0);
      scaled[idx] = scaled[idx] + diff;
    }
    setWeights({ conception: scaled[0], development: scaled[1], testing: scaled[2], deployment: scaled[3] });
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-4 md:p-6">
      <h1 className="text-2xl font-bold mb-4">Configuration — Calcul du Taux d'avancement</h1>
      <Card>
        <CardHeader>
          <CardTitle>Poids par phase (en %)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium">Conception</label>
              <input type="number" value={weights.conception} min={0} max={100} onChange={(e)=>update('conception', Number(e.target.value))} className="mt-1 w-full border px-2 py-1" />
            </div>
            <div>
              <label className="block text-sm font-medium">Développement</label>
              <input type="number" value={weights.development} min={0} max={100} onChange={(e)=>update('development', Number(e.target.value))} className="mt-1 w-full border px-2 py-1" />
            </div>
            <div>
              <label className="block text-sm font-medium">Test / Correction</label>
              <input type="number" value={weights.testing} min={0} max={100} onChange={(e)=>update('testing', Number(e.target.value))} className="mt-1 w-full border px-2 py-1" />
            </div>
            <div>
              <label className="block text-sm font-medium">Déploiement</label>
              <input type="number" value={weights.deployment} min={0} max={100} onChange={(e)=>update('deployment', Number(e.target.value))} className="mt-1 w-full border px-2 py-1" />
            </div>
          </div>

          <div className="mt-4 flex items-center gap-4">
            <div className="text-sm text-muted-foreground">Somme actuelle: <strong>{sum}%</strong></div>
            {sum !== 100 && <div className="text-sm text-red-600">La somme des poids doit être 100% pour un calcul cohérent.</div>}
            <div className="ml-auto flex gap-2">
              <Button onClick={() => setWeights({ conception:20, development:45, testing:20, deployment:15 })}>Restaurer valeurs par défaut</Button>
              <Button onClick={normalize}>Normaliser (répartir à 100%)</Button>
              <Button variant="outline" onClick={() => alert('Paramètres enregistrés dans le stockage local du navigateur.')}>Enregistrer</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Admin: user management */}
      <AdminUsers />
    </div>
  );
}

function AdminUsers() {
  const { user } = useAuth();
  const [list, setList] = useState<any[]>([]);
  const [u, setU] = useState({ username: '', password: '', role: 'user' });
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase.from('app_users').select('id,username,role');
    setList(data || []);
    setLoading(false);
  };

  useEffect(() => { if (user?.role === 'admin') load(); }, [user]);

  if (!user || user.role !== 'admin') return null;

  const add = async () => {
    if (!u.username || !u.password) return;
    setLoading(true);
    await supabase.from('app_users').insert([{ username: u.username, password: u.password, role: u.role }]);
    setU({ username: '', password: '', role: 'user' });
    await load();
    setLoading(false);
  };
  const del = async (id: any) => { setLoading(true); await supabase.from('app_users').delete().eq('id', id); await load(); setLoading(false); };
  const promote = async (id: any, role: string) => { setLoading(true); await supabase.from('app_users').update({ role }).eq('id', id); await load(); setLoading(false); };

  return (
    <Card className="mt-8">
      <CardHeader>
        <CardTitle>Gestion des utilisateurs (Admin)</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 max-w-xl">
            <input className="border px-2 py-1 rounded" placeholder="username" value={u.username} onChange={(e)=>setU({...u, username:e.target.value})} />
            <input className="border px-2 py-1 rounded" placeholder="password" value={u.password} onChange={(e)=>setU({...u, password:e.target.value})} />
            <select className="border px-2 py-1 rounded" value={u.role} onChange={(e)=>setU({...u, role:e.target.value})}>
              <option value="user">user</option>
              <option value="admin">admin</option>
            </select>
            <div className="col-span-3">
              <Button onClick={add} disabled={loading}>Ajouter</Button>
            </div>
          </div>
          <div className="mt-4">
            {loading && <CenteredSpinner label="Chargement des utilisateurs..." />}
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th className="p-2">ID</th>
                  <th className="p-2">Username</th>
                  <th className="p-2">Rôle</th>
                  <th className="p-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="p-2">{r.id}</td>
                    <td className="p-2">{r.username}</td>
                    <td className="p-2">{r.role}</td>
                    <td className="p-2 flex gap-2">
                      <Button size="sm" variant="outline" onClick={()=>promote(r.id, r.role === 'admin' ? 'user' : 'admin')}>{r.role === 'admin' ? 'Rétrograder' : 'Promouvoir'}</Button>
                      <Button size="sm" variant="destructive" onClick={()=>del(r.id)}>Supprimer</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
