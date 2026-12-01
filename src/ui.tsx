import { useEffect, useState, createContext, useContext, ReactNode } from 'react';
import { LuChevronLeft, LuX, LuMoon, LuSun } from 'react-icons/lu';
import { store } from './lib';

// ---------- Görünüm: tema ve yazı boyutu (cihazda saklanır) ----------
export const FONTS: [string, string][] = [['0.9', 'Küçük'], ['1', 'Normal'], ['1.12', 'Büyük'], ['1.25', 'Çok büyük']];
export function applyLook() {
  const t = store.get('nt_theme') || 'system';
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  const f = Number(store.get('nt_font')) || 1;
  root.style.fontSize = 15 * f + 'px'; // 1 Aralık: sıkı düzen (eskiden 16)
  root.dataset.font = f < 1 ? 'kucuk' : 'normal';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0E1713' : '#F3F5F1');
  window.dispatchEvent(new Event('nt-look'));
}
export function setLook(p: { theme?: string; font?: string }) {
  if (p.theme) store.set('nt_theme', p.theme);
  if (p.font) store.set('nt_font', Number(p.font));
  applyLook();
}
export function useLook() {
  const [, setN] = useState(0);
  useEffect(() => { const f = () => setN((n) => n + 1); window.addEventListener('nt-look', f); return () => window.removeEventListener('nt-look', f); }, []);
  return { theme: String(store.get('nt_theme') || 'system'), font: String(store.get('nt_font') || '1'), dark: document.documentElement.dataset.theme === 'dark' };
}
// Sağ üstte tek dokunuşla koyu/açık mod
export function LookBtn() {
  const { dark } = useLook();
  return (
    <button className="icon-btn look-btn" aria-label={dark ? 'Açık moda geç' : 'Koyu moda geç'} title={dark ? 'Açık mod' : 'Koyu mod'}
      onClick={() => setLook({ theme: dark ? 'light' : 'dark' })}>{dark ? <LuSun size={18} /> : <LuMoon size={18} />}</button>
  );
}

