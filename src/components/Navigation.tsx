import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { BarChart3, FolderOpen, Plus, FileText, Settings, Database } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export function Navigation() {
  const location = useLocation();
  const nav = useNavigate();
  const { user, logout } = useAuth();

  // Don't show the main navigation on the login page
  if (location.pathname === '/login') return null;

  return (
    <nav className="bg-card border-b border-border px-6 py-4">
      <div className="flex items-center justify-between max-w-7xl mx-auto">
        <div className="flex items-center space-x-6">
          <Link to="/" className="text-xl font-bold text-foreground">
            Gestion de Projets
          </Link>
          
          <div className="flex items-center space-x-4">
            <Link to="/">
              <Button 
                variant={location.pathname === '/' ? 'default' : 'ghost'}
                size="sm"
                className="flex items-center gap-2"
              >
                <BarChart3 className="h-4 w-4" />
                Tableau de bord
              </Button>
            </Link>

           <Link to="/eb">
              <Button 
                variant={location.pathname.startsWith('/eb') ? 'default' : 'ghost'}
                size="sm"
                className="flex items-center gap-2"
              >
                <FileText className="h-4 w-4" />
                EB
              </Button>
            </Link>

            <Link to="/projects">
              <Button 
                variant={location.pathname === '/projects' ? 'default' : 'ghost'}
                size="sm"
                className="flex items-center gap-2"
              >
                <FolderOpen className="h-4 w-4" />
                Projets
              </Button>
            </Link>
            {user?.role === 'admin' && (
              <Link to="/settings">
                <Button 
                  variant={location.pathname === '/settings' ? 'default' : 'ghost'}
                  size="sm"
                  className="flex items-center gap-2"
                >
                  <Settings className="h-4 w-4" />
                  Configuration
                </Button>
              </Link>
            )}
            <Link to="/db">
              <Button 
                variant={location.pathname === '/db' ? 'default' : 'ghost'}
                size="sm"
                className="flex items-center gap-2"
              >
                <Database className="h-4 w-4" />
                Base de Données
              </Button>
            </Link>
            
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/projects/new">
            <Button className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Nouveau Projet
            </Button>
          </Link>
          {!user ? (
            <Button variant="outline" onClick={() => nav('/login')}>Se connecter</Button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">{user.username}</span>
              <Button variant="outline" onClick={() => { logout(); nav('/login'); }}>Se déconnecter</Button>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}