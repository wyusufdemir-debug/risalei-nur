import { createContext, useContext } from 'react';

export type AddPreset = { book_id?: string | null; section_id?: string | null; back?: number } | null;
export type AppState = {
  mem: any;
  uid: string;
  reloadMem: () => Promise<void>;
  openAdd: (p?: AddPreset) => void;
  bump: number;
  refresh: () => void;
  mode: 'talebe' | 'yonetim';
  setMode: (m: 'talebe' | 'yonetim') => void;
  online: boolean;
  queued: number;
  syncNow: () => Promise<void>;
  isBaskan: boolean;
  isLead: boolean;
  isEtkinlik: boolean; // grup yöneticisi ya da etkinlik sorumlusu: kamp, etkinlik, anket yönetimi
};
export const AppCtx = createContext<AppState>(null as any);
export const useApp = () => useContext(AppCtx);
