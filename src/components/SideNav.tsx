import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInput, SidebarRail, SidebarTrigger } from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { BarChart3, FolderOpen, FileText, Settings, Plus, LogOut } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import React from 'react';

export default function SideNav() {
  const location = useLocation();
  const { user, logout } = useAuth();
  const nav = useNavigate();

  const NavButton = ({ to, icon: Icon, label, exact = false }: { to: string; icon: any; label: string; exact?: boolean }) => {
    const active = exact ? location.pathname === to : location.pathname.startsWith(to);
    return (
      <Link to={to} className="w-full">
        <Button variant={active ? 'secondary' : 'ghost'} className="w-full justify-start">
          <Icon className="h-4 w-4 mr-2" /> {label}
        </Button>
      </Link>
    );
  };

  return (
    <Sidebar collapsible="icon" className="border-r bg-card">
      <SidebarHeader className="border-b border-sidebar-border px-2 py-2 md:p-4 group-data-[collapsible=icon]:p-1 overflow-hidden">
        <div className="flex items-center gap-2 group-data-[collapsible=icon]:justify-center">
          <div className="flex aspect-square size-8 group-data-[collapsible=icon]:size-6 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <img src="/favicon.ico" alt="E-projet" className="size-4 object-contain shrink-0" />
          </div>
          <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate font-semibold">E-projet</span>
            <span className="truncate text-xs">Gestion de Projets</span>
          </div>
          <div className="ml-auto group-data-[collapsible=icon]:hidden">
            <SidebarTrigger />
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <div className="flex flex-col gap-1">
              <NavButton to="/" icon={BarChart3} label="Tableau de bord" exact />
              <NavButton to="/eb" icon={FileText} label="EB" />
              <NavButton to="/projects" icon={FolderOpen} label="Projets" />
              {user?.role === 'admin' && <NavButton to="/settings" icon={Settings} label="Configuration" />}
              <NavButton to="/db" icon={BarChart3} label="Base de Données" />
            </div>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Actions</SidebarGroupLabel>
          <SidebarGroupContent>
            <div className="flex flex-col gap-1">
              <Link to="/projects/new" className="w-full">
                <Button className="w-full justify-start"><Plus className="h-4 w-4 mr-2" /> Nouveau Projet</Button>
              </Link>
            </div>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <div className="px-2 pb-2">
          {!user ? (
            <Button variant="outline" className="w-full" onClick={() => nav('/login')}>Se connecter</Button>
          ) : (
            <Button variant="outline" className="w-full" onClick={() => { logout(); nav('/login'); }}>
              <LogOut className="h-4 w-4 mr-2" /> Se déconnecter ({user.username})
            </Button>
          )}
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
