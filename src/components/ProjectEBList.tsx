import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import supabase from '@/lib/supabase';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { TrendingUp } from 'lucide-react';
import { EB } from '@/types/eb';
import { EBStatusBadge } from './EBStatusBadge';

export default function ProjectEBList({ projectId }: { projectId: number | string }) {
  const [items, setItems] = useState<EB[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchEBs = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('ebs')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setItems((data || []) as any);
    } catch (e) {
      // ignore for now
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchEBs(); }, [projectId]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">Expressions de Besoin rattachées</h3>
        <div className="flex items-center gap-2">
          <Button onClick={() => fetchEBs()} variant="outline">Actualiser</Button>
        </div>
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <TrendingUp className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground mb-4">Aucune EB rattachée à ce projet</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map(eb => (
            <Card key={eb.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-3">
                      <div className="text-sm font-semibold truncate">{eb.reference}</div>
                      <div className="text-xs text-muted-foreground truncate">{eb.department}</div>
                      <div className="ml-2"><EBStatusBadge status={eb.status as any} /></div>
                    </div>
                    <div className="text-sm text-muted-foreground truncate mt-1">
                      <strong className="mr-2">{eb.requestType}</strong>
                      <span title={eb.description || ''}>
                        {eb.description && eb.description.length > 160 ? `${eb.description.slice(0,160).trim()}…` : (eb.description || '—')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="text-xs text-muted-foreground">{eb.submissionDate ? new Date(eb.submissionDate).toLocaleDateString('fr-FR') : '—'}</div>
                    <Link to={`/eb/${eb.id}`}>
                      <Button size="sm" variant="outline">Ouvrir</Button>
                    </Link>
                  </div>
                </div>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
