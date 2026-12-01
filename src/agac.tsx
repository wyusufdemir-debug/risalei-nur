// Nur Bahçesi: tezhipteki hayat ağacı motifi. Yedi basamak; her parça belli bir basamaktan itibaren görünür.
// Elle yerleştirilmiş kompozisyon (viewBox 0 0 200 240): saksı, gövde, kıvrık dallar, rûmî yapraklar, hatâyî çiçekler, narlar, tepede lale.
// Meyve: haftalık hedef; dipteki çiçekler: hatimde biten cüzler. Okunmayan gün ağaç solmaz.

export const STAGE_NAMES = ['Filiz', 'Fidan', 'Genç fidan', 'Ağaç', 'Gür ağaç', 'Ulu ağaç', 'Hayat ağacı'];
export const lowerTr = (x: string) => x.toLocaleLowerCase('tr');
// Küçük simge (açıklama satırları için)
export function Simge({ k, size = 30 }: { k: 'nar' | 'hatayi'; size?: number }) {
  return <svg width={size} height={size} viewBox="-12 -12 24 24" aria-hidden="true">{k === 'nar' ? <Nar x={0} y={1} s={1.1} p={PAL.light} /> : <Hatayi x={0} y={0} s={1.15} p={PAL.light} />}</svg>;
}
export const STAGE_DAYS = [0, 3, 7, 14, 21, 30, 40];
// Hedefin tutulduğu gün sayısından basamak ve kırk günlük devir
export function stageOf(goalDays: number) {
  const cycles = Math.floor(goalDays / 40), r = goalDays % 40;
  if (goalDays > 0 && r === 0) return { stage: 7, cycles: cycles - 1, inCycle: 40, next: null as number | null };
  let s = 1; for (let i = 0; i < 6; i++) if (r >= STAGE_DAYS[i]) s = i + 1;
  return { stage: s, cycles, inCycle: r, next: STAGE_DAYS[s] - r };
}

type Tone = 'light' | 'dark';
const PAL = {
  light: { gold: '#B8862F', gold2: '#E3B04B', leaf: ['#2E8A64', '#1E6A4E', '#3E9B72'], vase: '#1E6A4E', band: '#E3B04B', cream: '#F3DFA8' },
  dark: { gold: '#D9AE55', gold2: '#E3B04B', leaf: ['#5FAE87', '#3FA37C', '#8FD1B0'], vase: '#17523D', band: '#E3B04B', cream: '#F3DFA8' },
};
const mir = (d: string) => d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, x, y) => `${+(200 - +x).toFixed(1)},${y}`);

// Kıvrık dallar (sol taraf; sağ taraf aynalanır) ve göründükleri basamak
const BRANCHES: [string, number, number][] = [
  ['M100,182 C80,176 58,188 48,170 C42,156 58,146 66,156', 2, 2.2],
  ['M100,146 C82,140 60,134 56,116 C53,103 67,99 71,110', 3, 2.1],
  ['M100,112 C86,104 72,94 74,80 C76,69 89,71 88,80', 4, 1.9],
  ['M100,166 C90,161 82,153 84,145 C86,139 93,141 92,146', 5, 1.5],
  ['M100,128 C92,124 86,117 88,110 C90,105 95,107 94,111', 6, 1.4],
];
// Rûmî yapraklar: x, y, açı, ölçek, basamak (sol taraf)
const LEAVES: [number, number, number, number, number][] = [
  [78, 178, -80, 1.1, 2], [56, 184, -140, 1, 2], [80, 140, -70, 1, 3], [60, 128, -30, 0.9, 3], [86, 104, -55, 0.85, 4],
  [100, 96, -20, 0.9, 4], [70, 168, -120, 0.8, 5], [88, 156, -95, 0.7, 5], [64, 96, -10, 0.75, 6], [92, 124, -60, 0.7, 6], [44, 150, -165, 0.75, 6],
];
const FLOWERS: [number, number, number, number][] = [[60, 158, 0.95, 4], [66, 110, 0.85, 5], [88, 80, 0.5, 6], [46, 136, 0.55, 7]];
const FRUITS: [number, number, number, number][] = [[44, 192, 1, 5], [84, 82, 0.8, 6], [52, 140, 0.7, 7]];
const BASE_FL: [number, number][] = [[62, 229], [138, 229], [48, 222], [152, 222], [34, 230], [166, 230]];

function Rumi({ x, y, a, s, fill, stroke, flip }: { x: number; y: number; a: number; s: number; fill: string; stroke: string; flip?: boolean }) {
  return <path d="M0,0 C6,-4 9,-12 4,-20 C2,-14 -1,-12 -2,-16 C-6,-10 -5,-4 0,0 Z" fill={fill} stroke={stroke} strokeWidth={0.8}
    transform={`translate(${x} ${y}) rotate(${a}) scale(${flip ? -s : s} ${s})`} />;
}
export function Hatayi({ x, y, s, p }: { x: number; y: number; s: number; p: typeof PAL.light }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle r="9" fill="#E9A3B0" stroke={p.gold} strokeWidth=".8" />
      <path d="M0,-9 C3,-5 3,-2 0,0 C-3,-2 -3,-5 0,-9 Z M9,0 C5,3 2,3 0,0 C2,-3 5,-3 9,0 Z M0,9 C-3,5 -3,2 0,0 C3,2 3,5 0,9 Z M-9,0 C-5,-3 -2,-3 0,0 C-2,3 -5,3 -9,0 Z" fill="#C2506A" />
      <circle r="5.5" fill={p.cream} stroke={p.gold} strokeWidth=".6" /><circle r="2.4" fill="#1E6A4E" />
    </g>
  );
}
export function Nar({ x, y, s, p }: { x: number; y: number; s: number; p: typeof PAL.light }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-2.5,-7 L-1.5,-10 L0,-8 L1.5,-10 L2.5,-7" fill="none" stroke={p.gold} strokeWidth="1.2" strokeLinejoin="round" />
      <circle r="7" fill="#B8433A" stroke="#8A2E28" strokeWidth=".8" /><circle cx="-2.2" cy="-2" r="2" fill="#E88A7E" />
    </g>
  );
}

