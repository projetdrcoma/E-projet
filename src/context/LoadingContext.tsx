import React from 'react';

type LoadingCtx = {
  routeLoading: boolean;
  setRouteLoading: (v: boolean) => void;
};

const Ctx = React.createContext<LoadingCtx | undefined>(undefined);

export function LoadingProvider({ children }: { children: React.ReactNode }) {
  const [routeLoading, setRouteLoading] = React.useState(false);
  const value = React.useMemo(() => ({ routeLoading, setRouteLoading }), [routeLoading]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLoading() {
  const ctx = React.useContext(Ctx);
  if (!ctx) throw new Error('useLoading must be used within LoadingProvider');
  return ctx;
}
