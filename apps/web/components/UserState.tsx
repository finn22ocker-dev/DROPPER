'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '@/lib/client';

interface State { signedIn: boolean; favorites: string[]; follows: string[]; reminders: string[]; loaded: boolean }
type Kind = 'favorites' | 'follows' | 'reminders';
const Ctx = createContext<{ state: State; toggle: (kind: Kind, id: string) => Promise<void> } | null>(null);
const PATHS: Record<Kind, string> = { favorites: '/me/favorites/', follows: '/me/follows/', reminders: '/me/reminders/' };

export function UserStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ signedIn: false, favorites: [], follows: [], reminders: [], loaded: false });
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    api<Omit<State, 'loaded'>>('/me/state').then((s) => setState({ ...s, loaded: true })).catch(() => setState((p) => ({ ...p, loaded: true })));
  }, []);
  const toggle = useCallback(async (kind: Kind, id: string) => {
    if (!state.signedIn) { router.push(`/login?next=${encodeURIComponent(pathname)}`); return; }
    const on = !state[kind].includes(id);
    setState((p) => ({ ...p, [kind]: on ? [...p[kind], id] : p[kind].filter((x) => x !== id) })); // optimistisch
    try {
      await api(`${PATHS[kind]}${id}`, { method: on ? 'PUT' : 'DELETE', body: on ? JSON.stringify({}) : undefined });
    } catch {
      setState((p) => ({ ...p, [kind]: on ? p[kind].filter((x) => x !== id) : [...p[kind], id] }));
    }
  }, [state, router, pathname]);
  return <Ctx.Provider value={{ state, toggle }}>{children}</Ctx.Provider>;
}

export function useUserState() {
  const c = useContext(Ctx);
  if (!c) throw new Error('UserStateProvider fehlt');
  return c;
}
