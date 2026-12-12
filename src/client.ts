import { useEffect, useState } from 'react';
import type { Basket, Filters, Profile } from './domain.ts';

export type Session = { basket: Basket; profile: Profile; states: string[] };
export async function api<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/' + path, {
    signal,
    ...(body !== undefined ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error ?? 'Unable to connect. Please try again.');
  }
  return response.json() as Promise<T>;
}
export const message = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';

export function useResource<T>(path: string | null) {
  const [request, setRequest] = useState(0);
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>({ key: '' });
  const key = path + ':' + request;
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api<T>(path, undefined, controller.signal).then(data => setState({ key, data })).catch(error => {
      if (!controller.signal.aborted) setState({ key, error: message(error) });
    });
    return () => controller.abort();
  }, [key, path]);
  return { data: state.key === key ? state.data : undefined, error: state.key === key ? state.error : undefined,
    retry: () => setRequest(value => value + 1) };
}

export function searchParams(filters: Filters, extras: Record<string, string> = {}) {
  const params = new URLSearchParams(extras);
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === '') return;
    if (key === 'requirements' || key === 'preferences') {
      (value as string[]).forEach(item => params.append(key === 'requirements' ? 'req' : 'pref', item));
    } else params.set(key, String(value));
  });
  return params;
}

export function parseSearch(params: URLSearchParams): Filters {
  const max = params.get('budget');
  return {
    category: (params.get('category') || undefined) as Filters['category'],
    kind: (params.get('kind') || undefined) as Filters['kind'],
    query: params.get('query') || undefined, purpose: params.get('purpose') || undefined,
    budget: max !== null && max !== '' && Number.isFinite(Number(max)) ? Number(max) : undefined,
    sort: (params.get('sort') || 'recommended') as Filters['sort'],
    requirements: params.getAll('req'), preferences: params.getAll('pref'),
  };
}
