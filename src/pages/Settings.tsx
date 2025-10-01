import React from 'react';
import useLocalStorage from '@/hooks/useLocalStorage';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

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
    let diff = 100 - scaled.reduce((s,n)=>s+n,0);
    if (diff !== 0) {
      const idx = scaled.reduce((maxIdx, val, i, arr) => val > arr[maxIdx] ? i : maxIdx, 0);
      scaled[idx] = scaled[idx] + diff;
    }
    setWeights({ conception: scaled[0], development: scaled[1], testing: scaled[2], deployment: scaled[3] });
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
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
    </div>
  );
}
