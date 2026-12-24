import { createContext, useContext } from 'react';
import type { Meta, Role } from './api';

/** Who this phone is signed in as, for the screens that sign in and out (App.tsx holds it). */
export interface AppSession { roles: Role[]; fns: string[]; meta: Meta | null; refresh: () => Promise<void> | void; signOut: (r: Role) => Promise<void> }
export const SessionCtx = createContext<AppSession>({ roles: [], fns: [], meta: null, refresh: () => {}, signOut: async () => {} });
export const useSession = () => useContext(SessionCtx);
