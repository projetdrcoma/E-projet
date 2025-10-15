import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/AuthContext';

export default function Login() {
  const { login, user } = useAuth();
  const nav = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Si déjà connecté, rediriger vers le dashboard
  useEffect(() => {
    if (user) {
      nav('/');
    }
  }, [user, nav]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    
    console.log('=== DÉBUT LOGIN ===');
  console.log('Username:', username);
    
    try {
      const ok = await login(username, password);
      console.log('Résultat login:', ok);
      
      if (ok) {
        console.log('Login réussi, tentative de navigation...');
        setTimeout(() => {
          console.log('Navigation vers /');
          nav('/');
        }, 100);
      } else {
        console.log('Login échoué');
        setError('Identifiants invalides. Vérifiez votre email et mot de passe.');
        setLoading(false);
      }
    } catch (err) {
      console.error('Exception lors du login:', err);
      setError('Erreur de connexion: ' + (err as Error).message);
      setLoading(false);
    }
  };  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4 md:p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Connexion</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={onSubmit}>
            <div>
              <label className="block text-sm mb-1">Nom d'utilisateur</label>
              <Input type="text" value={username} onChange={(e)=>setUsername(e.target.value)} placeholder="ex: admin" />
            </div>
            <div>
              <label className="block text-sm mb-1">Mot de passe</label>
              <Input type="password" value={password} onChange={(e)=>setPassword(e.target.value)} />
            </div>
            {error && <div className="text-sm text-red-600">{error}</div>}
            <div className="text-xs text-muted-foreground">Astuce: admin / admin</div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Connexion...' : 'Se connecter'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
