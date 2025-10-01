import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Convert snake_case string to camelCase
export const toCamel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

// Recursively convert object keys from snake_case to camelCase
export function camelizeKeys<T>(input: any): T {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) return input.map((v) => camelizeKeys(v)) as any;
  if (typeof input === 'object') {
    const out: any = {};
    Object.entries(input).forEach(([k, v]) => {
      const key = toCamel(k);
      out[key] = camelizeKeys(v);
    });
    return out as T;
  }
  return input as T;
}
