import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigationType } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import OperationalDashboard from "./pages/OperationalDashboard";
import Projects from "./pages/Projects";
import EBList from "./pages/EBList";
import EBForm from "./pages/EBForm";
import EBDetail from "./pages/EBDetail";
import ProjectForm from "./pages/ProjectForm";
import ProgramsList from "./pages/ProgramsList";
import ProgramForm from "./pages/ProgramForm";
import ProgramDetail from "./pages/ProgramDetail";
import DbImport from "./pages/DbImport";
import Settings from "./pages/Settings";
import ProjectSummary from "./pages/ProjectSummary";
import ProjectDetail from "./pages/ProjectDetail";
import { AppSidebar } from "./components/AppSidebar";
import { SidebarProvider, SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import NotFound from "./pages/NotFound";
import { AuthProvider } from './context/AuthContext';
import Login from './pages/Login.tsx';
import { useAuth } from './context/AuthContext';
import { User as UserIcon } from 'lucide-react';
import { LoadingProvider, useLoading } from './context/LoadingContext';
import RouteTransitionOverlay from './components/RouteTransitionOverlay';

const queryClient = new QueryClient();

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-6 text-muted-foreground">Chargement…</div>;
  if (!user || user.role !== 'admin') {
    return <div className="p-6">Accès refusé. Veuillez vous connecter en tant qu'administrateur.</div>;
  }
  return <>{children}</>;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-6 text-muted-foreground">Chargement…</div>;
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function AppLayout() {
  const location = useLocation();
  const navType = useNavigationType();
  const { setRouteLoading } = useLoading();
  // Route transition spinner: set loading on navigation start, clear after route effect
  React.useEffect(() => {
    // for PUSH/REPLACE we consider it a new navigation that might fetch data
    if (navType === 'PUSH' || navType === 'REPLACE') {
      setRouteLoading(true);
    }
    // clear after a tick so page components can toggle their own loaders as needed
    const id = window.setTimeout(() => setRouteLoading(false), 350);
    return () => window.clearTimeout(id);
  }, [location.pathname, navType, setRouteLoading]);

  // ensure the browser tab title is correct at runtime
  if (typeof document !== 'undefined') document.title = 'E-projet';

  const { user } = useAuth();

  // Don't show sidebar on login page — render login route but keep hooks above
  if (location.pathname === '/login') {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
      </Routes>
    );
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-14 md:h-16 shrink-0 items-center gap-2 border-b border-border bg-background px-3 md:px-4">
          <SidebarTrigger />
          <div className="flex items-center gap-2 flex-1">
            <span className="text-base md:text-lg font-semibold">E-Projet</span>
          </div>
          <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground">
            <UserIcon className="h-4 w-4" />
            <span className="truncate max-w-[160px]">{user?.username || ''}</span>
          </div>
        </header>
        <div className="flex flex-1 flex-col">
          <RouteTransitionOverlay />
          <Routes>
            <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
            <Route path="/operational" element={<ProtectedRoute><OperationalDashboard /></ProtectedRoute>} />
            <Route path="/projects" element={<ProtectedRoute><Projects /></ProtectedRoute>} />
            <Route path="/projects/new" element={<ProtectedRoute><ProjectForm /></ProtectedRoute>} />
            <Route path="/projects/:id" element={<ProtectedRoute><ProjectDetail /></ProtectedRoute>} />
            <Route path="/projects/:id/summary" element={<ProtectedRoute><ProjectSummary /></ProtectedRoute>} />
            <Route path="/projects/:id/edit" element={<ProtectedRoute><ProjectForm /></ProtectedRoute>} />
            <Route path="/programs" element={<ProtectedRoute><ProgramsList /></ProtectedRoute>} />
            <Route path="/programs/new" element={<ProtectedRoute><ProgramForm /></ProtectedRoute>} />
            <Route path="/programs/:id" element={<ProtectedRoute><ProgramDetail /></ProtectedRoute>} />
            <Route path="/programs/:id/edit" element={<ProtectedRoute><ProgramForm /></ProtectedRoute>} />
            <Route path="/eb" element={<ProtectedRoute><EBList /></ProtectedRoute>} />
            <Route path="/eb/new" element={<ProtectedRoute><EBForm /></ProtectedRoute>} />
            <Route path="/eb/:id" element={<ProtectedRoute><EBDetail /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute><AdminRoute><Settings /></AdminRoute></ProtectedRoute>} />
            <Route path="/db" element={<ProtectedRoute><DbImport /></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <LoadingProvider>
            <div className="min-h-screen bg-background">
              <AppLayout />
            </div>
          </LoadingProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
