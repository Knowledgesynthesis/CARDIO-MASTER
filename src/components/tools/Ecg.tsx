/* eslint-disable react-refresh/only-export-components */
import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent, type ReactElement, type ReactNode } from 'react';
import { Frame, Stat } from './Frame';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Plot } from '@/components/ui/Plot';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as E from '@/lib/clinical/ecg';

/* ═══════════════════════════ shared ECG paper (exported for other domains) */

const f0 = (v: number) => (Number.isFinite(v) ? Math.round(v).toString() : '–');
const f1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '–');
const RED = 'hsl(0 70% 52%)';
const AMBER = 'hsl(38 92% 50%)';
const BLUE = 'hsl(215 75% 55%)';
const GREEN = 'hsl(150 60% 40%)';
const VIOLET = 'hsl(265 60% 58%)';

export function Chips<V extends string>({ items, onPick, label, active }: { items: { v: V; l: string }[]; onPick: (v: V) => void; label: string; active?: V }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="text-xs text-muted-foreground">{label}:</span>
      {items.map((p) => (
        <button key={p.v} type="button" onClick={() => onPick(p.v)} aria-pressed={active === p.v}
          className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition hover:border-primary hover:bg-primary/5', active === p.v && 'border-primary bg-primary/10')}>
          {p.l}
        </button>
      ))}
    </div>
  );
}

/** Red ECG grid (1 mm minor, 5 mm major) in an SVG whose user units are millimetres. */
export function EcgPaper({ w, h, children, label, minW = 0 }: { w: number; h: number; children: ReactNode; label: string; minW?: number }) {
  const raw = useId();
  const id = 'g' + raw.replace(/[^a-zA-Z0-9]/g, '');
  return (
    <div className="min-w-0 overflow-x-auto rounded-xl border bg-card">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" style={{ minWidth: minW || undefined }} role="img" aria-label={label}>
        <defs>
          <pattern id={`${id}m`} width={1} height={1} patternUnits="userSpaceOnUse">
            <path d="M1 0 L0 0 0 1" fill="none" stroke="hsl(0 70% 60% / .25)" strokeWidth={0.08} />
          </pattern>
          <pattern id={`${id}M`} width={5} height={5} patternUnits="userSpaceOnUse">
            <rect width={5} height={5} fill={`url(#${id}m)`} />
            <path d="M5 0 L0 0 0 5" fill="none" stroke="hsl(0 70% 60% / .5)" strokeWidth={0.18} />
          </pattern>
        </defs>
        <rect width={w} height={h} fill={`url(#${id}M)`} />
        {children}
      </svg>
    </div>
  );
}

/** Calibration pulse: 1 mV tall at the chosen gain, 200 ms wide at the chosen speed. */
export function CalPulse({ x, y, gain = 10, speed = 25 }: { x: number; y: number; gain?: number; speed?: number }) {
  const w = 0.2 * speed;
  return <path d={`M${x} ${y} L${x + 1} ${y} L${x + 1} ${y - gain} L${x + 1 + w} ${y - gain} L${x + 1 + w} ${y} L${x + 2 + w} ${y}`} fill="none" stroke="currentColor" strokeWidth={0.3} className="text-foreground" />;
}

const GRID_ORDER: E.Lead[][] = [['I', 'aVR', 'V1', 'V4'], ['II', 'aVL', 'V2', 'V5'], ['III', 'aVF', 'V3', 'V6']];

/** Standard 12-lead layout (4 x 2.5 s) with a 10 s rhythm strip, generated from a StripSpec. */
export function TwelveLeadView({ sp, wiring, highlight = [], gain = 10, speed = 25, rhythmLead = 'II', label = 'Generated 12-lead ECG', overlay }: {
  sp: E.StripSpec; wiring?: E.Wiring; highlight?: E.Lead[]; gain?: number; speed?: number; rhythmLead?: E.Lead; label?: string;
  overlay?: Partial<Record<E.Lead, string>>;
}) {
  const data = useMemo(() => E.twelveLead(sp, 10000, 1, 4, wiring), [sp, wiring]);
  const colMs = 2500;
  const left = 8;
  const pxMs = speed / 1000;
  const W = left + 10000 * pxMs + 2;
  const rowH = 25;
  const H = rowH * 4 + 4;
  const clip = 12 / (gain / 10);
  return (
    <EcgPaper w={W} h={H} label={label} minW={speed === 50 ? 1200 : 640}>
      {GRID_ORDER.map((row, ri) => {
        const y0 = 12.5 + ri * rowH;
        return (
          <g key={`r${ri}`}>
            <CalPulse x={0.5} y={y0} gain={gain} speed={speed} />
            {row.map((lead, ci) => {
              const t0 = ci * colMs, t1 = t0 + colMs;
              const pts = data[lead].filter(([t]) => t >= t0 && t <= t1);
              const hl = highlight.includes(lead);
              return (
                <g key={lead}>
                  {hl && <rect x={left + t0 * pxMs} y={y0 - rowH / 2} width={colMs * pxMs} height={rowH} fill="hsl(45 95% 55% / .18)" />}
                  <path d={E.tracePath(pts, { x0: left, y0, pxPerMs: pxMs, pxPerMv: gain, clipMv: clip })} fill="none" stroke="currentColor" strokeWidth={0.28} className="text-foreground" strokeLinejoin="round" />
                  <text x={left + t0 * pxMs + 1} y={y0 - rowH / 2 + 4} fontSize={3.2} fontWeight={hl ? 700 : 500} fill="currentColor" className={hl ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground'}>{lead}</text>
                  {overlay?.[lead] && <text x={left + t0 * pxMs + 1} y={y0 + rowH / 2 - 1.5} fontSize={2.6} fill={RED}>{overlay[lead]}</text>}
                  {ci > 0 && <line x1={left + t0 * pxMs} x2={left + t0 * pxMs} y1={y0 - 3} y2={y0 + 3} stroke="currentColor" strokeWidth={0.25} className="text-muted-foreground" />}
                </g>
              );
            })}
          </g>
        );
      })}
      <g>
        <CalPulse x={0.5} y={12.5 + 3 * rowH} gain={gain} speed={speed} />
        <path d={E.tracePath(data[rhythmLead], { x0: left, y0: 12.5 + 3 * rowH, pxPerMs: pxMs, pxPerMv: gain, clipMv: clip })} fill="none" stroke="currentColor" strokeWidth={0.28} className="text-foreground" />
        <text x={left + 1} y={12.5 + 3 * rowH - rowH / 2 + 4} fontSize={3.2} fill="currentColor" className="text-muted-foreground">{rhythmLead} (rhythm strip)</text>
      </g>
      <text x={W - 2} y={H - 1} fontSize={2.6} textAnchor="end" fill="currentColor" className="text-muted-foreground">{speed} mm/s · {gain} mm/mV</text>
    </EcgPaper>
  );
}

/** One lead strip on paper (exported for rhythm/coronary/peds tools). */
export function StripView({ pts, durationMs, gain = 10, speed = 25, label, heightMm = 30, marks }: {
  pts: E.Pt[]; durationMs: number; gain?: number; speed?: number; label: string; heightMm?: number; marks?: { t: number; text: string; color?: string }[];
}) {
  const left = 8, pxMs = speed / 1000;
  const W = left + durationMs * pxMs + 2;
  const y0 = heightMm * 0.6;
  return (
    <EcgPaper w={W} h={heightMm} label={label} minW={Math.min(1400, W * 3)}>
      <CalPulse x={0.5} y={y0} gain={gain} speed={speed} />
      <path d={E.tracePath(pts, { x0: left, y0, pxPerMs: pxMs, pxPerMv: gain })} fill="none" stroke="currentColor" strokeWidth={0.3} className="text-foreground" />
      {(marks ?? []).map((m, i) => (
        <text key={`${m.t}-${i}`} x={left + m.t * pxMs} y={3.5} fontSize={2.6} textAnchor="middle" fill={m.color ?? BLUE}>{m.text}</text>
      ))}
    </EcgPaper>
  );
}

/* ═══════════════════════════ 1. axis-wheel */

const CAUSES: Record<'normal' | 'LAD' | 'RAD' | 'extreme', string[]> = {
  normal: ['Normal adult axis -30 to +90 deg', 'Rightward axis is normal in infants and children (use age norms)'],
  LAD: ['Left anterior fascicular block (-45 to -90 deg, QRS < 120 ms)', 'Inferior MI (Q waves II, III, aVF)', 'LBBB, LVH, RV pacing, preexcitation', 'In children: AV septal defect (primum ASD), tricuspid atresia'],
  RAD: ['Right ventricular hypertrophy / pulmonary hypertension', 'Acute PE (right shift), lateral MI', 'Left posterior fascicular block (diagnosis of exclusion)', 'Normal in infants; check LA/RA cable reversal'],
  extreme: ['Ventricular tachycardia (northwest axis favours VT)', 'Limb cable reversal', 'Severe hyperkalemia, ventricular or paced rhythm'],
};

function Hexaxial({ angle, onAngle }: { angle: number; onAngle: (a: number) => void }) {
  const R = 80, c = 100;
  const set = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = ((e.clientX - r.left) / r.width) * 200 - c, y = ((e.clientY - r.top) / r.height) * 200 - c;
    if (Math.hypot(x, y) < 6) return;
    onAngle(Math.round(E.normAngle((Math.atan2(y, x) * 180) / Math.PI) / 5) * 5);
  };
  const key = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); onAngle(E.normAngle(angle + 5)); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); onAngle(E.normAngle(angle - 5)); }
  };
  const cat = E.axisLabel(angle).short;
  const col = cat === 'normal' ? GREEN : cat === 'LAD' ? BLUE : cat === 'RAD' ? AMBER : RED;
  const sector = (a0: number, a1: number, fill: string) => {
    const p = (a: number) => `${c + R * Math.cos((a * Math.PI) / 180)},${c + R * Math.sin((a * Math.PI) / 180)}`;
    return <path d={`M${c},${c} L${p(a0)} A${R},${R} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${p(a1)} Z`} fill={fill} />;
  };
  const tip = [c + R * Math.cos((angle * Math.PI) / 180), c + R * Math.sin((angle * Math.PI) / 180)];
  return (
    <svg viewBox="-12 -12 224 224" className="mx-auto h-auto w-full max-w-[320px] touch-none cursor-crosshair rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      role="slider" aria-label="Mean QRS axis: drag, or use arrow keys" aria-valuemin={-180} aria-valuemax={180} aria-valuenow={angle} tabIndex={0}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); set(e); }}
      onPointerMove={(e) => { if (e.buttons) set(e); }} onKeyDown={key}>
      {sector(-30, 90, 'hsl(150 60% 45% / .14)')}
      {sector(-90, -30, 'hsl(215 75% 55% / .14)')}
      {sector(90, 180, 'hsl(38 92% 50% / .16)')}
      {sector(-180, -90, 'hsl(0 70% 52% / .14)')}
      {(Object.entries(E.LEAD_ANGLE) as [string, number][]).map(([l, a]) => {
        const x = Math.cos((a * Math.PI) / 180), y = Math.sin((a * Math.PI) / 180);
        return (
          <g key={l} className="text-muted-foreground">
            <line x1={c - R * x} y1={c - R * y} x2={c + R * x} y2={c + R * y} stroke="currentColor" strokeOpacity={0.5} strokeWidth={0.8} />
            <circle cx={c + R * x} cy={c + R * y} r={2.2} fill="currentColor" />
            <text x={c + (R + 13) * x} y={c + (R + 13) * y + 3} fontSize={8.5} textAnchor="middle" fill="currentColor" fontWeight={600}>{l} {a > 0 ? `+${a}` : a}</text>
          </g>
        );
      })}
      <line x1={c} y1={c} x2={tip[0]} y2={tip[1]} stroke={col} strokeWidth={3.5} strokeLinecap="round" />
      <circle cx={tip[0]} cy={tip[1]} r={5} fill={col} />
      <text x={c} y={c + 16} textAnchor="middle" fontSize={11} fontWeight={700} fill="currentColor" className="text-foreground">{angle > 0 ? `+${angle}` : angle}°</text>
    </svg>
  );
}