// ---------- Yönlendirme (hash) ----------
export function useRoute() {
  const [path, setPath] = useState(() => location.hash.replace(/^#/, '') || '/');
  useEffect(() => {
    const f = () => setPath(location.hash.replace(/^#/, '') || '/');
    window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f);
  }, []);
  return path;
}
export const go = (p: string) => { if (location.hash !== '#' + p) location.hash = p; window.scrollTo(0, 0); };
export const back = (fallback: string) => { if (history.length > 1) history.back(); else go(fallback); };

// ---------- Bildirim (toast) ----------
type Toast = { text: string; action?: { label: string; run: () => void }; ms?: number } | null;
const ToastCtx = createContext<(t: Toast) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastHost({ children }: { children: ReactNode }) {
  const [t, setT] = useState<Toast>(null);
  useEffect(() => { if (!t) return; const id = setTimeout(() => setT(null), t.ms || 3500); return () => clearTimeout(id); }, [t]);
  return (
    <ToastCtx.Provider value={setT}>
      {children}
      {t && (
        <div className="toast" role="status">
          <span>{t.text}</span>
          {t.action && <button className="toast-act" onClick={() => { t.action!.run(); setT(null); }}>{t.action.label}</button>}
        </div>
      )}
    </ToastCtx.Provider>
  );
}

// ---------- Parçalar ----------
export function Header({ title, sub, onBack, right }: { title: string; sub?: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <header className="hdr">
      {onBack && <button className="icon-btn" aria-label="Geri" onClick={onBack}><LuChevronLeft size={20} /></button>}
      <div className="hdr-t"><h1>{title}</h1>{sub && <span className="muted">{sub}</span>}</div>
      {right}
      <LookBtn />
    </header>
  );
}

// Sekiz köşeli yıldız (Mihrab ve geometri tasarım dili): ilerleme, süs ve düğmelerde
export const STAR = '60,6 75.8,21.8 98.2,21.8 98.2,44.2 114,60 98.2,75.8 98.2,98.2 75.8,98.2 60,114 44.2,98.2 21.8,98.2 21.8,75.8 6,60 21.8,44.2 21.8,21.8 44.2,21.8';
export function Star({ size = 14, fill = 'var(--gold)', stroke, sw = 8, className }: { size?: number; fill?: string; stroke?: string; sw?: number; className?: string }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true"><polygon points={STAR} fill={fill} stroke={stroke || 'none'} strokeWidth={sw} strokeLinejoin="round" /></svg>;
}
// Süslü ayraç: çizgi · yıldız · (yazı) · yıldız · çizgi
export function Orn({ label, className }: { label?: string; className?: string }) {
  return <div className={'orn' + (className ? ' ' + className : '')} aria-hidden={label ? undefined : true}><i /><Star size={12} />{label && <><span>{label}</span><Star size={12} /></>}<i /></div>;
}
// İlerleme: halka yerine sekiz köşeli yıldızın kenarı boyunca dolar
export function Ring({ value, max, size = 92, stroke = 9, label, sub, light }: { value: number; max: number; size?: number; stroke?: number; label?: string; sub?: string; light?: boolean }) {
  const p = max > 0 ? Math.min(1, value / max) : 0, w = (stroke * 120) / size;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
        <polygon points={STAR} fill={light ? 'rgba(0,0,0,.14)' : 'var(--card)'} stroke={light ? 'rgba(255,255,255,.22)' : 'var(--line)'} strokeWidth={w} strokeLinejoin="round" />
        {p > 0 && <polygon points={STAR} fill="none" stroke={light ? 'var(--gold)' : 'var(--green)'} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" pathLength={100} strokeDasharray={`${p * 100} 100`} />}
      </svg>
      <div className="ring-in">{label && <b>{label}</b>}{sub && <small>{sub}</small>}</div>
    </div>
  );
}
// Ana sayfa sekmesi için mihrap simgesi
export function MihrabIcon({ size = 22 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 21V11a8 8 0 0 1 16 0v10Z" /><path d="M9.5 21v-5a2.5 2.5 0 0 1 5 0v5" /><path d="M12 3V1.5" /></svg>;
}

export function Bars({ values, target, labels, todayIdx, height = 56, light }: { values: number[]; target?: number; labels?: string[]; todayIdx?: number; height?: number; light?: boolean }) {
  const max = Math.max(1, target || 0, ...values) * 1.1;
  return (
    <div className={'bars' + (light ? ' light' : '')} style={{ height: height + (labels ? 18 : 0) }} aria-hidden="true">
      {target ? <div className="bars-target" style={{ bottom: (labels ? 18 : 0) + (target / max) * height }} /> : null}
      {values.map((v, i) => (
        <div className="bar-col" key={i}>
          <div className={'bar' + (todayIdx === i ? ' today' : '') + (target && v >= target ? ' full' : '')} style={{ height: Math.max(v > 0 ? 4 : 2, (v / max) * height) }} />
          {labels && <span className={todayIdx === i ? 'b' : ''}>{labels[i]}</span>}
        </div>
      ))}
    </div>
  );
}

export function Progress({ pct, tone }: { pct: number; tone?: string }) {
  return <div className="prog"><div style={{ width: Math.min(100, Math.max(0, pct)) + '%', background: tone }} /></div>;
}

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return <div className="empty"><b>{title}</b>{text && <p>{text}</p>}{action}</div>;
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', f); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', f); document.body.style.overflow = ''; };
  }, [open]);
  if (!open) return null;
  return (
    <div className="sheet-wrap" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-h"><h2>{title}</h2><button className="icon-btn" aria-label="Kapat" onClick={onClose}><LuX size={18} /></button></div>
        {children}
      </div>
    </div>
  );
}

export function Stepper({ value, set, step = 1, min = 1, max = 500, unit }: { value: number; set: (n: number) => void; step?: number; min?: number; max?: number; unit?: string }) {
  return (
    <div className="stepper">
      <button aria-label="Azalt" onClick={() => set(Math.max(min, value - step))}>−</button>
      <span><b>{value}</b>{unit && <small> {unit}</small>}</span>
      <button aria-label="Artır" onClick={() => set(Math.min(max, value + step))}>+</button>
    </div>
  );
}

export function Seg<T extends string>({ items, value, set, label }: { items: [T, string][]; value: T; set: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {items.map(([k, l]) => <button key={k} aria-pressed={value === k} className={value === k ? 'on' : ''} onClick={() => set(k)}>{l}</button>)}
    </div>
  );
}

export function Spinner() { return <div className="spin" aria-label="Yükleniyor" />; }

export function useAsync<T>(fn: () => Promise<T>, deps: any[] = []) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true; setState((s) => ({ ...s, loading: true }));
    fn().then((d) => alive && setState({ data: d, error: null, loading: false }))
      .catch((e) => alive && setState({ data: null, error: e.message || String(e), loading: false }));
    return () => { alive = false; };
  }, [...deps, n]);
  return { ...state, reload: () => setN((x) => x + 1) };
}

export function Loading({ error, retry }: { error?: string | null; retry?: () => void }) {
  if (error) return <div className="empty"><b>Yüklenemedi</b><p>{error}</p>{retry && <button className="btn" onClick={retry}>Tekrar dene</button>}</div>;
  return <div className="center-pad"><Spinner /></div>;
}