export function HayatAgaci({ stage, fruit = false, flowers = 0, tone = 'light', size = 200, label }: { stage: number; fruit?: boolean; flowers?: number; tone?: Tone; size?: number; label?: string }) {
  const s = Math.max(1, Math.min(7, Math.round(stage))), p = PAL[tone];
  const stemTop = s === 1 ? 172 : s === 2 ? 130 : 60;
  const stem = s === 1 ? 'M100,206 C99,194 101,184 100,172' : s === 2 ? 'M100,206 C98,182 102,160 100,130' : 'M100,206 C97,170 103,140 100,60';
  const lale = s >= 4 ? [0, 0.8, 0.9, 1, 1.15][s - 3] : 0;
  const nFl = Math.max(0, Math.min(6, flowers));
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 200 240" role="img" aria-label={label || `Hayat ağacı, ${STAGE_NAMES[s - 1]}`} className="agac">
      {s === 7 && <g transform="translate(100 54)" opacity=".55">{Array.from({ length: 16 }, (_, k) => <path key={k} d="M0,-30 C3,-24 3,-20 0,-17 C-3,-20 -3,-24 0,-30 Z" fill={p.gold2} transform={`rotate(${k * 22.5})`} />)}</g>}
      <path d={stem} fill="none" stroke={p.gold} strokeWidth={s >= 3 ? 3.5 : 2.6} strokeLinecap="round" />
      {BRANCHES.filter((b) => s >= b[1]).map(([d, , w], i) => <g key={i} fill="none" stroke={p.gold} strokeWidth={w} strokeLinecap="round"><path d={d} /><path d={mir(d)} /></g>)}
      {LEAVES.filter((l) => s >= l[4]).map(([x, y, a, sc], i) => (
        <g key={i}><Rumi x={x} y={y} a={a} s={sc} fill={p.leaf[i % 3]} stroke={p.gold} /><Rumi x={200 - x} y={y} a={-a} s={sc} fill={p.leaf[(i + 1) % 3]} stroke={p.gold} flip /></g>
      ))}
      {s <= 2 && <g><Rumi x={100} y={stemTop + 3} a={-35} s={s === 1 ? 0.8 : 0.95} fill={p.leaf[0]} stroke={p.gold} /><Rumi x={100} y={stemTop + 3} a={35} s={s === 1 ? 0.8 : 0.95} fill={p.leaf[2]} stroke={p.gold} flip /></g>}
      {FLOWERS.filter((f) => s >= f[3]).map(([x, y, sc], i) => <g key={i}><Hatayi x={x} y={y} s={sc} p={p} /><Hatayi x={200 - x} y={y} s={sc} p={p} /></g>)}
      {fruit && FRUITS.filter((f) => s >= f[3]).map(([x, y, sc], i) => <g key={i}><Nar x={x} y={y} s={sc} p={p} /><Nar x={200 - x} y={y} s={sc} p={p} /></g>)}
      {s === 3 && <path d="M100,46 C106,52 106,58 100,64 C94,58 94,52 100,46 Z" fill="#C2506A" stroke={p.gold} strokeWidth="1" />}
      {lale > 0 && (
        <g transform={`translate(100 54) scale(${lale})`}>
          <path d="M0,-22 C8,-14 10,-4 0,6 C-10,-4 -8,-14 0,-22 Z" fill="#C2506A" stroke={p.gold} strokeWidth="1" />
          <path d="M-16,-6 C-10,-12 -4,-6 0,6 C-8,2 -14,0 -16,-6 Z M16,-6 C10,-12 4,-6 0,6 C8,2 14,0 16,-6 Z" fill="#E9A3B0" stroke={p.gold} strokeWidth=".8" />
          <circle cy="-4" r="3" fill={p.cream} />
        </g>
      )}
      {BASE_FL.slice(0, nFl).map(([x, y], i) => <Hatayi key={i} x={x} y={y} s={0.6} p={p} />)}
      <path d="M76,214 C76,206 124,206 124,214 L118,232 C112,239 88,239 82,232 Z" fill={p.vase} stroke={p.gold} strokeWidth="2" />
      <path d="M80,220 L120,220" stroke={p.band} strokeWidth="2" />
      <path d="M70,214 C64,214 64,224 72,226 M130,214 C136,214 136,224 128,226" fill="none" stroke={p.gold} strokeWidth="2" />
      <path d="M86,206 L114,206" stroke={p.gold} strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