function MiniQrs({ beatP, lead }: { beatP: E.BeatParams; lead: E.Lead }) {
  const pts = useMemo(() => E.beatTrace(beatP, lead, { from: -20, to: beatP.qrs + 30, dt: 2 }), [beatP, lead]);
  const net = E.measureBeat(beatP, lead).area;
  return (
    <div className="rounded-lg border p-1 text-center">
      <svg viewBox="0 0 40 40" className="h-auto w-full" aria-label={`Lead ${lead} QRS, net ${net > 0 ? 'positive' : 'negative'}`}>
        <line x1={0} x2={40} y1={20} y2={20} stroke="hsl(0 70% 60% / .4)" strokeWidth={0.4} />
        <path d={E.tracePath(pts, { x0: 4, y0: 20, pxPerMs: 32 / (beatP.qrs + 50), pxPerMv: 11, t0: -20 })} fill="none" stroke="currentColor" strokeWidth={1.2} className="text-foreground" />
      </svg>
      <div className="text-xs font-semibold">{lead}</div>
      <div className={cn('text-[10px]', Math.abs(net) < 8 ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground')}>{Math.abs(net) < 8 ? 'equiphasic' : net > 0 ? 'positive' : 'negative'}</div>
    </div>
  );
}

const LIMB: E.Lead[] = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF'];

function AxisWheel() {
  const [mode, setMode] = useState<'drag' | 'calc'>('drag');
  const [angle, setAngle] = useState(60);
  const [netI, setNetI] = useState(6);
  const [netF, setNetF] = useState(-4);
  const a = mode === 'drag' ? angle : Math.round(E.axisFromIaVF(netI, netF));
  const quick = E.axisQuick(netI, netF);
  const lab = E.axisLabel(a);
  const beatP = useMemo(() => E.makeBeat({ axis: a, septal: 0.12 }), [a]);
  const iso = useMemo(() => LIMB.reduce((best, l) => (Math.abs(E.measureBeat(beatP, l).area) < Math.abs(E.measureBeat(beatP, best).area) ? l : best), 'I' as E.Lead), [beatP]);
  const tone: Tone = lab.short === 'normal' ? 'ok' : lab.short === 'extreme' ? 'stop' : 'warn';
  return (
    <Frame id="axis-wheel" title="Hexaxial axis wheel" sub="Drag the mean QRS vector: the six limb leads redraw their QRS. Or enter the net deflections of I and aVF." src={['eg-aha-iii', 'eg-batchvarov']}>
      <Segmented value={mode} onChange={setMode} label="Mode" options={[{ v: 'drag', l: 'Drag the vector' }, { v: 'calc', l: 'From I and aVF' }]} />
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div>
          <Hexaxial angle={a} onAngle={(v) => { setMode('drag'); setAngle(v); }} />
          <p className="mt-1 text-center text-xs text-muted-foreground">Green normal · blue left · amber right · red extreme. The dot marks each lead&apos;s positive pole.</p>
        </div>
        <div className="space-y-3">
          {mode === 'calc' && (
            <div className="space-y-2 rounded-xl bg-muted/50 p-3">
              <Slider label="Net QRS in lead I (R − S)" value={netI} min={-15} max={15} step={0.5} unit=" mm" onChange={setNetI} />
              <Slider label="Net QRS in lead aVF (R − S)" value={netF} min={-15} max={15} step={0.5} unit=" mm" onChange={setNetF} />
              <p className="text-xs text-muted-foreground">Exact Einthoven angle = atan2(2·aVF/√3, I) = {f0(E.axisFromIaVF(netI, netF))}°. The quick estimate atan2(aVF, I) = {f0(quick)}° treats I and aVF as equal-gain axes; both give the same quadrant.</p>
            </div>
          )}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 md:grid-cols-3">
            {LIMB.map((l) => <MiniQrs key={l} beatP={beatP} lead={l} />)}
          </div>
          <Verdict tone={tone} title={`${a > 0 ? '+' : ''}${a}° · ${lab.label}`}>
            <p>Most equiphasic limb lead: <b>{iso}</b>. The axis lies about 90° from it, toward the perpendicular lead that is positive.</p>
            <ul className="mt-1 list-disc pl-5">{CAUSES[lab.short].map((x) => <li key={x}>{x}</li>)}</ul>
          </Verdict>
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 2. twelve-lead (showpiece) */

type Sex = 'male' | 'female';
const qtcLimit = (sex: Sex) => (sex === 'female' ? 460 : 450);

function readout(o: { rate: number; pr: number; qrs: number; qt: number; axis: number; sex: Sex; sl: number; corn: number }) {
  const rr = 60000 / o.rate;
  const q = E.qtcAll(o.qt, rr);
  const lines: { k: string; v: string; tone: Tone; why: string }[] = [];
  lines.push({ k: 'Rate', v: `${f0(o.rate)} /min (RR ${f0(rr)} ms)`, tone: o.rate > 100 || o.rate < 60 ? 'warn' : 'ok', why: o.rate > 100 ? 'Sinus tachycardia: > 100 /min' : o.rate < 60 ? 'Sinus bradycardia by the conventional < 60 /min cut-off' : '60-100 /min' });
  lines.push({ k: 'Rhythm', v: 'Sinus', tone: 'ok', why: 'Upright P before every QRS in I and II, constant PR' });
  const ax = E.axisLabel(o.axis);
  lines.push({ k: 'Axis', v: `${o.axis > 0 ? '+' : ''}${f0(o.axis)}°`, tone: ax.short === 'normal' ? 'ok' : 'warn', why: ax.label });
  lines.push({ k: 'PR', v: `${f0(o.pr)} ms`, tone: o.pr > 200 || o.pr < 120 ? 'warn' : 'ok', why: o.pr > 200 ? 'PR > 200 ms: first-degree AV block (prolonged AV conduction)' : o.pr < 120 ? 'PR < 120 ms: look for a delta wave (preexcitation) or a low atrial rhythm' : '120-200 ms' });
  lines.push({ k: 'QRS', v: `${f0(o.qrs)} ms`, tone: o.qrs >= 120 ? 'stop' : o.qrs > 110 ? 'warn' : 'ok', why: o.qrs >= 120 ? 'QRS >= 120 ms: complete BBB, IVCD, preexcitation, ventricular or paced rhythm, hyperkalemia; read the morphology' : o.qrs > 110 ? '110-119 ms: incomplete BBB or nonspecific IVCD range' : 'Narrow' });
  const qtTxt = o.qrs >= 120 ? `QT ${f0(o.qt)} ms; with a wide QRS use JT (QT − QRS = ${f0(o.qt - o.qrs)} ms)` : `QT ${f0(o.qt)} ms`;
  const best = (q.fridericia + q.framingham) / 2;
  lines.push({ k: 'QTc', v: `Bazett ${f0(q.bazett)} · Fridericia ${f0(q.fridericia)} · Framingham ${f0(q.framingham)} · Hodges ${f0(q.hodges)} ms`, tone: best > 500 ? 'stop' : best >= qtcLimit(o.sex) || best <= 390 ? 'warn' : 'ok',
    why: `${qtTxt}. Prolonged: ${o.sex === 'female' ? '>= 460 ms (women)' : '> 450 ms (men)'}; > 500 ms high torsades risk; <= 390 ms short.${o.rate > 85 ? ' Above 85 /min Bazett overcorrects: trust Fridericia or Framingham.' : ''}` });
  const lvh = o.sl >= 35 || o.corn > (o.sex === 'female' ? 20 : 28);
  lines.push({ k: 'Hypertrophy', v: `Sokolow-Lyon ${f0(o.sl)} mm · Cornell ${f0(o.corn)} mm`, tone: lvh ? 'warn' : 'ok', why: lvh ? 'LVH voltage criteria met (specific but insensitive; thin young adults often exceed Sokolow-Lyon)' : 'No LVH voltage criterion met' });
  lines.push({ k: 'ST / T', v: 'No ST deviation; T concordant with QRS', tone: 'ok', why: 'Open the 12-lead patterns tools to add ischemia and other ST-T changes' });
  return lines;
}

const PRESETS: { v: string; l: string; p: { rate: number; pr: number; qrs: number; qt: number; axis: number; amp: number } }[] = [
  { v: 'normal', l: 'Normal', p: { rate: 72, pr: 160, qrs: 90, qt: 390, axis: 60, amp: 1.3 } },
  { v: 'avb1', l: 'PR 280 ms', p: { rate: 64, pr: 280, qrs: 90, qt: 400, axis: 50, amp: 1.3 } },
  { v: 'lad', l: 'Left axis', p: { rate: 76, pr: 170, qrs: 100, qt: 390, axis: -55, amp: 1.3 } },
  { v: 'lqt', l: 'Long QT', p: { rate: 58, pr: 170, qrs: 92, qt: 540, axis: 55, amp: 1.2 } },
  { v: 'tachy', l: 'HR 140 (Bazett trap)', p: { rate: 140, pr: 130, qrs: 84, qt: 290, axis: 70, amp: 1.2 } },
  { v: 'lvh', l: 'High voltage', p: { rate: 66, pr: 170, qrs: 100, qt: 400, axis: 10, amp: 2.4 } },
];

function TwelveLead() {
  const [rate, setRate] = useState(72);
  const [pr, setPr] = useState(160);
  const [qrs, setQrs] = useState(90);
  const [qt, setQt] = useState(390);
  const [axis, setAxis] = useState(60);
  const [amp, setAmp] = useState(1.3);
  const [sex, setSex] = useState<Sex>('female');
  const [gain, setGain] = useState<'5' | '10' | '20'>('10');
  const [preset, setPreset] = useState('normal');
  const rr = 60000 / rate;
  const qtEff = Math.max(qrs + 120, Math.min(qt, rr - pr * 0.5 - 40));
  const prEff = Math.max(80, Math.min(pr, rr - qtEff + 60));
  const clipped = qtEff !== qt || prEff !== pr;
  const sp = useMemo<E.StripSpec>(() => {
    const base = E.makeBeat({ pr: prEff, qrs, qt: qtEff, axis, qrsAmp: amp, tAxis: Math.max(-10, Math.min(80, axis - 15)) });
    const ev: E.StripEvent[] = [];
    for (let t = prEff + 60; t < 10400; t += rr) ev.push({ kind: 'P', t: t - prEff }, { kind: 'V', t });
    return { base, events: ev };
  }, [prEff, qrs, qtEff, axis, amp, rr]);
  const meas = useMemo(() => {
    const m = (l: E.Lead) => E.measureBeat(sp.base, l);
    const v1 = m('V1'), v5 = m('V5'), v6 = m('V6'), avl = m('aVL'), v3 = m('V3');
    return { sl: (Math.abs(v1.s) + Math.max(v5.r, v6.r)) * 10, corn: (avl.r + Math.abs(v3.s)) * 10, ax: E.axisFromIaVF(m('I').area, m('aVF').area) };
  }, [sp]);
  const lines = readout({ rate, pr: prEff, qrs, qt: qtEff, axis: meas.ax, sex, sl: meas.sl, corn: meas.corn });
  const pick = (v: string) => {
    const p = PRESETS.find((x) => x.v === v)?.p;
    if (!p) return;
    setPreset(v); setRate(p.rate); setPr(p.pr); setQrs(p.qrs); setQt(p.qt); setAxis(p.axis); setAmp(p.amp);
  };
  const touch = <T,>(f: (v: T) => void) => (v: T) => { f(v); setPreset(''); };
  return (
    <Frame id="twelve-lead" title="12-lead ECG generator" sub="Every lead comes from one moving cardiac vector, so the 12 leads stay consistent. Change a slider and read the ECG as you would at the bedside." src={['eg-aha-iii', 'eg-aha-iv', 'eg-vandenberk', 'eg-drew']}>
      <Chips label="Preset" items={PRESETS.map((p) => ({ v: p.v, l: p.l }))} onPick={pick} active={preset} />
      <div className="mt-3">
        <TwelveLeadView sp={sp} gain={Number(gain)} label={`Generated 12-lead ECG: rate ${f0(rate)} per minute, PR ${f0(prEff)} ms, QRS ${f0(qrs)} ms, QT ${f0(qtEff)} ms, axis ${f0(meas.ax)} degrees`} />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">At 25 mm/s and 10 mm/mV: 1 small box = 1 mm = 40 ms and 0.1 mV; 1 large box = 5 mm = 200 ms and 0.5 mV. The step at the start of each row is the 1 mV calibration pulse.</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <Slider label="Heart rate" value={rate} min={30} max={180} unit=" /min" onChange={touch(setRate)} hint={`RR ${f0(rr)} ms = ${f1(rr / 40)} small boxes; rate = 1500 ÷ small boxes = 300 ÷ large boxes`} />
          <Slider label="PR interval" value={pr} min={80} max={360} step={10} unit=" ms" onChange={touch(setPr)} />
          <Slider label="QRS duration" value={qrs} min={60} max={200} step={5} unit=" ms" onChange={touch(setQrs)} />
          <Slider label="QT interval" value={qt} min={240} max={640} step={10} unit=" ms" onChange={touch(setQt)} />
          <Slider label="Frontal QRS axis" value={axis} min={-180} max={180} step={5} unit="°" onChange={touch(setAxis)} />
          <Slider label="QRS voltage (main vector)" value={amp} min={0.4} max={3} step={0.1} unit=" mV" onChange={touch(setAmp)} />
          <div className="grid grid-cols-2 gap-2">
            <Segmented value={sex} onChange={setSex} label="Sex (QTc limits)" options={[{ v: 'female', l: 'Female' }, { v: 'male', l: 'Male' }]} />
            <Segmented value={gain} onChange={setGain} label="Gain (mm/mV)" options={[{ v: '5', l: '5' }, { v: '10', l: '10' }, { v: '20', l: '20' }]} />
          </div>
          {clipped && <p className="text-xs text-amber-700 dark:text-amber-300">At this rate the cycle is too short for the chosen PR or QT, so the generator uses PR {f0(prEff)} ms and QT {f0(qtEff)} ms to end the T before the next P.</p>}
        </div>
        <div aria-live="polite" className="space-y-1.5">
          <div className="text-sm font-semibold">Structured read-out</div>
          {lines.map((l) => (
            <div key={l.k} className={cn('rounded-lg border-l-4 bg-muted/40 px-2 py-1 text-sm', l.tone === 'ok' ? 'border-emerald-500' : l.tone === 'warn' ? 'border-amber-500' : l.tone === 'stop' ? 'border-rose-500' : 'border-sky-500')}>
              <span className="font-semibold">{l.k}:</span> {l.v}
              <div className="text-xs text-muted-foreground">{l.why}</div>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 3. qtc-calc */

const FORMULAS = [
  { k: 'bazett', name: 'Bazett', eq: 'QT / √RR', col: RED, fn: E.qtcBazett },
  { k: 'fridericia', name: 'Fridericia', eq: 'QT / ∛RR', col: BLUE, fn: E.qtcFridericia },
  { k: 'framingham', name: 'Framingham', eq: 'QT + 154 × (1 − RR)', col: GREEN, fn: E.qtcFramingham },
  { k: 'hodges', name: 'Hodges', eq: 'QT + 1.75 × (HR − 60)', col: VIOLET, fn: E.qtcHodges },
] as const;

function QtcCalc() {
  const [hr, setHr] = useState(110);
  const [qt, setQt] = useState(330);
  const [sex, setSex] = useState<Sex>('male');
  const [af, setAf] = useState(false);
  const rr = 60000 / hr;
  const vals = FORMULAS.map((f) => ({ ...f, v: f.fn(qt, rr) }));
  const lim = qtcLimit(sex);
  const best = (vals[1].v + vals[2].v) / 2;
  const tone: Tone = af ? 'info' : best > 500 ? 'stop' : best >= lim || best <= 390 ? 'warn' : 'ok';
  const title = af ? 'Irregular rhythm: one QTc value is unreliable' : best > 500 ? 'QTc > 500 ms: high torsades risk' : best >= lim ? `Prolonged QTc for a ${sex === 'female' ? 'woman' : 'man'}` : best <= 390 ? 'Short QTc (<= 390 ms)' : 'Normal QTc';
  const curve = (fn: (q: number, r: number) => number) => {
    const pts: [number, number][] = [];
    for (let h = 40; h <= 160; h += 4) { const r = 60000 / h; pts.push([h, fn(410 - 154 * (1 - r / 1000), r)]); }
    return pts;
  };
  return (
    <Frame id="qtc-calc" title="QTc: four formulas, one patient" sub="Enter heart rate and measured QT. The chart follows one healthy person whose repolarization never changes, corrected four ways across heart rates." src={['eg-aha-iv', 'eg-drew', 'eg-vandenberk', 'eg-sagie']}>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Slider label="Heart rate" value={hr} min={35} max={170} unit=" /min" onChange={setHr} hint={`RR = ${f0(rr)} ms`} />
          <Slider label="Measured QT" value={qt} min={220} max={640} step={5} unit=" ms" onChange={setQt} hint="Longest QT (often II, V5 or V2-V3); T end by the tangent to the steepest downslope" />
          <div className="grid grid-cols-2 gap-2">
            <Segmented value={sex} onChange={setSex} label="Sex" options={[{ v: 'male', l: 'Male' }, { v: 'female', l: 'Female' }]} />
            <div className="pt-5"><Toggle label="Atrial fibrillation" on={af} onChange={setAf} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {vals.map((v) => <Stat key={v.k} label={`${v.name}: ${v.eq}`} value={`${f0(v.v)} ms`} tone={v.col} />)}
          </div>
          <Verdict tone={tone} title={title}>
            {af ? <p>AHA 2009 advises against rate correction when RR varies widely: average several beats, or report QT with the RR range, and prefer Fridericia.</p> : (
              <p>Fridericia/Framingham average {f0(best)} ms against a limit of {sex === 'female' ? '>= 460' : '> 450'} ms (AHA 2009). {hr > 85 ? `At ${hr} /min Bazett reads ${f0(vals[0].v - best)} ms longer: it overcorrects above about 85 per minute. ` : hr < 60 ? `At ${hr} /min Bazett undercorrects (reads short). ` : ''}{best <= 390 ? 'Short QT: look for hypercalcemia, digoxin, short QT syndrome. ' : ''}After a QT-prolonging drug, act at QTc {">"} 500 ms or a rise of 60 ms or more.</p>
            )}
          </Verdict>
        </div>
        <div>
          <Plot w={360} h={250} x={[40, 160]} y={[340, 500]} xLabel="Heart rate (/min)" yLabel="Corrected QT (ms)" xTicks={[40, 60, 80, 100, 120, 140, 160]} yTicks={[350, 390, 410, 450, 500]}
            title="QTc against heart rate for one healthy person, by formula">
            {(sx, sy) => (
              <g>
                <line x1={sx(40)} x2={sx(160)} y1={sy(lim)} y2={sy(lim)} stroke={AMBER} strokeDasharray="4 3" />
                <line x1={sx(40)} x2={sx(160)} y1={sy(500)} y2={sy(500)} stroke={RED} strokeDasharray="4 3" />
                <text x={sx(158)} y={sy(500) + 10} fontSize={9} textAnchor="end" fill={RED}>500 ms</text>
                <text x={sx(158)} y={sy(lim) - 3} fontSize={9} textAnchor="end" fill={AMBER}>{lim} ms ({sex})</text>
                {FORMULAS.map((f) => <path key={f.k} d={pathOf(curve(f.fn).map(([h, v]) => [h, Math.max(340, Math.min(500, v))] as [number, number]), sx, sy)} fill="none" stroke={f.col} strokeWidth={2} />)}
                {vals.map((v) => (Number.isFinite(v.v) && v.v >= 340 && v.v <= 500 && hr >= 40 && hr <= 160) ? <circle key={v.k} cx={sx(hr)} cy={sy(v.v)} r={4} fill={v.col} stroke="white" /> : null)}
              </g>
            )}
          </Plot>
          <div className="mt-1 flex flex-wrap gap-3 text-xs">{FORMULAS.map((f) => <span key={f.k} className="flex items-center gap-1"><span className="inline-block h-2 w-4 rounded" style={{ background: f.col }} />{f.name}</span>)}</div>
          <p className="mt-2 text-xs text-muted-foreground">Same heart, true QTc 410 ms throughout (Framingham linear QT-RR model): Bazett climbs past 450 ms at fast rates and falls at slow ones. In 6609 hospital ECGs, Fridericia and Framingham removed the rate effect best and Bazett did worst.</p>
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer font-medium">Causes of a long QT and the drugs to check</summary>
            <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground">
              <li>Drugs: quinidine, procainamide, disopyramide, sotalol, dofetilide, ibutilide; haloperidol, thioridazine, pimozide, chlorpromazine, droperidol; methadone; erythromycin, clarithromycin; pentamidine, chloroquine; arsenic trioxide.</li>
              <li>Electrolytes: hypokalemia, hypomagnesemia, hypocalcemia. Bradycardia, pauses, heart block.</li>
              <li>Host: female sex, age over 65, heart failure, MI, diuretics, hepatic impairment, more than one QT drug, rapid IV infusion, latent congenital long QT.</li>
              <li>Short QT: hypercalcemia, digoxin, short QT syndrome (QTc &lt;= 360 ms plus further criteria, ESC 2022).</li>
            </ul>
          </details>
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 4. lead-reversal */

type Swap = 'none' | 'la-ra' | 'la-ll' | 'ra-ll' | 'ra-rl' | 'la-rl' | 'll-rl' | 'v1-v2' | 'v2-v3';
const SWAPS: { v: Swap; l: string; wiring: Partial<E.Wiring>; signs: string[]; hl: E.Lead[] }[] = [
  { v: 'none', l: 'Correct', wiring: {}, signs: ['P, QRS and T upright in I and II; everything negative in aVR', 'Lead I and V6 point the same way', 'R grows from V1 to V5'], hl: [] },
  { v: 'la-ra', l: 'LA ↔ RA', wiring: { RA: 'LA', LA: 'RA' }, signs: ['Lead I inverted: negative P, QRS and T', 'aVR and aVL swap (aVR looks upright); II and III swap', 'Precordial leads stay normal, so I and V6 disagree; true dextrocardia also reverses R progression'], hl: ['I', 'aVR', 'aVL', 'V6'] },
  { v: 'la-ll', l: 'LA ↔ LL', wiring: { LA: 'LL', LL: 'LA' }, signs: ['The most subtle swap: I and II swap, III inverts, aVL and aVF swap', 'A P wave larger in I than in II is the clue', 'Can create or hide "inferior" Q waves'], hl: ['I', 'II', 'III', 'aVL', 'aVF'] },
  { v: 'ra-ll', l: 'RA ↔ LL', wiring: { RA: 'LL', LL: 'RA' }, signs: ['II inverted (negative P and QRS), aVR upright', 'I and III invert and swap', 'Mimics a low atrial or junctional rhythm'], hl: ['I', 'II', 'III', 'aVR'] },
  { v: 'ra-rl', l: 'RA ↔ RL (neutral)', wiring: { RA: 'RL' }, signs: ['Lead II almost flat: both its electrodes now sit on the legs', "Wilson's terminal shifts, so precordial leads change too"], hl: ['II'] },
  { v: 'la-rl', l: 'LA ↔ RL (neutral)', wiring: { LA: 'RL' }, signs: ['Lead III almost flat', "aVL and aVF change; Wilson's terminal shifts"], hl: ['III'] },
  { v: 'll-rl', l: 'LL ↔ RL', wiring: { LL: 'RL' }, signs: ['Practically no change: both legs carry the same potential', 'The one swap you cannot see'], hl: [] },
  { v: 'v1-v2', l: 'V1 ↔ V2', wiring: { V1: 'V2', V2: 'V1' }, signs: ['R/S pattern breaks the smooth V1 to V6 progression', 'Intervals unchanged'], hl: ['V1', 'V2'] },
  { v: 'v2-v3', l: 'V2 ↔ V3', wiring: { V2: 'V3', V3: 'V2' }, signs: ['R wave "drops" then recovers between V2 and V3', 'Unexplained poor R progression should prompt a repeat ECG with checked placement'], hl: ['V2', 'V3'] },
];
const NORMAL_SP = E.patternStrip('normal');

function LeadReversal() {
  const [swap, setSwap] = useState<Swap>('la-ra');
  const [compare, setCompare] = useState(false);
  const s = SWAPS.find((x) => x.v === swap) ?? SWAPS[0];
  const wiring = useMemo<E.Wiring>(() => ({ ...E.NORMAL_WIRING, ...s.wiring }), [s]);
  return (
    <Frame id="lead-reversal" title="Electrode reversal simulator" sub="Pick a cable swap. The heart stays the same; only the wires move. Know the tell-tale signs before you call dextrocardia, MI or a junctional rhythm." src={['eg-batchvarov', 'eg-aha-i']}>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Electrode swap">
        {SWAPS.map((x) => (
          <button key={x.v} type="button" role="radio" aria-checked={swap === x.v} onClick={() => setSwap(x.v)}
            className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition', swap === x.v ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>{x.l}</button>
        ))}
      </div>
      <div className="mt-2"><Toggle label="Show the correctly wired ECG underneath" on={compare} onChange={setCompare} /></div>
      <div className="mt-3 space-y-2">
        <div className="text-xs font-semibold text-muted-foreground">{swap === 'none' ? 'Correct wiring' : `Recorded with ${s.l}`}</div>
        <TwelveLeadView sp={NORMAL_SP} wiring={wiring} highlight={s.hl} label={`12-lead ECG with ${s.l} electrode configuration`} />
        {compare && swap !== 'none' && (<><div className="text-xs font-semibold text-muted-foreground">Correct wiring</div><TwelveLeadView sp={NORMAL_SP} label="12-lead ECG, correct wiring" /></>)}
      </div>
      <div className="mt-3">
        <Verdict tone={swap === 'none' ? 'ok' : swap === 'll-rl' ? 'info' : 'warn'} title={swap === 'none' ? 'Correct placement' : `Tell-tale signs of ${s.l}`}>
          <ul className="list-disc pl-5">{s.signs.map((x) => <li key={x}>{x}</li>)}</ul>
          {swap !== 'none' && <p className="mt-1">Fix: check the cables and repeat the ECG before acting on an axis change, new Q waves or inverted P waves. Superior misplacement of V1-V2 (2nd-3rd intercostal space) is common and mimics anterior MI.</p>}
        </Verdict>
      </div>
    </Frame>
  );
}


/* ═══════════════════════════ 5. pattern-gallery */

const GROUPS = ['All', 'Normal', 'Hypertrophy', 'Conduction', 'Ischemia', 'Mimics', 'Metabolic', 'Channel/genetic', 'Other'] as const;
const STRIP_CACHE = new Map<string, E.StripSpec>();
const stripOf = (id: E.PatternId) => {
  let s = STRIP_CACHE.get(id);
  if (!s) { s = E.patternStrip(id); STRIP_CACHE.set(id, s); }
  return s;
};

function PatternPanel({ id, show }: { id: E.PatternId; show: boolean }) {
  const pt = E.PATTERN_BY_ID[id];
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="font-semibold">{pt.name}</div>
        <div className="text-xs text-muted-foreground">{pt.group} · {pt.rate} /min</div>
      </div>
      <TwelveLeadView sp={stripOf(id)} highlight={show ? pt.leads : []} label={`Generated 12-lead ECG: ${pt.name}`} />
      {show && (
        <div className="rounded-xl bg-muted/50 p-3 text-sm" aria-live="polite">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Look at {pt.leads.join(', ')}</div>
          <ul className="mt-1 list-disc pl-5">{pt.criteria.map((c) => <li key={c}>{c}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

function PatternGallery() {
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('All');
  const [a, setA] = useState<E.PatternId>('stemi-anterior');
  const [b, setB] = useState<E.PatternId>('pericarditis');
  const [show, setShow] = useState(true);
  const [compare, setCompare] = useState(false);
  const [slot, setSlot] = useState<'a' | 'b'>('a');
  const list = E.PATTERNS.filter((p) => group === 'All' || p.group === group);
  const choose = (id: E.PatternId) => (compare && slot === 'b' ? setB(id) : setA(id));
  return (
    <Frame id="pattern-gallery" title="12-lead pattern gallery" sub={`${E.PATTERNS.length} generated 12-leads. Tap a pattern, turn on the criteria overlay to light up the diagnostic leads, or compare two side by side.`} src={['eg-udmi4', 'eg-acc-cp', 'eg-aha-iii', 'eg-jwave', 'eg-marcus']}>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Pattern group">
        {GROUPS.map((g) => (
          <button key={g} type="button" role="radio" aria-checked={group === g} onClick={() => setGroup(g)} className={cn('rounded-lg px-2 py-1 text-xs font-medium', group === g ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/70')}>{g}</button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Patterns">
        {list.map((p) => {
          const on = p.id === a || (compare && p.id === b);
          return (
            <button key={p.id} type="button" onClick={() => choose(p.id)} aria-pressed={on}
              className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition', on ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>{p.name}</button>
          );
        })}
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <Toggle label="Criteria overlay" on={show} onChange={setShow} hint="Highlights diagnostic leads" />
        <Toggle label="Compare two" on={compare} onChange={setCompare} />
        {compare && <Segmented value={slot} onChange={setSlot} label="Tap fills" options={[{ v: 'a', l: 'Top' }, { v: 'b', l: 'Bottom' }]} />}
      </div>
      <div className="mt-3 space-y-4">
        <PatternPanel id={a} show={show} />
        {compare && <PatternPanel id={b} show={show} />}
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 6. stemi-map */

type Seg = 'lm' | 'ladp' | 'ladm' | 'ladd' | 'd1' | 'om' | 'lcx' | 'rcap' | 'rcad';
const SEGS: Record<Seg, { name: string; st: E.Vec3; leads: E.Lead[]; recip: E.Lead[]; note: string }> = {
  lm: { name: 'Left main', st: E.scale(E.dir(-150, -0.45), 0.17), leads: ['aVR', 'V1'], recip: ['I', 'II', 'V4', 'V5', 'V6'], note: 'STE aVR (± V1) with ST depression in >= 6 leads. Often diffuse subendocardial ischemia rather than total occlusion: urgent angiography if ongoing ischemia.' },
  ladp: { name: 'Proximal LAD (before first diagonal)', st: E.scale(E.dir(-25, 0.85), 0.27), leads: ['V1', 'V2', 'V3', 'V4', 'I', 'aVL'], recip: ['III', 'aVF'], note: 'STE V1-V4 plus I and aVL; reciprocal depression in III/aVF marks a proximal lesion and a large territory.' },
  ladm: { name: 'Mid LAD (after first diagonal)', st: E.scale(E.dir(25, 0.9), 0.25), leads: ['V2', 'V3', 'V4', 'V5'], recip: [], note: 'STE V2-V5 without high lateral STE and without inferior reciprocal depression.' },
  ladd: { name: 'Distal "wraparound" LAD', st: E.scale(E.dir(65, 0.7), 0.22), leads: ['V3', 'V4', 'V5', 'II', 'aVF'], recip: ['aVR'], note: 'Anterior and inferior STE together: a long LAD wrapping the apex (or pericarditis: check reciprocity and PR).' },
  d1: { name: 'First diagonal', st: E.scale(E.dir(-45, 0.35), 0.22), leads: ['I', 'aVL', 'V2'], recip: ['III', 'aVF'], note: 'High lateral STE (I, aVL) with V2 and reciprocal III: the "South African flag" pattern.' },
  om: { name: 'Obtuse marginal / circumflex (lateral)', st: E.scale(E.dir(-5, -0.55), 0.2), leads: ['I', 'aVL', 'V5', 'V6'], recip: ['V1', 'V2', 'III'], note: 'Lateral STE often small; ST depression V1-V2 is the posterior reciprocal view. Circumflex occlusions are the most often missed.' },
  lcx: { name: 'Dominant circumflex (inferobasal / posterior)', st: E.scale(E.dir(70, -0.85), 0.22), leads: ['V7', 'V8', 'V9'] as unknown as E.Lead[], recip: ['V1', 'V2', 'V3'], note: 'ST depression V1-V3 with upright T: posterior STEMI. Confirm with V7-V9 (STE >= 0.5 mm; >= 1 mm in men < 40 y).' },
  rcap: { name: 'Proximal RCA (with RV branch)', st: E.scale(E.dir(112, 0.3), 0.24), leads: ['II', 'III', 'aVF', 'V1'], recip: ['I', 'aVL'], note: 'Inferior STE with III > II, reciprocal aVL, and STE in V1: RV infarction. Record V4R (STE >= 0.5 mm; >= 1 mm men < 30 y); avoid nitrates, give volume if hypotensive.' },
  rcad: { name: 'Distal RCA / posterior descending', st: E.scale(E.dir(108, -0.2), 0.22), leads: ['II', 'III', 'aVF'], recip: ['I', 'aVL', 'V2'], note: 'Inferior STE with III > II and reciprocal aVL; no V1 STE (RV spared).' },
};
const SEG_KEYS = Object.keys(SEGS) as Seg[];

function CoronaryDiagram({ sel, onPick }: { sel: Seg | null; onPick: (s: Seg) => void }) {
  const seg = (k: Seg, d: string, w = 4.5) => (
    <path key={k} d={d} fill="none" stroke={sel === k ? RED : 'currentColor'} strokeWidth={sel === k ? w + 2 : w} strokeLinecap="round" className={cn('cursor-pointer transition', sel !== k && 'text-muted-foreground hover:text-foreground')}
      role="button" tabIndex={0} aria-label={SEGS[k].name} aria-pressed={sel === k} onClick={() => onPick(k)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(k); } }} />
  );
  return (
    <svg viewBox="0 0 240 220" className="mx-auto h-auto w-full max-w-[340px]" aria-label="Coronary artery diagram: tap a segment to occlude it">
      <path d="M120 30 C 60 30 30 80 40 130 C 50 175 100 205 125 210 C 160 200 205 165 210 120 C 215 70 180 30 120 30 Z" fill="hsl(0 70% 55% / .08)" stroke="hsl(0 70% 55% / .35)" strokeWidth={1.5} />
      <text x={120} y={20} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">Anterior view (schematic)</text>
      <circle cx={118} cy={52} r={4} fill="currentColor" className="text-muted-foreground" />
      {seg('lm', 'M118 52 L132 62')}
      {seg('ladp', 'M132 62 L140 92')}
      {seg('ladm', 'M140 92 L146 135')}
      {seg('ladd', 'M146 135 Q150 175 128 205')}
      {seg('d1', 'M138 82 Q160 92 180 110', 3.5)}
      {seg('om', 'M132 62 Q170 62 192 92 L196 120', 3.5)}
      {seg('lcx', 'M196 120 Q192 150 170 168', 3.5)}
      {seg('rcap', 'M108 54 Q70 60 56 100')}
      {seg('rcad', 'M56 100 Q58 150 100 190 L120 196')}
      <text x={136} y={60} fontSize={7.5} fill="currentColor" className="text-muted-foreground">LM</text>
      <text x={150} y={112} fontSize={7.5} fill="currentColor" className="text-muted-foreground">LAD</text>
      <text x={182} y={106} fontSize={7.5} fill="currentColor" className="text-muted-foreground">D1</text>
      <text x={200} y={80} fontSize={7.5} fill="currentColor" className="text-muted-foreground">LCx/OM</text>
      <text x={30} y={95} fontSize={7.5} fill="currentColor" className="text-muted-foreground">RCA</text>
      <text x={84} y={200} fontSize={7.5} fill="currentColor" className="text-muted-foreground">PDA</text>
    </svg>
  );
}

function StemiMap() {
  const [mode, setMode] = useState<'explore' | 'quiz'>('explore');
  const [sel, setSel] = useState<Seg | null>('ladp');
  const [q, setQ] = useState(1);
  const [ans, setAns] = useState<Seg | null>(null);
  const [score, setScore] = useState({ right: 0, n: 0 });
  const quizSeg = SEG_KEYS[Math.floor(E.rng(q * 7919)() * SEG_KEYS.length)];
  const cur = mode === 'explore' ? sel : quizSeg;
  const sp = useMemo(() => {
    if (!cur) return E.patternStrip('normal');
    return E.patternStrip('normal', { st: SEGS[cur].st, tAmp: 0.55, tZ: SEGS[cur].st[2] > 0.1 ? 0.7 : 0.2, tAxis: E.normAngle((Math.atan2(SEGS[cur].st[1], SEGS[cur].st[0]) * 180) / Math.PI) }, 80);
  }, [cur]);
  const info = cur ? SEGS[cur] : null;
  const answer = (s: Seg) => { if (ans) return; setAns(s); setScore((x) => ({ right: x.right + (s === quizSeg ? 1 : 0), n: x.n + 1 })); };
  return (
    <Frame id="stemi-map" title="Culprit artery map" sub="Occlude a coronary segment and watch where ST elevation and reciprocal depression appear. Then flip to quiz mode: read the ECG, find the culprit." src={['eg-udmi4', 'eg-acc-cp']}>
      <Segmented value={mode} onChange={(m) => { setMode(m); setAns(null); }} label="Mode" options={[{ v: 'explore', l: 'Explore' }, { v: 'quiz', l: 'Quiz: find the culprit' }]} />
      <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div>
          {mode === 'explore' ? <CoronaryDiagram sel={sel} onPick={setSel} /> : (
            <div className="space-y-2">
              <div className="text-sm font-medium">Which segment is occluded?</div>
              <div className="grid gap-1.5">
                {SEG_KEYS.map((k) => (
                  <button key={k} type="button" disabled={!!ans} onClick={() => answer(k)}
                    className={cn('rounded-lg border px-2 py-1.5 text-left text-sm', ans && k === quizSeg && 'border-emerald-500 bg-emerald-500/10', ans === k && k !== quizSeg && 'border-rose-500 bg-rose-500/10', !ans && 'hover:bg-muted')}>{SEGS[k].name}</button>
                ))}
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Score {score.right}/{score.n}</span>
                <button type="button" className="rounded-lg border px-2 py-1 font-medium hover:bg-muted" onClick={() => { setQ((x) => x + 1); setAns(null); }}>Next ECG</button></div>
            </div>
          )}
        </div>
        <div className="min-w-0 space-y-2">
          <TwelveLeadView sp={sp} highlight={mode === 'explore' || ans ? (info?.leads ?? []) : []} label={mode === 'quiz' && !ans ? 'Quiz ECG: identify the culprit artery' : `12-lead ECG, occlusion of ${info?.name ?? 'none'}`} />
          {info && (mode === 'explore' || ans) && (
            <Verdict tone={mode === 'quiz' ? (ans === quizSeg ? 'ok' : 'stop') : 'warn'} title={mode === 'quiz' ? (ans === quizSeg ? `Right: ${info.name}` : `It was the ${info.name}`) : info.name}>
              <p>STE: {info.leads.join(', ')}{info.recip.length ? ` · reciprocal ST depression: ${info.recip.join(', ')}` : ''}.</p>
              <p className="mt-1">{info.note}</p>
              <p className="mt-1 text-xs">STE threshold: ≥ 1 mm in 2 contiguous leads; V2-V3 ≥ 2 mm men ≥ 40 y, ≥ 2.5 mm men &lt; 40 y, ≥ 1.5 mm women (Fourth Universal Definition).</p>
            </Verdict>
          )}
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 7. lvh-calc */

function LvhCalc() {
  const [sV1, setSV1] = useState(16);
  const [rV5, setRV5] = useState(24);
  const [rV6, setRV6] = useState(20);
  const [rAVL, setRAVL] = useState(12);
  const [sV3, setSV3] = useState(14);
  const [qrsMs, setQrsMs] = useState(100);
  const [female, setFemale] = useState(false);
  const [re, setRe] = useState({ amplitude: true, strain: 'noDig' as 'none' | 'noDig' | 'onDig', lae: true, lad: false, intrinsicoid: false });
  const sl = E.sokolowLyon(sV1, rV5, rV6);
  const cv = E.cornellVoltage(rAVL, sV3, female);
  const cp = E.cornellProduct(rAVL, sV3, qrsMs, female);
  const rs = E.romhiltEstes({ amplitude: re.amplitude, stStrain: re.strain, lae: re.lae, lad: re.lad, qrsWide: qrsMs >= 90, intrinsicoid: re.intrinsicoid });
  const k = Math.max(0.6, Math.min(3, 1.3 * (sl.mm / 21)));
  const beatP = useMemo(() => E.patternBeat(sl.mm >= 35 ? 'lvh' : 'normal', { qrsAmp: k, qrs: qrsMs }), [k, qrsMs, sl.mm]);
  const loadGen = () => {
    const m = (l: E.Lead) => E.measureBeat(beatP, l);
    setSV1(Math.round(Math.abs(m('V1').s) * 10)); setRV5(Math.round(m('V5').r * 10)); setRV6(Math.round(m('V6').r * 10)); setRAVL(Math.round(m('aVL').r * 10)); setSV3(Math.round(Math.abs(m('V3').s) * 10));
  };
  const any = sl.positive || cv.positive || cp.positive || rs.total >= 5;
  return (
    <Frame id="lvh-calc" title="LVH voltage criteria" sub="Enter voltages in mm at 10 mm/mV. Sokolow-Lyon, Cornell voltage, Cornell product and the Romhilt-Estes points update together, with generated precordial leads to measure from." src={['eg-casale', 'eg-molloy', 'eg-romhilt', 'eg-romhilt-table']}>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Slider label="S wave in V1" value={sV1} min={0} max={50} unit=" mm" onChange={setSV1} />
          <Slider label="R wave in V5" value={rV5} min={0} max={50} unit=" mm" onChange={setRV5} />
          <Slider label="R wave in V6" value={rV6} min={0} max={50} unit=" mm" onChange={setRV6} />
          <Slider label="R wave in aVL" value={rAVL} min={0} max={30} unit=" mm" onChange={setRAVL} />
          <Slider label="S wave in V3" value={sV3} min={0} max={40} unit=" mm" onChange={setSV3} />
          <Slider label="QRS duration" value={qrsMs} min={70} max={160} step={2} unit=" ms" onChange={setQrsMs} />
          <Segmented value={female ? 'f' : 'm'} onChange={(v) => setFemale(v === 'f')} label="Sex" options={[{ v: 'm', l: 'Male' }, { v: 'f', l: 'Female' }]} />
        </div>
        <div className="space-y-2" aria-live="polite">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Sokolow-Lyon (S V1 + R V5/6)" value={`${f0(sl.mm)} mm`} tone={sl.positive ? RED : undefined} />
            <Stat label={`Cornell (R aVL + S V3), limit > ${cv.limit}`} value={`${f0(cv.mm)} mm`} tone={cv.positive ? RED : undefined} />
            <Stat label={`Cornell product${female ? ' (+8 mm women)' : ''}, limit > 2440`} value={`${f0(cp.product)} mm·ms`} tone={cp.positive ? RED : undefined} />
            <Stat label="Romhilt-Estes" value={`${rs.total} / 13`} tone={rs.total >= 5 ? RED : rs.total === 4 ? AMBER : undefined} />
          </div>
          <div className="rounded-xl border p-2">
            <div className="mb-1 text-xs font-semibold text-muted-foreground">Romhilt-Estes items (≥ 5 definite, 4 probable)</div>
            <div className="grid gap-1">
              <Toggle label="Amplitude criterion (3)" on={re.amplitude} onChange={(v) => setRe({ ...re, amplitude: v })} hint="Limb R or S >= 20 mm, S V1/V2 >= 30 mm, or R V5/V6 >= 30 mm" />
              <Segmented value={re.strain} onChange={(v) => setRe({ ...re, strain: v })} label="ST-T strain" options={[{ v: 'none', l: 'None (0)' }, { v: 'noDig', l: 'No digoxin (3)' }, { v: 'onDig', l: 'On digoxin (1)' }]} />
              <Toggle label="Left atrial abnormality (3)" on={re.lae} onChange={(v) => setRe({ ...re, lae: v })} hint="Terminal P in V1 >= 1 mm deep and >= 40 ms" />
              <Toggle label="Left axis deviation (2)" on={re.lad} onChange={(v) => setRe({ ...re, lad: v })} />
              <Toggle label="Intrinsicoid deflection V5/V6 >= 50 ms (1)" on={re.intrinsicoid} onChange={(v) => setRe({ ...re, intrinsicoid: v })} />
              <div className="text-xs text-muted-foreground">QRS ≥ 90 ms (1 point) comes from the duration slider: {qrsMs >= 90 ? 'scored' : 'not scored'}.</div>
            </div>
          </div>
          <Verdict tone={any ? 'warn' : 'ok'} title={any ? 'LVH by ECG criteria' : 'No ECG LVH criterion met'}>
            <p>{rs.verdict}. ECG criteria are specific but insensitive: at autopsy Sokolow-Lyon caught 22% and Cornell voltage 42% of LVH; Cornell product reached 51% at 95% specificity. A negative ECG does not exclude LVH: echo or CMR measures mass.</p>
          </Verdict>
        </div>
      </div>
      <div className="mt-3">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold text-muted-foreground">Generated precordial and aVL complexes at this voltage</span>
          <button type="button" onClick={loadGen} className="rounded-lg border px-2 py-1 text-xs font-medium hover:bg-muted">Measure these into the sliders</button></div>
        <BeatRow beatP={beatP} leads={['aVL', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6']} />
      </div>
    </Frame>
  );
}

/** A row of single beats on paper with R/S labels (mm). */
export function BeatRow({ beatP, leads, gain = 10 }: { beatP: E.BeatParams; leads: E.Lead[]; gain?: number }) {
  const span = beatP.pr + beatP.qt + 120;
  const colW = span * 0.025 + 4;
  const W = colW * leads.length + 8, H = 70, y0 = 38;
  return (
    <EcgPaper w={W} h={H} label={`Single beats in ${leads.join(', ')}`} minW={560}>
      <CalPulse x={0.5} y={y0} gain={gain} />
      {leads.map((l, i) => {
        const x0 = 8 + i * colW;
        const pts = E.beatTrace(beatP, l, { dt: 2 });
        const m = E.measureBeat(beatP, l);
        return (
          <g key={l}>
            <path d={E.tracePath(pts, { x0: x0 + 2, y0, pxPerMs: 0.025, pxPerMv: gain, t0: -beatP.pr - 40, clipMv: 3.6 })} fill="none" stroke="currentColor" strokeWidth={0.3} className="text-foreground" />
            <text x={x0 + 2} y={5} fontSize={3.2} fontWeight={600} fill="currentColor" className="text-muted-foreground">{l}</text>
            <text x={x0 + 2} y={H - 2} fontSize={2.6} fill="currentColor" className="text-muted-foreground">R {f0(m.r * 10)} · S {f0(Math.abs(m.s) * 10)}</text>
          </g>
        );
      })}
    </EcgPaper>
  );
}

/* ═══════════════════════════ 8. sgarbossa */

type Sg = 'baseline' | 'concordant-ste' | 'concordant-std' | 'excess-discordant';
const SG: Record<Sg, { l: string; add: E.Vec3; desc: string }> = {
  baseline: { l: 'LBBB, no occlusion', add: [0, 0, 0], desc: 'Appropriate discordance: ST shifts opposite the main QRS, small relative to it.' },
  'concordant-ste': { l: 'Concordant STE (inferolateral OMI)', add: E.scale(E.dir(75, -0.35), 0.17), desc: 'ST elevation in leads whose QRS is positive (II, III, aVF, V5-V6): never part of uncomplicated LBBB.' },
  'concordant-std': { l: 'Concordant STD V1-V3 (posterior OMI)', add: E.scale(E.dir(70, -0.95), 0.16), desc: 'ST depression in V1-V3, where the QRS is negative: concordant, so ischemic.' },
  'excess-discordant': { l: 'Excessively discordant STE (anterior OMI)', add: E.scale(E.dir(-20, 0.9), 0.16), desc: 'Discordant STE in V1-V4 that is too large for the S wave in front of it: ST/S <= -0.25.' },
};

function Sgarbossa() {
  const [sc, setSc] = useState<Sg>('excess-discordant');
  const [mag, setMag] = useState(100);
  const [paced, setPaced] = useState(false);
  const add = E.scale(SG[sc].add, mag / 100);
  const base = useMemo(() => (paced ? E.makeBeat({ ...E.PACED_BEAT, qt: 440 }) : E.patternBeat('lbbb')), [paced]);
  const beatP = useMemo(() => E.makeBeat({ ...base, st: [base.st[0] + add[0], base.st[1] + add[1], base.st[2] + add[2]] }), [base, add]);
  const sp = useMemo<E.StripSpec>(() => {
    const ev: E.StripEvent[] = [];
    for (let t = 260; t < 10400; t += 60000 / 76) { ev.push({ kind: 'V', t }); if (!paced) ev.push({ kind: 'P', t: t - beatP.pr }); }
    return { base: beatP, events: ev };
  }, [beatP, paced]);
  const rows = E.LEADS.map((l) => {
    const m = E.measureBeat(beatP, l);
    const st = m.stJ * 10, r = m.r * 10, s = m.s * 10;
    const pos = r >= Math.abs(s);
    const dom = pos ? r : s;
    const concSTE = pos && st >= 1;
    const concSTD = !pos && st <= -1 && (l === 'V1' || l === 'V2' || l === 'V3');
    const discSTE = !pos && st >= 1;
    const ratio = discSTE ? E.smithRatio(st, s) : 0;
    return { l, st, dom, pos, concSTE, concSTD, discSTE, disc5: discSTE && st >= 5, ratio };
  });
  const cSTE = rows.some((x) => x.concSTE), cSTD = rows.some((x) => x.concSTD), d5 = rows.some((x) => x.disc5);
  const minRatio = Math.min(0, ...rows.filter((x) => x.discSTE).map((x) => x.ratio));
  const orig = E.sgarbossaPoints(cSTE, cSTD, d5);
  const smith = E.smithModifiedSgarbossa({ concordantSTE: cSTE, concordantSTDV1toV3: cSTD, minRatio, anyDiscordantSTE1: rows.some((x) => x.discSTE) });
  return (
    <Frame id="sgarbossa" title="Sgarbossa and Smith-modified Sgarbossa" sub="LBBB or RV-paced ECG with every lead measured. The original rule scores points; the Smith rule replaces the 5 mm cut-off with a proportional ST/S ratio." src={['eg-sgarbossa', 'eg-smith', 'eg-acc-cp', 'eg-udmi4']}>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Scenario">
        {(Object.keys(SG) as Sg[]).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={sc === k} onClick={() => setSc(k)} className={cn('rounded-full border px-2.5 py-1 text-xs font-medium', sc === k ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>{SG[k].l}</button>
        ))}
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <Slider label="Size of the ischemic ST vector" value={mag} min={0} max={200} step={10} unit="%" onChange={setMag} hint="Slide to find where each rule turns positive" />
        <div className="pt-1"><Toggle label="RV-paced rhythm instead of LBBB" on={paced} onChange={setPaced} hint="Same rules apply to RV pacing" /></div>
      </div>
      <div className="mt-3"><TwelveLeadView sp={sp} highlight={rows.filter((x) => x.concSTE || x.concSTD || x.ratio <= -0.25).map((x) => x.l)} label={`${paced ? 'Paced' : 'LBBB'} 12-lead ECG: ${SG[sc].l}`} /></div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div className="min-w-0 overflow-x-auto">
          <table className="w-full text-xs tabular-nums">
            <thead><tr className="text-left text-muted-foreground"><th className="py-1">Lead</th><th>QRS (mm)</th><th>ST at J (mm)</th><th>Finding</th><th>ST/S</th></tr></thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.l} className={cn('border-t', (x.concSTE || x.concSTD || x.ratio <= -0.25) && 'bg-rose-500/10 font-semibold')}>
                  <td className="py-0.5">{x.l}</td><td>{f1(x.dom)}</td><td>{f1(x.st)}</td>
                  <td>{x.concSTE ? 'Concordant STE' : x.concSTD ? 'Concordant STD (V1-V3)' : x.discSTE ? (x.ratio <= -0.25 ? 'Excessively discordant STE' : 'Discordant STE') : '–'}</td>
                  <td>{x.discSTE ? x.ratio.toFixed(2) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="space-y-2" aria-live="polite">
          <Verdict tone={orig.positive ? 'stop' : 'ok'} title={`Original Sgarbossa: ${orig.total} points (positive at >= 3)`}>
            <ul className="list-disc pl-5">
              <li>Concordant STE ≥ 1 mm in any lead (5): {cSTE ? 'yes' : 'no'}</li>
              <li>Concordant STD ≥ 1 mm in V1-V3 (3): {cSTD ? 'yes' : 'no'}</li>
              <li>Discordant STE ≥ 5 mm (2): {d5 ? 'yes' : 'no'}</li>
            </ul>
            <p className="mt-1">Specific (98%) but insensitive (52% in Smith's validation).</p>
          </Verdict>
          <Verdict tone={smith.positive ? 'stop' : 'ok'} title={`Smith-modified Sgarbossa: ${smith.positive ? 'POSITIVE' : 'negative'}`}>
            <p>Any one of: concordant STE ≥ 1 mm; concordant STD ≥ 1 mm in V1-V3; discordant STE ≥ 1 mm with ST/S ≤ -0.25. Most negative ratio here: {minRatio.toFixed(2)}{smith.ratioHit ? ' (meets ≤ −0.25)' : ''}.</p>
            <p className="mt-1">Sensitivity 91%, specificity 90% for angiographic occlusion. Positive = treat as STEMI equivalent: emergent reperfusion. New LBBB alone is not a STEMI equivalent.</p>
          </Verdict>
          <p className="text-xs text-muted-foreground">{SG[sc].desc}</p>
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 9. potassium-ecg */

function PotassiumEcg() {
  const [k, setK] = useState(7.2);
  const stage = E.kEcgStage(k);
  const rate = k >= 8.5 ? 46 : k >= 7.5 ? 54 : 72;
  const sp = useMemo<E.StripSpec>(() => {
    const b = E.makeBeat({ ...E.potassiumBeat(k) });
    const ev: E.StripEvent[] = [];
    for (let t = b.pr + 100; t < 6400; t += 60000 / rate) { if (b.pAmp > 0) ev.push({ kind: 'P', t: t - b.pr }); ev.push({ kind: 'V', t }); }
    return { base: b, events: ev };
  }, [k, rate]);
  const ii = useMemo(() => E.stripFromSpec(sp, 'II', 6000, 4), [sp]);
  const v2 = useMemo(() => E.stripFromSpec(sp, 'V3', 6000, 4), [sp]);
  const sev = k >= 6.5 ? 'Severe (>= 6.5 mmol/L)' : k >= 6.0 ? 'Moderate (6.0-6.4 mmol/L)' : k >= 5.5 ? 'Mild (5.5-5.9 mmol/L)' : k < 3.5 ? 'Hypokalemia (< 3.5 mmol/L)' : 'Normal';
  const tone: Tone = k >= 6.5 || k < 2.5 ? 'stop' : k >= 5.5 || k < 3.5 ? 'warn' : 'ok';
  return (
    <Frame id="potassium-ecg" title="Potassium and the ECG" sub="Slide serum potassium from 1.5 to 9 mmol/L and watch leads II and V3 change: U waves, then peaked T, long PR, lost P, wide QRS and the sine wave." src={['eg-ukka', 'eg-kdigo', 'eg-diercks']}>
      <Slider label="Serum potassium" value={k} min={1.5} max={9} step={0.1} unit=" mmol/L" onChange={setK} accent={k >= 6.5 ? RED : k < 3.5 ? BLUE : undefined} />
      <div className="mt-2 space-y-2">
        <StripView pts={ii} durationMs={6000} label={`Lead II at potassium ${k.toFixed(1)} mmol/L`} />
        <StripView pts={v2} durationMs={6000} label={`Lead V3 at potassium ${k.toFixed(1)} mmol/L`} />
        <div className="flex justify-between text-[11px] text-muted-foreground"><span>Lead II (top) · lead V3 (bottom), 25 mm/s</span><span>Teaching model: real patients vary widely</span></div>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Verdict tone={tone} title={`${stage.stage} · ${sev}`}>
          <ul className="list-disc pl-5">{stage.changes.map((c) => <li key={c}>{c}</li>)}</ul>
          <p className="mt-1">The ECG is an insensitive guide: dangerous hyperkalemia can come with a near-normal ECG, and the sequence above is often skipped.</p>
        </Verdict>
        <div className="rounded-xl border p-3 text-sm">
          <div className="font-semibold">Action cues (UK Kidney Association 2023, updated 2026)</div>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li className={cn(k >= 6.0 && 'font-semibold')}>K ≥ 6.0 mmol/L: urgent 12-lead ECG, look for changes.</li>
            <li className={cn(k >= 6.5 && 'font-semibold')}>K ≥ 6.5 mmol/L or ECG changes: continuous cardiac monitoring.</li>
            <li className={cn(k >= 6.5 && 'font-semibold')}>ECG changes: IV calcium, 30 mL 10% calcium gluconate over 10 min or 10 mL 10% calcium chloride over 5 min; repeat if changes persist.</li>
            <li className={cn(k >= 6.5 && 'font-semibold')}>Severe: insulin 10 units with 25 g glucose IV; check glucose 0-360 min. Salbutamol 10-20 mg nebulised only as an adjunct.</li>
            <li>Binders: sodium zirconium cyclosilicate (or patiromer). IV bicarbonate not routine. Dialysis if refractory.</li>
            <li className={cn(k < 3.5 && 'font-semibold')}>Low K: replace K and Mg; QU prolongation raises torsades risk.</li>
          </ul>
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 10. ecg-reader (quiz) */

const QUIZ_POOL: E.PatternId[] = ['normal', 'lvh', 'rvh', 'rbbb', 'lbbb', 'lafb', 'stemi-anterior', 'stemi-inferior', 'stemi-lateral', 'stemi-posterior', 'de-winter', 'wellens', 'pericarditis', 'early-repol', 'hyperk', 'hypok', 'brugada', 'wpw', 'pe', 'long-qt', 'avr-diffuse'];
type Step = 'rate' | 'axis' | 'intervals' | 'dx';

function quizCase(seed: number) {
  const R = E.rng(seed * 104729 + 3);
  const id = QUIZ_POOL[Math.floor(R() * QUIZ_POOL.length)];
  const pt = E.PATTERN_BY_ID[id];
  const b = E.patternBeat(id);
  const ax = E.axisFromIaVF(E.measureBeat(b, 'I').area, E.measureBeat(b, 'aVF').area);
  const axisAns = E.axisLabel(ax).short;
  const rateAns = pt.rate < 60 ? '< 60' : pt.rate > 100 ? '> 100' : '60-100';
  const qtcF = E.qtcFridericia(b.qt, 60000 / pt.rate);
  const intAns = b.pr < 120 ? 'Short PR' : b.qrs >= 120 ? 'Wide QRS' : qtcF > 460 ? 'Long QTc' : b.pr > 200 ? 'Long PR' : 'All normal';
  const others = QUIZ_POOL.filter((x) => x !== id);
  const pick: E.PatternId[] = [];
  while (pick.length < 3) { const o = others[Math.floor(R() * others.length)]; if (!pick.includes(o)) pick.push(o); }
  const dx = [...pick, id].map((x) => ({ x, r: R() })).sort((p, q) => p.r - q.r).map((x) => x.x);
  return { id, pt, b, ax, axisAns, rateAns, intAns, qtcF, dx };
}

function EcgReader() {
  const [seed, setSeed] = useState(1);
  const [step, setStep] = useState<Step>('rate');
  const [picked, setPicked] = useState<Partial<Record<Step, string>>>({});
  const [score, setScore] = useState({ right: 0, n: 0 });
  const c = useMemo(() => quizCase(seed), [seed]);
  const sp = useMemo(() => stripOf(c.id), [c.id]);
  const steps: { k: Step; q: string; opts: string[]; ans: string; why: string }[] = [
    { k: 'rate', q: 'Rate?', opts: ['< 60', '60-100', '> 100'], ans: c.rateAns, why: `RR ≈ ${f0(60000 / c.pt.rate)} ms ≈ ${f1(60000 / c.pt.rate / 200)} large boxes: 300 ÷ ${f1(60000 / c.pt.rate / 200)} ≈ ${c.pt.rate} /min.` },
    { k: 'axis', q: 'Axis?', opts: ['normal', 'LAD', 'RAD', 'extreme'], ans: c.axisAns, why: `Net QRS in I and aVF gives ${f0(c.ax)}°: ${E.axisLabel(c.ax).label}.` },
    { k: 'intervals', q: 'Which interval stands out?', opts: ['All normal', 'Short PR', 'Long PR', 'Wide QRS', 'Long QTc'], ans: c.intAns, why: `PR ${f0(c.b.pr)} ms, QRS ${f0(c.b.qrs)} ms, QT ${f0(c.b.qt)} ms (QTc Fridericia ${f0(c.qtcF)} ms). Priority when several are off: short PR, then wide QRS, then long QTc, then long PR.` },
    { k: 'dx', q: 'Diagnosis?', opts: c.dx, ans: c.id, why: c.pt.criteria.join(' · ') },
  ];
  const cur = steps.find((s) => s.k === step) ?? steps[0];
  const done = picked.dx !== undefined;
  const choose = (o: string) => {
    if (picked[cur.k] !== undefined) return;
    setPicked({ ...picked, [cur.k]: o });
    setScore((s) => ({ right: s.right + (o === cur.ans ? 1 : 0), n: s.n + 1 }));
  };
  const label = (o: string) => (cur.k === 'dx' ? E.PATTERN_BY_ID[o as E.PatternId].name : o === 'LAD' ? 'Left axis deviation' : o === 'RAD' ? 'Right axis deviation' : o === 'normal' ? 'Normal axis' : o === 'extreme' ? 'Extreme axis' : o);
  return (
    <Frame id="ecg-reader" title="Read it like a pro: systematic ECG quiz" sub="A random generated 12-lead. Work the sequence: rate, axis, intervals, then the diagnosis. Each answer explains itself." src={['eg-aha-iii', 'eg-aha-iv', 'eg-udmi4', 'eg-acc-cp']}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Case {seed} · score {score.right}/{score.n}</span>
        <button type="button" className="rounded-lg border px-2 py-1 font-medium hover:bg-muted" onClick={() => { setSeed((s) => s + 1); setStep('rate'); setPicked({}); }}>New ECG</button>
      </div>
      <div className="mt-2"><TwelveLeadView sp={sp} highlight={done ? c.pt.leads : []} label="Quiz ECG" /></div>
      <div className="mt-3 flex flex-wrap gap-1" role="tablist" aria-label="Steps">
        {steps.map((s, i) => (
          <button key={s.k} type="button" role="tab" aria-selected={step === s.k} onClick={() => setStep(s.k)}
            className={cn('rounded-lg px-2 py-1 text-xs font-medium', step === s.k ? 'bg-primary text-primary-foreground' : 'bg-muted', picked[s.k] !== undefined && step !== s.k && (picked[s.k] === s.ans ? 'ring-1 ring-emerald-500' : 'ring-1 ring-rose-500'))}>{i + 1}. {s.q}</button>
        ))}
      </div>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {cur.opts.map((o) => {
          const p = picked[cur.k];
          return (
            <button key={o} type="button" disabled={p !== undefined} onClick={() => choose(o)}
              className={cn('rounded-lg border px-3 py-2 text-left text-sm', p !== undefined && o === cur.ans && 'border-emerald-500 bg-emerald-500/10', p === o && o !== cur.ans && 'border-rose-500 bg-rose-500/10', p === undefined && 'hover:bg-muted')}>{label(o)}</button>
          );
        })}
      </div>
      {picked[cur.k] !== undefined && (
        <div className="mt-2" aria-live="polite">
          <Verdict tone={picked[cur.k] === cur.ans ? 'ok' : 'stop'} title={picked[cur.k] === cur.ans ? 'Correct' : `Answer: ${label(cur.ans)}`}>
            <p>{cur.why}</p>
            {cur.k !== 'dx' && <button type="button" className="mt-2 rounded-lg border px-2 py-1 text-xs font-medium hover:bg-muted" onClick={() => setStep(steps[steps.findIndex((s) => s.k === cur.k) + 1].k)}>Next step</button>}
          </Verdict>
        </div>
      )}
    </Frame>
  );
}

export { AxisWheel, TwelveLead, QtcCalc, LeadReversal, PatternGallery, StemiMap, LvhCalc, Sgarbossa, PotassiumEcg, EcgReader };

/* ═══════════════════════════ registry (keys must match topic tool lists) */
export const TOOLS_ECG: Record<string, () => ReactElement> = {
  'axis-wheel': () => <AxisWheel />,
  'twelve-lead': () => <TwelveLead />,
  'qtc-calc': () => <QtcCalc />,
  'lead-reversal': () => <LeadReversal />,
  'pattern-gallery': () => <PatternGallery />,
  'stemi-map': () => <StemiMap />,
  'lvh-calc': () => <LvhCalc />,
  'sgarbossa': () => <Sgarbossa />,
  'potassium-ecg': () => <PotassiumEcg />,
  'ecg-reader': () => <EcgReader />,
};
