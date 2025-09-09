import { useProjects } from '../hooks/useProjects';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

interface ProjectChartProps {
  projectId: string;
}

export function ProjectChart({ projectId }: ProjectChartProps) {
  const { getProject, getProjectProgressHistory } = useProjects();
  
  const project = getProject(projectId);
  const progressHistory = getProjectProgressHistory(projectId);

  if (!project) return null;

  // Générer les données du graphique
  const startDate = new Date(project.plannedStartDate);
  const endDate = new Date(project.plannedEndDate);
  const today = new Date();
  
  // Calculer la courbe prévisionnelle
  const totalDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
  const chartData = [];

  // Générer les points de la courbe prévisionnelle (progression linéaire)
  for (let i = 0; i <= totalDays; i += Math.ceil(totalDays / 20)) { // 20 points maximum
    const currentDate = new Date(startDate);
    currentDate.setDate(startDate.getDate() + i);
    
    const plannedProgress = Math.min(100, (i / totalDays) * 100);
    
    // Trouver le progrès réel pour cette date
    const dateStr = currentDate.toISOString().split('T')[0];
    const actualProgress = progressHistory.find(p => p.date === dateStr);
    
    chartData.push({
      date: currentDate.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }),
      'Progrès Prévu': Math.round(plannedProgress),
      'Progrès Réel': actualProgress ? actualProgress.progress : (currentDate <= today ? 0 : null),
    });
  }

  // Ajouter les données réelles de l'historique
  progressHistory.forEach(progress => {
    const date = new Date(progress.date);
    if (date >= startDate && date <= endDate) {
      const existingPoint = chartData.find(point => 
        point.date === date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })
      );
      
      if (existingPoint) {
        existingPoint['Progrès Réel'] = progress.progress;
      } else {
        const daysSinceStart = Math.ceil((date.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
        const plannedProgress = Math.min(100, (daysSinceStart / totalDays) * 100);
        
        chartData.push({
          date: date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }),
          'Progrès Prévu': Math.round(plannedProgress),
          'Progrès Réel': progress.progress,
        });
      }
    }
  });

  // Trier par date
  chartData.sort((a, b) => {
    const dateA = new Date(a.date.split('/').reverse().join('-'));
    const dateB = new Date(b.date.split('/').reverse().join('-'));
    return dateA.getTime() - dateB.getTime();
  });

  return (
    <div className="w-full h-96">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
          <XAxis 
            dataKey="date" 
            className="text-xs"
            tick={{ fontSize: 12 }}
          />
          <YAxis 
            domain={[0, 100]}
            className="text-xs"
            tick={{ fontSize: 12 }}
            label={{ value: 'Progrès (%)', angle: -90, position: 'insideLeft' }}
          />
          <Tooltip 
            contentStyle={{ 
              backgroundColor: 'hsl(var(--card))',
              border: '1px solid hsl(var(--border))',
              borderRadius: '8px',
              color: 'hsl(var(--card-foreground))'
            }}
          />
          <Legend />
          <Line 
            type="monotone" 
            dataKey="Progrès Prévu" 
            stroke="hsl(var(--muted-foreground))" 
            strokeDasharray="5 5"
            strokeWidth={2}
            dot={{ fill: 'hsl(var(--muted-foreground))', strokeWidth: 2, r: 4 }}
          />
          <Line 
            type="monotone" 
            dataKey="Progrès Réel" 
            stroke="hsl(var(--primary))" 
            strokeWidth={3}
            dot={{ fill: 'hsl(var(--primary))', strokeWidth: 2, r: 5 }}
            connectNulls={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}