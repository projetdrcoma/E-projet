import React from 'react';

export function Spinner({ className = 'h-5 w-5', label }: { className?: string; label?: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className={`animate-spin rounded-full border-2 border-muted-foreground/30 border-t-primary ${className}`} />
      {label ? <span className="text-sm text-muted-foreground">{label}</span> : null}
    </div>
  );
}

export function CenteredSpinner({ label }: { label?: string }) {
  return (
    <div className="w-full flex items-center justify-center py-8">
      <Spinner className="h-6 w-6" label={label} />
    </div>
  );
}
