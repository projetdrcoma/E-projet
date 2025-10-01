import { useState, useEffect } from 'react';

// Simple useLocalStorage hook: stores a value under the given key and keeps it in sync
export default function useLocalStorage<T>(key: string, initialValue: T) {
  const [state, setState] = useState<T>(() => {
    try {
      if (typeof window === 'undefined') return initialValue;
      const raw = window.localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initialValue;
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    try {
      if (typeof window === 'undefined') return;
      window.localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // ignore write errors (e.g., storage disabled)
    }
  }, [key, state]);

  return [state, setState] as const;
}
