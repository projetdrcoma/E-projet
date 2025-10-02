import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import Projects from "./pages/Projects";
import EBList from "./pages/EBList";
import EBForm from "./pages/EBForm";
import EBDetail from "./pages/EBDetail";
import ProjectForm from "./pages/ProjectForm";
import DbImport from "./pages/DbImport";
import Settings from "./pages/Settings";
import ProjectSummary from "./pages/ProjectSummary";
import ProjectDetail from "./pages/ProjectDetail";
import { Navigation } from "./components/Navigation";
import NotFound from "./pages/NotFound";
import { AuthProvider } from './context/AuthContext';
import Login from './pages/Login.tsx';
import { useAuth } from './context/AuthContext';

const queryClient = new QueryClient();

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user || user.role !== 'admin') {
    return <div className="p-6">Accès refusé. Veuillez vous connecter en tant qu'administrateur.</div>;
  }
  return <>{children}</>;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <div className="min-h-screen bg-background">
            <Navigation />
            <Routes>
              {/* Public route */}
              <Route path="/login" element={<Login />} />

              {/* Redirect root to login if not authenticated */}
              <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />

              {/* Protected routes */}
              <Route path="/projects" element={<ProtectedRoute><Projects /></ProtectedRoute>} />
              <Route path="/projects/new" element={<ProtectedRoute><ProjectForm /></ProtectedRoute>} />
              <Route path="/projects/:id" element={<ProtectedRoute><ProjectDetail /></ProtectedRoute>} />
              <Route path="/projects/:id/summary" element={<ProtectedRoute><ProjectSummary /></ProtectedRoute>} />
              <Route path="/projects/:id/edit" element={<ProtectedRoute><ProjectForm /></ProtectedRoute>} />
              <Route path="/eb" element={<ProtectedRoute><EBList /></ProtectedRoute>} />
              <Route path="/eb/new" element={<ProtectedRoute><EBForm /></ProtectedRoute>} />
              <Route path="/eb/:id" element={<ProtectedRoute><EBDetail /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><AdminRoute><Settings /></AdminRoute></ProtectedRoute>} />
              <Route path="/db" element={<ProtectedRoute><DbImport /></ProtectedRoute>} />

              {/* 404 */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </div>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
