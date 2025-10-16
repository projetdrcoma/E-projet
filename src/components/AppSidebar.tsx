import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, FolderOpen, Plus, FileText, Settings, LogOut, User, Database, Target, Layers } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';

export function AppSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const menuItems = [
    {
      title: 'Tableau de bord',
      icon: BarChart3,
      path: '/',
    },
    {
      title: 'Pilotage projet',
      icon: Target,
      path: '/operational',
    },
    {
      title: 'Projets',
      icon: FolderOpen,
      path: '/projects',
    },
    {
      title: 'Programmes',
      icon: Layers,
      path: '/programs',
    },
    {
      title: 'EB',
      icon: FileText,
      path: '/eb',
    },
    {
      title: 'Base de Données',
      icon: Database,
      path: '/db',
    },
  ];

  if (user?.role === 'admin') {
    menuItems.push({
      title: 'Configuration',
      icon: Settings,
      path: '/settings',
    });
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border p-4">
        <div className="flex items-center gap-2">
          <div className="flex aspect-square h-9 w-9 items-center justify-center rounded-lg bg-sidebar-primary/90 p-1">
            <img src="/favicon.ico" alt="E-Projet" className="h-full w-full rounded-md object-contain" />
          </div>
          <div className="grid flex-1 text-left text-sm leading-tight">
            <span className="truncate font-semibold">E-Projet</span>
            <span className="truncate text-xs">Gestion de Projets</span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Menu Principal</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map((item) => (
                <SidebarMenuItem key={item.path}>
                  <SidebarMenuButton
                    asChild
                    isActive={
                      item.path === '/'
                        ? location.pathname === '/'
                        : location.pathname.startsWith(item.path)
                    }
                    tooltip={item.title}
                  >
                    <Link to={item.path}>
                      <item.icon />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Actions</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="Nouveau Projet">
                  <Link to="/projects/new">
                    <Plus />
                    <span>Nouveau Projet</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border p-4">
          {user ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 px-2 py-1.5 group-data-[collapsible=icon]:justify-center">
                <User className="h-4 w-4" />
                <span className="text-sm truncate group-data-[collapsible=icon]:hidden">{user.username}</span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start gap-2 text-sidebar-foreground hover:bg-sidebar-accent group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:w-9 group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:[&>span]:hidden"
                onClick={() => {
                  logout();
                  navigate('/login');
                }}
              >
                <LogOut className="h-4 w-4" />
                <span>Se déconnecter</span>
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start gap-2 text-sidebar-foreground hover:bg-sidebar-accent group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:w-9 group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:[&>span]:hidden"
              onClick={() => navigate('/login')}
            >
              <User className="h-4 w-4" />
              <span>Se connecter</span>
            </Button>
          )}
      </SidebarFooter>
    </Sidebar>
  );
}
