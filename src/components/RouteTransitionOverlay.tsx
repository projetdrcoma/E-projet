import React from 'react';
import { useLoading } from '@/context/LoadingContext';
import { Spinner } from '@/components/ui/spinner';

export default function RouteTransitionOverlay() {
  const { routeLoading } = useLoading();
  if (!routeLoading) return null;
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-background/50 backdrop-blur-sm">
      <div className="flex items-center gap-3 p-3 rounded-md bg-card shadow">
        <Spinner className="h-6 w-6" />
        <span className="text-sm">Chargement…</span>
      </div>
    </div>
  );
}
