/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Order, Sorter } from './Kit';
import { Slider, Toggle, Verdict, type Tone } from '@/components/ui/Controls';
import { Plot } from '@/components/ui/Plot';
import { Button } from '@/components/ui/Button';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as P from '@/lib/clinical/physio';

/* ───────────────────────── shared bits */

const f0 = (v: number) => (Number.isFinite(v) ? Math.round(v).toString() : '–');
const f1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '–');
const f2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '–');
const RED = 'hsl(0 70% 52%)';
const BLUE = 'hsl(215 75% 55%)';
const GREEN = 'hsl(150 60% 40%)';
const VIOLET = 'hsl(265 60% 58%)';
const AMBER = 'hsl(38 92% 50%)';

function Chips<V extends string>({ items, onPick, label, active }: { items: { v: V; l: string }[]; onPick: (v: V) => void; label: string; active?: V }) {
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

const prefersReduced = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Animation clock (s): rAF loop that stops on unmount, pauses while the tab is hidden, starts paused under reduced motion. */
function useClock(period: number, speed: number) {
  const [playing, setPlaying] = useState(() => !prefersReduced());
  const [t, setT] = useState(0);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!playing || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;
    let raf = 0;
    const step = (now: number) => {
      if (document.hidden) { last.current = null; raf = requestAnimationFrame(step); return; }
      if (last.current !== null) {
        const d = Math.min(0.1, (now - last.current) / 1000) * speed;
        setT((x) => (period > 0 ? (x + d) % period : 0));
      }
      last.current = now;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); last.current = null; };
  }, [playing, period, speed]);
  const safeT = Number.isFinite(t) ? Math.min(Math.max(0, t), Math.max(0, period - 1e-6)) : 0;
  return { t: safeT, setT, playing, setPlaying };
}

function PlayButton({ playing, onToggle }: { playing: boolean; onToggle: () => void }) {
  return (
    <Button variant="outline" onClick={onToggle} aria-label={playing ? 'Pause animation' : 'Play animation'}>
      {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />} {playing ? 'Pause' : 'Play'}
    </Button>
  );
}

/** Downsample paired series to polyline points. */
function series(t: number[], y: number[], offset = 0, maxPts = 400): [number, number][] {
  const step = Math.max(1, Math.floor(t.length / maxPts));
  const out: [number, number][] = [];
  for (let i = 0; i < t.length; i += step) out.push([t[i] + offset, y[i]]);
  if (t.length) out.push([t[t.length - 1] + offset, y[y.length - 1]]);
  return out;
}

/** Lesion implied by model inputs. */
function modelLesion(m: P.ModelIn): 'as' | 'mr' | 'ar' | 'ms' | 'none' {
  if (m.ava < 1.5) return 'as';
  if (m.mrEro > 0.05) return 'mr';
  if (m.arEro > 0.05) return 'ar';
  if (m.mva < 2) return 'ms';
  return 'none';
}

/* ───────────────────────── 1. Wiggers diagram (showpiece) */

const PHASE_HUE: Record<P.PhaseKey, number> = { atrial: 150, ivc: 0, rapidEj: 25, reducedEj: 45, ivr: 265, rapidFill: 200, diastasis: 215 };
const PHASE_WHY: Record<P.PhaseKey, string> = {
  atrial: 'P wave, then atrial contraction tops up the ventricle (the a wave): about a fifth of filling in a young heart, more when the ventricle is stiff. Mitral open, aortic closed.',
  ivc: 'After the QRS, LV pressure rises above LA pressure and shuts the mitral valve (S1). Both valves closed: pressure climbs at constant volume until it exceeds aortic pressure.',
  rapidEj: 'LV pressure exceeds aortic pressure: the aortic valve opens and most of the stroke volume leaves fast. Mitral closed, aortic open; aortic pressure rises to its peak.',
  reducedEj: 'Ejection slows as the ventricle starts to relax (T wave); LV pressure falls just below aortic pressure while momentum keeps blood moving.',
  ivr: 'The aortic valve shuts (A2, the incisura on the aortic trace). Both valves closed: LV pressure falls at constant volume (end-systolic volume) until it drops below LA pressure.',
  rapidFill: 'The mitral valve opens (silent, or an opening snap in MS): stored LA blood rushes in, pulled by LV relaxation and pushed by LA pressure (the y descent). An S3 sits at the end of this phase.',
  diastasis: 'Pressures equalise and filling slows to a trickle. Tachycardia removes this phase first.',
};

type WigPreset = 'normal' | 'as' | 'mr' | 'ar' | 'tachy' | 'ms' | 'af';
function Wiggers() {
  const [m, setM] = useState<P.ModelIn>(P.NORMAL);
  const [preset, setPreset] = useState<WigPreset>('normal');
  const [slow, setSlow] = useState(true);
  const o = useMemo(() => P.simulate(m), [m]);
  const T = o.T;
  const span = 2 * T;
  const clock = useClock(span, slow ? 0.25 : 1);
  const tc = clock.t;
  const tb = tc % T;
  const beat = Math.floor(tc / T);
  const phase = P.phaseAt(o, tb);
  const valves = P.valvesAt(o, tb);
  const lesion = modelLesion(m);
  const s3 = o.lvedp >= 18 && o.ef < 50;
  const s4 = m.atrialKick && m.edpK >= 0.035;
  const e = o.events;
  const pick = (k: WigPreset) => { setPreset(k); setM({ ...P.NORMAL, ...P.MODEL_PRESETS[k].p }); };
  const set = (k: keyof P.ModelIn) => (v: number) => { setM((x) => ({ ...x, [k]: v })); setPreset('normal'); };
  const W = 640, L = 46, R = 10;
  const xs = (t: number) => L + (t / span) * (W - L - R);
  const pMax = Math.max(140, Math.ceil((Math.max(o.lvsp, o.sbp) + 15) / 20) * 20);
  const pan = { p: [12, 222], v: [240, 320], e: [336, 386], s: [400, 446], vb: [456, 490] };
  const yP = (p: number) => pan.p[1] - (Math.min(p, pMax) / pMax) * (pan.p[1] - pan.p[0]);
  const vMin = Math.max(0, Math.floor((o.esv - 15) / 10) * 10), vMax = Math.ceil((o.edv + 15) / 10) * 10;
  const yV = (v: number) => pan.v[1] - ((v - vMin) / Math.max(1, vMax - vMin)) * (pan.v[1] - pan.v[0]);
  const yE = (mv: number) => (pan.e[0] + pan.e[1]) / 2 + 6 - mv * 22;
  const ySm = (pan.s[0] + pan.s[1]) / 2;
  const both = (arr: number[]) => [...series(o.t, arr, 0, 300), ...series(o.t, arr, T, 300)];
  const d = (pts: [number, number][], yf: (v: number) => number) => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${xs(a).toFixed(1)},${yf(b).toFixed(1)}`).join(' ');
  const bands: { a: number; b: number; k: P.PhaseKey; beat: number }[] = [];
  for (let k = 0; k < 2; k++) {
    const off = k * T;
    const cuts: [number, number, P.PhaseKey][] = [
      [0, e.mvClose, 'atrial'], [e.mvClose, e.avOpen, 'ivc'], [e.avOpen, e.tPeakAo, 'rapidEj'], [e.tPeakAo, e.avClose, 'reducedEj'],
      [e.avClose, e.mvOpen, 'ivr'], [e.mvOpen, e.rfEnd, 'rapidFill'], [e.rfEnd, e.atrialStart, 'diastasis'], [e.atrialStart, T, 'atrial'],
    ];
    for (const [a, b, ph] of cuts) if (b > a) bands.push({ a: a + off, b: b + off, k: ph, beat: k });
  }
  const sounds: { name: string; t: number }[] = [{ name: 'S1', t: e.mvClose }, { name: 'S2', t: e.avClose }];
  if (lesion === 'ms') sounds.push({ name: 'OS', t: e.mvOpen });
  if (s3) sounds.push({ name: 'S3', t: e.rfEnd });
  if (s4) sounds.push({ name: 'S4', t: Math.min(T - 0.02, e.atrialStart + 0.09) });
  const rng = useMemo(() => { const r = P.mulberry(5); return Array.from({ length: 701 }, () => r() * 2 - 1); }, []);
  const pcgPath = useMemo(() => {
    const murmur = (x: number) => {
      if (lesion === 'as') return x > e.avOpen && x < e.avClose ? Math.sin((Math.PI * (x - e.avOpen)) / Math.max(0.01, e.avClose - e.avOpen)) ** 1.5 : 0;
      if (lesion === 'mr') return x > e.mvClose && x < e.mvOpen ? 0.7 : 0;
      if (lesion === 'ar') return x > e.avClose ? 0.8 * Math.max(0, 1 - (x - e.avClose) / (0.75 * (T - e.avClose))) : 0;
      if (lesion === 'ms') return x > e.mvOpen + 0.01 ? Math.max(0.5 * Math.max(0, 1 - (x - e.mvOpen) / (0.5 * (T - e.mvOpen))), m.atrialKick && x > e.atrialStart ? 0.8 : 0.12) : 0;
      return 0;
    };
    const pts: string[] = [];
    const n = 700;
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * span;
      const x = t % T;
      let amp = murmur(x) * 0.5 * rng[i];
      for (const s of sounds) { const dt = x - s.t; if (dt >= 0 && dt < 0.04) amp += (s.name === 'S3' || s.name === 'S4' ? 0.6 : 1) * Math.sin(dt * 2 * Math.PI * 60) * Math.exp(-dt / 0.012); }
      pts.push(`${i ? 'L' : 'M'}${xs(t).toFixed(1)},${(ySm - amp * 18).toFixed(1)}`);
    }
    return pts.join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o, lesion, s3, s4, span, rng]);
  const ecgPath = useMemo(() => d(Array.from({ length: 501 }, (_, i) => { const t = (i / 500) * span; return [t, P.ecgAt(t, T, { p: m.atrialKick })] as [number, number]; }), yE),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [span, T, m.atrialKick]);
  const read = { lv: P.sampleAt(o, o.plv, tb), ao: P.sampleAt(o, o.pao, tb), la: P.sampleAt(o, o.pla, tb), v: P.sampleAt(o, o.vlv, tb) };
  const evLines = [{ t: e.mvClose, l: 'MC' }, { t: e.avOpen, l: 'AO' }, { t: e.avClose, l: 'AC' }, { t: e.mvOpen, l: 'MO' }];
  const tickStep = span > 2 ? 0.4 : 0.2;
  return (
    <Frame id="wiggers" title="Wiggers diagram, generated" sub="A time-varying elastance model of the left heart. Every trace, valve event and heart sound is computed from the same beat. Scrub or play to walk the cycle." src={['ph-walley', 'ph-mitchell', 'ph-burkhoff']}>
      <Chips label="Preset" active={preset} onPick={pick} items={[
        { v: 'normal', l: 'Normal' }, { v: 'as', l: 'Aortic stenosis' }, { v: 'mr', l: 'Acute MR' }, { v: 'ar', l: 'Aortic regurgitation' }, { v: 'ms', l: 'Mitral stenosis' }, { v: 'tachy', l: 'Tachycardia 150' }, { v: 'af', l: 'AF' },
      ]} />
      <div className="mt-3 min-w-0 overflow-x-auto">
        <svg viewBox={`0 0 ${W} 504`} className="h-auto w-full min-w-[520px]" role="img" aria-label="Wiggers diagram: aortic, LV and LA pressures, LV volume, ECG, phonocardiogram and valve states over two beats">
          {bands.map((b, i) => (
            <rect key={`band${i}`} x={xs(b.a)} y={pan.p[0]} width={Math.max(0, xs(b.b) - xs(b.a))} height={pan.vb[1] - pan.p[0]} fill={`hsl(${PHASE_HUE[b.k]} 70% 50% / ${b.k === phase && b.beat === beat ? 0.17 : 0.05})`} />
          ))}
          <g className="text-muted-foreground" fontSize={9}>
            {[0, 40, 80, 120, 160, 200, 240].filter((v) => v <= pMax).map((v) => (
              <g key={`pt${v}`}><line x1={L} x2={W - R} y1={yP(v)} y2={yP(v)} stroke="currentColor" strokeOpacity={0.12} /><text x={L - 4} y={yP(v) + 3} textAnchor="end" fill="currentColor">{v}</text></g>
            ))}
            <text x={10} y={(pan.p[0] + pan.p[1]) / 2} transform={`rotate(-90 10 ${(pan.p[0] + pan.p[1]) / 2})`} textAnchor="middle" fill="currentColor">Pressure (mmHg)</text>
            <text x={10} y={(pan.v[0] + pan.v[1]) / 2} transform={`rotate(-90 10 ${(pan.v[0] + pan.v[1]) / 2})`} textAnchor="middle" fill="currentColor">LV vol (mL)</text>
            <text x={L - 4} y={yV(vMax) + 3} textAnchor="end" fill="currentColor">{vMax}</text>
            <text x={L - 4} y={yV(vMin) + 3} textAnchor="end" fill="currentColor">{vMin}</text>
            <text x={L - 4} y={yE(0)} textAnchor="end" fill="currentColor">ECG</text>
            <text x={L - 4} y={ySm + 3} textAnchor="end" fill="currentColor">PCG</text>
            <text x={L - 4} y={pan.vb[0] + 10} textAnchor="end" fill="currentColor">Mitral</text>
            <text x={L - 4} y={pan.vb[0] + 28} textAnchor="end" fill="currentColor">Aortic</text>
            {Array.from({ length: Math.floor(span / tickStep) + 1 }, (_, i) => i * tickStep).map((v) => (
              <text key={`tx${v.toFixed(1)}`} x={xs(v)} y={502} textAnchor="middle" fill="currentColor">{v.toFixed(1)} s</text>
            ))}
          </g>
          {[0, 1].map((k) => evLines.map((ev) => (
            <g key={`ev${k}${ev.l}`} className="text-muted-foreground">
              <line x1={xs(ev.t + k * T)} x2={xs(ev.t + k * T)} y1={pan.p[0]} y2={pan.vb[1]} stroke="currentColor" strokeOpacity={0.35} strokeDasharray="2 3" />
              <text x={xs(ev.t + k * T) + 2} y={pan.p[0] + 8} fontSize={8} fill="currentColor">{ev.l}</text>
            </g>
          )))}
          <path d={d(both(o.pao), yP)} fill="none" stroke={BLUE} strokeWidth={1.8} />
          <path d={d(both(o.plv), yP)} fill="none" stroke={RED} strokeWidth={1.8} />
          <path d={d(both(o.pla), yP)} fill="none" stroke={GREEN} strokeWidth={1.6} />
          <path d={d(both(o.vlv), yV)} fill="none" stroke={VIOLET} strokeWidth={1.8} />
          <path d={ecgPath} fill="none" stroke="currentColor" className="text-foreground" strokeWidth={1.2} />
          <path d={pcgPath} fill="none" stroke={AMBER} strokeWidth={1} />
          {[0, 1].map((k) => sounds.map((s) => <text key={`snd${k}${s.name}`} x={xs(s.t + k * T)} y={pan.s[0] + 2} fontSize={8} textAnchor="middle" fill={AMBER} fontWeight={700}>{s.name}</text>))}
          {[0, 1].map((k) => (
            <g key={`vb${k}`}>
              <rect x={xs(k * T)} y={pan.vb[0] + 4} width={Math.max(0, xs(e.mvClose + k * T) - xs(k * T))} height={8} fill={GREEN} opacity={0.7} rx={2} />
              <rect x={xs(e.mvOpen + k * T)} y={pan.vb[0] + 4} width={Math.max(0, xs((k + 1) * T) - xs(e.mvOpen + k * T))} height={8} fill={GREEN} opacity={0.7} rx={2} />
              <rect x={xs(e.avOpen + k * T)} y={pan.vb[0] + 22} width={Math.max(0, xs(e.avClose + k * T) - xs(e.avOpen + k * T))} height={8} fill={BLUE} opacity={0.7} rx={2} />
              {m.mrEro > 0.05 && <rect x={xs(e.mvClose + k * T)} y={pan.vb[0] + 4} width={Math.max(0, xs(e.mvOpen + k * T) - xs(e.mvClose + k * T))} height={8} fill={RED} opacity={0.35} rx={2} />}
              {m.arEro > 0.05 && <rect x={xs(e.avClose + k * T)} y={pan.vb[0] + 22} width={Math.max(0, xs((k + 1) * T) - xs(e.avClose + k * T))} height={8} fill={RED} opacity={0.35} rx={2} />}
              {m.arEro > 0.05 && <rect x={xs(k * T)} y={pan.vb[0] + 22} width={Math.max(0, xs(e.avOpen + k * T) - xs(k * T))} height={8} fill={RED} opacity={0.35} rx={2} />}
            </g>
          ))}
          <g fontSize={9} fontWeight={600}>
            <text x={W - R - 4} y={yP(o.sbp) - 4} textAnchor="end" fill={BLUE}>Aorta</text>
            <text x={xs(T + (e.avOpen + e.avClose) / 2)} y={yP(o.lvsp) - 4} textAnchor="middle" fill={RED}>LV</text>
            <text x={W - R - 4} y={yP(o.laMean) - 6} textAnchor="end" fill={GREEN}>LA</text>
          </g>
          <line x1={xs(tc)} x2={xs(tc)} y1={pan.p[0]} y2={pan.vb[1]} stroke="currentColor" className="text-foreground" strokeWidth={1.5} />
          <circle cx={xs(tc)} cy={yP(read.lv)} r={3.5} fill={RED} />
          <circle cx={xs(tc)} cy={yP(read.ao)} r={3.5} fill={BLUE} />
          <circle cx={xs(tc)} cy={yV(read.v)} r={3.5} fill={VIOLET} />
        </svg>
      </div>
      <p className="text-xs text-muted-foreground">MC mitral closes, AO aortic opens, AC aortic closes, MO mitral opens. Green bars: mitral open; blue bars: aortic open; red: regurgitant flow through a closed valve.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <PlayButton playing={clock.playing} onToggle={() => clock.setPlaying(!clock.playing)} />
        <div className="min-w-[200px] flex-1"><Toggle label="Slow motion (¼ speed)" on={slow} onChange={setSlow} /></div>
      </div>
      <div className="mt-2">
        <Slider label="Cursor (ms into the two beats)" value={Math.round(tc * 1000)} min={0} max={Math.max(1, Math.round(span * 1000) - 1)} step={5} unit=" ms" onChange={(v) => { clock.setPlaying(false); clock.setT(v / 1000); }} />
      </div>
      <div className="mt-2 rounded-xl border p-3" aria-live="polite" style={{ borderColor: `hsl(${PHASE_HUE[phase]} 60% 50% / .6)`, background: `hsl(${PHASE_HUE[phase]} 70% 50% / .08)` }}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="font-semibold">{P.PHASE_NAMES[phase]}</span>
          <span className="text-xs text-muted-foreground">Mitral {valves.mitralOpen ? 'open' : 'closed'}{m.mrEro > 0.05 && !valves.mitralOpen ? ' (leaking)' : ''} · Aortic {valves.aorticOpen ? 'open' : 'closed'}{m.arEro > 0.05 && !valves.aorticOpen ? ' (leaking)' : ''}</span>
        </div>
        <p className="mt-1 text-sm">{PHASE_WHY[phase]}</p>
        {m.mrEro > 0.05 && (phase === 'ivc' || phase === 'ivr') && <p className="mt-1 text-sm font-medium text-rose-700 dark:text-rose-300">With MR there is no true isovolumic phase: the LV empties backward into the LA before the aortic valve opens and after it shuts.</p>}
        {m.arEro > 0.05 && phase === 'ivr' && <p className="mt-1 text-sm font-medium text-rose-700 dark:text-rose-300">With AR there is no true isovolumic relaxation: the LV fills from the aorta as soon as the aortic valve shuts.</p>}
        <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <span>LV <b className="tabular-nums">{f0(read.lv)}</b> mmHg</span><span>Aorta <b className="tabular-nums">{f0(read.ao)}</b> mmHg</span>
          <span>LA <b className="tabular-nums">{f0(read.la)}</b> mmHg</span><span>LV volume <b className="tabular-nums">{f0(read.v)}</b> mL</span>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Slider label="Heart rate" value={m.hr} min={40} max={180} step={5} unit=" bpm" onChange={set('hr')} hint="Diastole shortens far more than systole" />
        <Slider label="Contractility (Ees)" value={m.ees} min={0.5} max={5} step={0.1} unit=" mmHg/mL" onChange={set('ees')} />
        <Slider label="Preload (pulmonary venous pressure)" value={m.ppv} min={4} max={30} step={1} unit=" mmHg" onChange={set('ppv')} />
        <Slider label="Afterload (systemic resistance)" value={m.rSys} min={0.5} max={2.5} step={0.05} unit=" mmHg·s/mL" onChange={set('rSys')} hint={`= ${f0((m.rSys * 1000) / 60)} WU`} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="BP (aortic)" value={`${f0(o.sbp)}/${f0(o.dbp)}`} />
        <Stat label="EDV / ESV" value={`${f0(o.edv)}/${f0(o.esv)} mL`} />
        <Stat label="EF" value={`${f0(o.ef)}%`} />
        <Stat label="Forward CO" value={`${f1(o.co)} L/min`} />
        <Stat label="LVEDP" value={`${f0(o.lvedp)} mmHg`} />
        <Stat label="LA a / v" value={m.atrialKick ? `${f0(o.laA)}/${f0(o.laV)}` : `– /${f0(o.laV)}`} />
        <Stat label="Mean LV-Ao gradient" value={`${f0(o.meanGrad)} mmHg`} tone={o.meanGrad >= 40 ? RED : undefined} />
        <Stat label="Diastole" value={`${f0((T - e.avClose) * 1000)} ms`} />
      </div>
      <WiggersVerdict o={o} m={m} lesion={lesion} />
    </Frame>
  );
}

function WiggersVerdict({ o, m, lesion }: { o: P.ModelOut; m: P.ModelIn; lesion: string }) {
  let tone: Tone = 'info';
  let title = 'Normal cycle';
  let body = 'Ejection starts only after isovolumic contraction lifts LV pressure above aortic diastolic pressure; filling starts only after isovolumic relaxation drops it below LA pressure. S1 marks mitral closure, S2 aortic closure. Electrical events (P, QRS, T) always precede the mechanical ones.';
  if (lesion === 'as') { tone = 'stop'; title = `Aortic stenosis: mean LV-aortic gradient ${f0(o.meanGrad)} mmHg`; body = `LV systolic pressure (${f0(o.lvsp)}) far exceeds aortic (${f0(o.sbp)}). The aortic upstroke is slow and late and the murmur peaks late; A2 is soft. A mean gradient of 40 mmHg or more meets the ACC/AHA severe threshold.`; }
  else if (lesion === 'mr') { tone = 'stop'; title = `Mitral regurgitation: regurgitant fraction ${f0(o.regFrac)}%`; body = `The LA receives blood all through systole: LA v wave ${f0(o.laV)} mmHg against a mean of ${f0(o.laMean)}. Volume falls before the aortic valve opens, so there is no true isovolumic contraction. EF looks high (${f0(o.ef)}%) because the leak unloads the ventricle; forward output is only ${f1(o.co)} L/min.`; }
  else if (lesion === 'ar') { tone = 'warn'; title = `Aortic regurgitation: pulse pressure ${f0(o.sbp - o.dbp)} mmHg`; body = `Blood runs back into the LV all through diastole, so aortic diastolic pressure falls (${f0(o.dbp)} mmHg) and the LV fills from two sources (EDV ${f0(o.edv)} mL). The large total stroke volume raises systolic pressure: a wide pulse pressure. Murmur: early decrescendo diastolic.`; }
  else if (lesion === 'ms') { tone = 'warn'; title = `Mitral stenosis: LA mean ${f0(o.laMean)} mmHg`; body = 'A sustained LA-LV diastolic gradient replaces normal filling. A faster heart rate shortens diastole and raises the gradient further, which is why AF with a fast ventricular rate decompensates MS.'; }
  else if (m.hr >= 120) { tone = 'warn'; title = 'Tachycardia eats diastole'; body = `At ${m.hr} bpm diastole lasts about ${f0((o.T - o.events.avClose) * 1000)} ms: diastasis disappears, EDV falls (${f0(o.edv)} mL) and the atrial kick lands on top of rapid filling. The LV myocardium is perfused mainly in diastole.`; }
  else if (!m.atrialKick) { title = 'No atrial kick (AF)'; body = 'No P wave, no a wave and no atrial systole: EDV falls a little in a compliant ventricle and a lot in a stiff one that depends on the atrial contribution.'; }
  return <div className="mt-3"><Verdict tone={tone} title={title}>{body}</Verdict></div>;
}

/* ───────────────────────── 2. Pressure-volume loop */

type PvPreset = 'normal' | 'hfref' | 'hfpef' | 'as' | 'ar' | 'mr' | 'ms' | 'inotrope' | 'vasodilator';
function PvLoop() {
  const [m, setM] = useState<P.ModelIn>(P.NORMAL);
  const [base, setBase] = useState<P.ModelIn>(P.NORMAL);
  const [preset, setPreset] = useState<PvPreset>('normal');
  const o = useMemo(() => P.simulate(m), [m]);
  const ob = useMemo(() => P.simulate(base), [base]);
  const set = (k: keyof P.ModelIn) => (v: number) => setM((x) => ({ ...x, [k]: v }));
  const pick = (k: PvPreset) => { setPreset(k); setBase(P.NORMAL); setM({ ...P.NORMAL, ...P.MODEL_PRESETS[k].p }); };
  const xMax = Math.max(200, Math.ceil((Math.max(o.edv, ob.edv) + 30) / 50) * 50);
  const yMax = Math.max(160, Math.ceil((Math.max(o.lvsp, ob.lvsp) + 20) / 40) * 40);
  const loopPts = (x: P.ModelOut): [number, number][] => { const pts = series(x.vlv, x.plv, 0, 300); return pts.length ? [...pts, pts[0]] : pts; };
  const espvr = (mm: P.ModelIn): [number, number][] => {
    const vTop = mm.v0 + yMax / Math.max(0.3, mm.ees);
    return vTop <= xMax ? [[mm.v0, 0], [vTop, yMax]] : [[mm.v0, 0], [xMax, (xMax - mm.v0) * mm.ees]];
  };
  const edpvrPts = (mm: P.ModelIn): [number, number][] => {
    const pts: [number, number][] = [];
    for (let v = mm.v0; v <= xMax; v += 4) { const p = P.edpvr(mm, v); if (p > yMax) { pts.push([v, yMax]); break; } pts.push([v, p]); }
    return pts;
  };
  const sw = o.sw * 1.333e-4;
  const changes: string[] = [];
  const dir = (a: number, b: number) => (a > b * 1.02 ? 'up' : a < b * 0.98 ? 'down' : 'unchanged');
  if (m.ppv !== base.ppv) changes.push(`Preload ${dir(m.ppv, base.ppv)}: the loop slides along the EDPVR (EDV ${f0(ob.edv)} → ${f0(o.edv)} mL); the end-systolic corner stays on the same ESPVR, so SV follows EDV. That is the Frank-Starling mechanism.`);
  if (m.rSys !== base.rSys || m.cArt !== base.cArt) changes.push(`Afterload ${dir(m.rSys, base.rSys)}: the Ea line turns (Ea ${f2(ob.eaVal)} → ${f2(o.eaVal)} mmHg/mL); end-systolic pressure and ESV move together along the same ESPVR, and SV moves the other way (${f0(ob.sv)} → ${f0(o.sv)} mL).`);
  if (m.ees !== base.ees) changes.push(`Contractility ${dir(m.ees, base.ees)}: the ESPVR rotates (Ees ${f1(base.ees)} → ${f1(m.ees)}); at the same preload and afterload ESV goes ${dir(o.esv, ob.esv)} and SV goes ${dir(o.sv, ob.sv)}.`);
  if (m.edpK !== base.edpK) changes.push(`Compliance ${m.edpK > base.edpK ? 'down (stiffer)' : 'up'}: the EDPVR ${m.edpK > base.edpK ? 'steepens, so the same EDV costs a higher LVEDP' : 'flattens: more volume at a lower pressure'} (LVEDP ${f0(ob.lvedp)} → ${f0(o.lvedp)} mmHg).`);
  if (m.hr !== base.hr) changes.push(`Heart rate ${dir(m.hr, base.hr)}: diastole changes length, EDV follows; Ea (≈ resistance × HR) goes ${dir(o.eaVal, ob.eaVal)}.`);
  if (m.ava < 1.5) changes.push('Aortic stenosis: a tall loop (LV systolic pressure well above aortic) with a high end-systolic pressure; the ventricle hypertrophies and stiffens to cope.');
  if (m.mrEro > 0.05) changes.push('Mitral regurgitation: no vertical isovolumic-contraction edge; the LV ejects into the low-pressure LA from the start of systole, so ESV is small and EF overstates forward function.');
  if (m.arEro > 0.05) changes.push('Aortic regurgitation: no isovolumic-relaxation edge; filling from the aorta starts as soon as the aortic valve shuts, giving a large EDV and a wide loop with high stroke work.');
  if (m.mva < 2) changes.push('Mitral stenosis: a small, left-shifted loop with a low or normal LVEDP; the pressure problem sits upstream in the LA.');
  return (
    <Frame id="pv-loop" title="Pressure-volume loop" sub="Same model as the Wiggers diagram. Change one input at a time: the grey dashed loop is the baseline, so you see exactly what moved." src={['ph-walley', 'ph-burkhoff', 'ph-kelly', 'ph-chantler']}>
      <Chips label="Preset" active={preset} onPick={pick} items={[
        { v: 'normal', l: 'Normal' }, { v: 'hfref', l: 'HFrEF' }, { v: 'hfpef', l: 'HFpEF' }, { v: 'as', l: 'AS' }, { v: 'ar', l: 'AR' }, { v: 'mr', l: 'MR' }, { v: 'ms', l: 'MS' }, { v: 'inotrope', l: 'Inotrope' }, { v: 'vasodilator', l: 'Vasodilator' },
      ]} />
      <div className="mt-3 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="min-w-0">
          <Plot w={380} h={300} x={[0, xMax]} y={[0, yMax]} xTicks={Array.from({ length: xMax / 50 + 1 }, (_, i) => i * 50)} yTicks={Array.from({ length: yMax / 40 + 1 }, (_, i) => i * 40)} xLabel="LV volume (mL)" yLabel="LV pressure (mmHg)" title="Pressure-volume loop with ESPVR, EDPVR and Ea">
            {(sx, sy) => (
              <g>
                <path d={pathOf(espvr(base), sx, sy)} stroke="currentColor" className="text-muted-foreground" strokeDasharray="3 3" fill="none" />
                <path d={pathOf(edpvrPts(base), sx, sy)} stroke="currentColor" className="text-muted-foreground" strokeDasharray="3 3" fill="none" />
                <path d={pathOf(loopPts(ob), sx, sy)} stroke="currentColor" className="text-muted-foreground" strokeDasharray="5 3" fill="none" strokeWidth={1.4} />
                <path d={pathOf(espvr(m), sx, sy)} stroke={RED} strokeWidth={1.5} fill="none" />
                <path d={pathOf(edpvrPts(m), sx, sy)} stroke={BLUE} strokeWidth={1.5} fill="none" />
                <path d={pathOf([[o.edv, 0], [o.esv0, o.esp]], sx, sy)} stroke={AMBER} strokeWidth={1.5} strokeDasharray="6 3" fill="none" />
                <path d={`${pathOf(loopPts(o), sx, sy)} Z`} fill="hsl(0 70% 50% / .1)" stroke={RED} strokeWidth={2.2} />
                <circle cx={sx(o.esv0)} cy={sy(o.esp)} r={4} fill={RED} />
                <g fontSize={9} fontWeight={600}>
                  <text x={Math.min(sx(m.v0 + (yMax * 0.85) / Math.max(0.3, m.ees)) + 4, 300)} y={sy(yMax * 0.85)} fill={RED}>ESPVR (slope Ees)</text>
                  <text x={sx(xMax) - 4} y={Math.max(24, sy(Math.min(yMax, P.edpvr(m, xMax))) + 14)} textAnchor="end" fill={BLUE}>EDPVR</text>
                  <text x={sx(o.edv) + 4} y={sy(6)} fill={AMBER}>Ea</text>
                  <text x={sx(o.esv0) - 6} y={sy(o.esp) - 6} textAnchor="end" fill={RED}>end-systole</text>
                </g>
              </g>
            )}
          </Plot>
          <p className="text-xs text-muted-foreground">Red loop: current. Grey dashed: baseline. The area inside the loop is stroke work. The amber line runs from EDV on the volume axis to the end-systolic point; its slope is Ea = ESP/SV.</p>
        </div>
        <div className="space-y-3">
          <Slider label="Preload (pulmonary venous pressure)" value={m.ppv} min={4} max={30} step={1} unit=" mmHg" onChange={set('ppv')} />
          <Slider label="Afterload (systemic resistance)" value={m.rSys} min={0.5} max={2.5} step={0.05} unit=" mmHg·s/mL" onChange={set('rSys')} />
          <Slider label="Contractility (Ees)" value={m.ees} min={0.5} max={5} step={0.1} unit=" mmHg/mL" onChange={set('ees')} />
          <Slider label="Diastolic stiffness (EDPVR exponent)" value={m.edpK} min={0.015} max={0.06} step={0.001} onChange={set('edpK')} hint="Higher = less compliant" />
          <Slider label="Heart rate" value={m.hr} min={40} max={160} step={5} unit=" bpm" onChange={set('hr')} />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setBase(m)}>Set current as baseline</Button>
            <Button variant="ghost" onClick={() => { setM(P.NORMAL); setBase(P.NORMAL); setPreset('normal'); }}><RotateCcw className="h-4 w-4" /> Reset</Button>
          </div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="SV (total)" value={`${f0(o.sv)} mL`} />
        <Stat label="EF" value={`${f0(o.ef)}%`} tone={o.ef < 41 ? RED : undefined} />
        <Stat label="Stroke work" value={`${f2(sw)} J`} />
        <Stat label="LVEDP" value={`${f0(o.lvedp)} mmHg`} tone={o.lvedp > 15 ? RED : undefined} />
        <Stat label="Ees" value={`${f1(m.ees)} mmHg/mL`} />
        <Stat label="Ea = ESP/SV" value={`${f2(o.eaVal)} mmHg/mL`} />
        <Stat label="Ea/Ees" value={f2(o.ratio)} tone={o.ratio > 1.2 ? RED : undefined} />
        <Stat label="Regurgitant volume" value={`${f0(o.regVol > 2 ? o.regVol : 0)} mL`} />
      </div>
      <div className="mt-3 space-y-2" aria-live="polite">
        {changes.length ? changes.map((c) => <Verdict key={c} tone="info" title="What moved and why">{c}</Verdict>) : (
          <Verdict tone="ok" title="Baseline">Move one slider and watch which corner of the loop moves. A resting Ea/Ees of about 0.6-1.2 is the healthy range; in systolic HF it rises to 1.3-4.3.</Verdict>
        )}
      </div>
    </Frame>
  );
}

/* ───────────────────────── 3. Phase order and normal pressures */

function PhaseOrder() {
  return (
    <div className="space-y-4">
      <Order id="phase-order" title="Put the cardiac cycle in order" sub="Start at the end of diastole. Tap each event in sequence." src={['ph-mitchell', 'ph-walley']} seed={11} steps={[
        { label: 'P wave, atrial systole', detail: 'The a wave on LA and RA pressure; the last part of ventricular filling. An S4 here means a stiff ventricle.' },
        { label: 'QRS, mitral and tricuspid close (S1)', detail: 'Ventricular pressure exceeds atrial pressure.' },
        { label: 'Isovolumic contraction', detail: 'All four valves closed; pressure rises at constant volume (EDV).' },
        { label: 'Aortic valve opens', detail: 'LV pressure exceeds aortic diastolic pressure; an ejection click if the valve is bicuspid or domed and mobile.' },
        { label: 'Rapid ejection', detail: 'Most of the stroke volume; aortic pressure climbs to its peak.' },
        { label: 'Reduced ejection (T wave)', detail: 'Repolarisation; LV pressure falls slightly below aortic while momentum carries flow.' },
        { label: 'Aortic valve closes (S2, incisura)', detail: 'A2 then P2; the dicrotic notch on the arterial trace.' },
        { label: 'Isovolumic relaxation', detail: 'All valves closed; pressure falls at constant volume (ESV).' },
        { label: 'Mitral valve opens', detail: 'LV pressure drops below LA pressure; an opening snap in mitral stenosis.' },
        { label: 'Rapid filling (S3)', detail: 'The y descent; about 80% of filling in a young heart. An S3 marks abrupt deceleration of this inflow.' },
        { label: 'Diastasis', detail: 'Slow filling; the first phase lost at fast heart rates.' },
      ]} />
      <Sorter id="phase-order" title="Match the normal resting value" sub="Adult supine values at right and left heart catheterisation." src={['ph-esc-ph', 'ph-fowler']} buckets={[
        { id: 'ra', label: 'Right atrium', hue: 150 },
        { id: 'rv', label: 'Right ventricle', hue: 200 },
        { id: 'pa', label: 'Pulmonary artery', hue: 230 },
        { id: 'wedge', label: 'PAWP / LA', hue: 280 },
        { id: 'lv', label: 'Left ventricle', hue: 0 },
        { id: 'flow', label: 'Flow and saturation', hue: 38 },
      ]} items={[
        { text: 'Mean 2-6 mmHg', bucket: 'ra', why: 'ESC/ERS 2022: RAP mean 2-6 mmHg.' },
        { text: '15-30 / 0-8 mmHg', bucket: 'rv', why: 'RV systolic 15-30 with an end-diastolic pressure of 0-8 mmHg; the low diastolic floor separates RV from PA during the float.' },
        { text: '15-30 / 4-12 mmHg, mean 8-20', bucket: 'pa', why: 'ESC/ERS 2022: sPAP 15-30, dPAP 4-12, mPAP 8-20 mmHg; PH is mPAP >20 mmHg.' },
        { text: 'Mean ≤15 mmHg', bucket: 'wedge', why: 'PAWP ≤15 mmHg, read at end-expiration. Above 15 with mPAP >20 means post-capillary PH.' },
        { text: '90-140 / 5-12 mmHg', bucket: 'lv', why: 'LV peak systolic 90-140 and end-diastolic 5-12 mmHg (Fowler table).' },
        { text: 'Cardiac index 2.5-4.0 L/min/m²', bucket: 'flow', why: 'ESC/ERS 2022: CI 2.5-4.0 L/min/m²; CO 4-8 L/min.' },
        { text: 'SvO2 65-80%', bucket: 'flow', why: 'Mixed venous saturation in the PA: 65-80%.' },
        { text: 'PVR 0.3-2.0 WU', bucket: 'pa', why: 'Normal PVR up to 2 WU; above 2 marks a pre-capillary component.' },
      ]} />
    </div>
  );
}

/* ───────────────────────── 4. Pulmonary artery catheter float */

const PAC_STAGES: { k: P.PacStage; l: string; hue: number }[] = [
  { k: 'ra', l: 'Right atrium', hue: 150 }, { k: 'rv', l: 'Right ventricle', hue: 200 }, { k: 'pa', l: 'Pulmonary artery', hue: 230 }, { k: 'wedge', l: 'Wedge (PAWP)', hue: 280 },
];
function PacTrace() {
  const [variant, setVariant] = useState<P.PacVariant>('normal');
  const [stage, setStage] = useState(0);
  const [auto, setAuto] = useState(false);
  const [co, setCo] = useState(5);
  useEffect(() => {
    if (!auto) return;
    const id = window.setInterval(() => setStage((s) => { if (s >= 3) { setAuto(false); return 3; } return s + 1; }), 2200);
    return () => window.clearInterval(id);
  }, [auto]);
  const tr = useMemo(() => P.pacTrace(variant, stage), [variant, stage]);
  const prof = P.PAC_PROFILES[variant];
  const yMax = Math.max(40, Math.ceil((Math.max(prof.rv[0], prof.wedge[1], prof.ra[1]) + 10) / 10) * 10);
  const st = { ra: P.pacStats(variant, 'ra'), rv: P.pacStats(variant, 'rv'), pa: P.pacStats(variant, 'pa'), wedge: P.pacStats(variant, 'wedge') };
  const rvEdp = P.pacBeat('rv', variant, 0);
  const mpap = st.pa.mean, pawp = st.wedge.mean;
  const pvr = P.resistanceWU(mpap, pawp, co);
  const tpg = mpap - pawp, dpg = st.pa.min - pawp;
  const xMax = Math.max(2.4 * 4, tr.total);
  const T = tr.T;
  const pts = tr.pts.map((q) => [q.t, q.p] as [number, number]);
  const labels: { t: number; y: number; l: string }[] = [];
  const lastStart = stage * 3 * T + 2 * T;
  const sk = PAC_STAGES[stage].k;
  const at = (x: number) => P.pacBeat(sk, variant, x);
  if (sk === 'ra' || sk === 'wedge') {
    const dl = sk === 'wedge' ? 0.06 : 0;
    const marks: [number, string][] = variant === 'tr' && sk === 'ra' ? [[0.93, 'a'], [0.3, 'c-v'], [0.56, 'y']] : [[0.93, 'a'], [0.06, 'c'], [0.22, 'x'], [0.42, 'v'], [0.56, 'y']];
    for (const [x, l] of marks) { if (l === 'c' && sk === 'wedge') continue; const xx = (x + dl) % 1; labels.push({ t: lastStart + xx * T, y: at(xx), l }); }
  } else if (sk === 'pa') { labels.push({ t: lastStart + 0.37 * T, y: at(0.37), l: 'dicrotic notch' }); labels.push({ t: lastStart + 0.2 * T, y: at(0.2), l: 'systolic' }); }
  else { labels.push({ t: lastStart + 0.85 * T, y: at(0.85), l: 'diastolic rises (RV fills)' }); }
  return (
    <Frame id="pac-trace" title="Pulmonary artery catheter float" sub="Advance the balloon-tipped catheter and watch the waveform change at each chamber. Pressures are read at end-expiration with the transducer zeroed at mid-chest (left atrial level)." src={['ph-esc-ph', 'ph-delrio', 'ph-kearns']}>
      <Chips label="Patient" active={variant} onPick={(v) => { setVariant(v); }} items={[
        { v: 'normal', l: 'Normal' }, { v: 'tr', l: 'Severe TR' }, { v: 'mr', l: 'Acute MR' }, { v: 'rvmi', l: 'RV infarct' }, { v: 'tamponade', l: 'Tamponade' }, { v: 'pah', l: 'PAH' },
      ]} />
      <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_180px]">
        <div className="min-w-0 overflow-x-auto">
          <Plot w={560} h={240} x={[0, xMax]} y={[0, yMax]} xTicks={Array.from({ length: Math.floor(xMax / 2) + 1 }, (_, i) => i * 2)} yTicks={Array.from({ length: yMax / 10 + 1 }, (_, i) => i * 10)} xLabel="Time (s)" yLabel="Pressure (mmHg)" title="Pressure trace during the catheter float">
            {(sx, sy) => (
              <g>
                {PAC_STAGES.slice(0, stage + 1).map((s, i) => (
                  <g key={s.k}>
                    <rect x={sx(i * 3 * T)} y={sy(yMax)} width={sx(3 * T) - sx(0)} height={sy(0) - sy(yMax)} fill={`hsl(${s.hue} 70% 50% / .07)`} />
                    <text x={sx(i * 3 * T) + 3} y={sy(yMax) + 11} fontSize={9} fontWeight={600} fill={`hsl(${s.hue} 60% 42%)`}>{s.l}</text>
                  </g>
                ))}
                <path d={pathOf(pts, sx, sy)} fill="none" stroke={RED} strokeWidth={1.6} />
                {labels.map((l) => (
                  <g key={l.l + l.t.toFixed(2)}>
                    <circle cx={sx(l.t)} cy={sy(l.y)} r={2.5} fill="currentColor" className="text-foreground" />
                    <text x={sx(l.t)} y={sy(l.y) - 6} fontSize={9} textAnchor="middle" fill="currentColor" className="text-foreground" fontWeight={600}>{l.l}</text>
                  </g>
                ))}
              </g>
            )}
          </Plot>
        </div>
        <svg viewBox="0 0 180 200" className="h-auto w-full max-w-[220px]" role="img" aria-label={`Catheter tip in the ${PAC_STAGES[stage].l}`}>
          <g fontSize={10} className="text-foreground">
            <rect x={10} y={90} width={60} height={60} rx={14} fill="hsl(150 60% 45% / .15)" stroke="hsl(150 60% 40%)" />
            <text x={40} y={124} textAnchor="middle" fill="currentColor">RA</text>
            <path d="M75 110 Q110 170 140 150 Q150 120 130 95 Z" fill="hsl(200 60% 50% / .15)" stroke="hsl(200 60% 45%)" />
            <text x={118} y={140} textAnchor="middle" fill="currentColor">RV</text>
            <path d="M128 95 Q120 50 90 40 L80 52 Q105 60 112 98 Z" fill="hsl(230 60% 55% / .15)" stroke="hsl(230 60% 50%)" />
            <text x={112} y={60} textAnchor="middle" fill="currentColor">PA</text>
            <path d="M80 46 Q50 30 30 30" fill="none" stroke="hsl(280 50% 55%)" strokeWidth={6} strokeLinecap="round" opacity={0.5} />
            <text x={28} y={22} fill="currentColor">wedge</text>
            <path d="M40 195 L40 150 M40 150 Q40 120 40 120" stroke="currentColor" strokeOpacity={0.6} strokeWidth={2} fill="none" />
            {(() => { const tip = [[40, 120], [118, 132], [104, 62], [36, 30]][stage]; return <circle cx={tip[0]} cy={tip[1]} r={6} fill={RED} stroke="white" strokeWidth={1.5} />; })()}
          </g>
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button onClick={() => setStage((s) => Math.min(3, s + 1))} disabled={stage >= 3}>Advance catheter</Button>
        <Button variant="outline" onClick={() => { setStage(0); setAuto(true); }}><Play className="h-4 w-4" /> Auto float</Button>
        <Button variant="ghost" onClick={() => { setAuto(false); setStage(0); }}><RotateCcw className="h-4 w-4" /> Back to RA</Button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="RA mean" value={`${f0(st.ra.mean)} mmHg`} tone={st.ra.mean > 6 ? RED : undefined} />
        <Stat label="RV" value={stage >= 1 ? `${f0(st.rv.max)}/${f0(rvEdp)}` : '–'} tone={stage >= 1 && st.rv.max > 30 ? RED : undefined} />
        <Stat label="PA (mean)" value={stage >= 2 ? `${f0(st.pa.max)}/${f0(st.pa.min)} (${f0(mpap)})` : '–'} tone={stage >= 2 && mpap > 20 ? RED : undefined} />
        <Stat label="PAWP mean" value={stage >= 3 ? `${f0(pawp)} mmHg` : '–'} tone={stage >= 3 && pawp > 15 ? RED : undefined} />
      </div>
      {stage >= 3 && (
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr]">
          <Slider label="Cardiac output (thermodilution or direct Fick)" value={co} min={1.5} max={9} step={0.1} unit=" L/min" onChange={setCo} />
          <div className="grid grid-cols-3 gap-2">
            <Stat label="TPG" value={`${f0(tpg)}`} /><Stat label="DPG" value={`${f0(dpg)}`} /><Stat label="PVR" value={`${f1(pvr)} WU`} tone={pvr > 2 ? RED : undefined} />
          </div>
        </div>
      )}
      <div className="mt-3">
        <Verdict tone={variant === 'normal' ? 'ok' : 'warn'} title={PAC_STAGES[stage].l}>
          {stage === 0 && 'RA: low-pressure atrial waveform. a = atrial contraction (after the P wave), c = tricuspid bulging at closure, x = atrial relaxation, v = atrial filling against a closed valve, y = tricuspid opening. '}
          {stage === 1 && 'RV: systolic pressure jumps, but diastolic pressure falls to near zero and then rises through diastole as the ventricle fills. '}
          {stage === 2 && 'PA: the systolic pressure matches RV systolic, but diastolic pressure steps UP and the downslope carries a dicrotic notch (pulmonic valve closure). That diastolic step-up is how you know you crossed the pulmonic valve. '}
          {stage === 3 && `Wedge: the inflated balloon occludes a branch and the tip reads left atrial pressure through the static pulmonary venous column: a delayed atrial-type trace (a and v). PH is mPAP >20 mmHg; PAWP >15 means a post-capillary component; PVR >2 WU a pre-capillary one. Confirm a true wedge by the waveform (and a wedge saturation of 90% or more). `}
          {prof.note}
        </Verdict>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 5. Frank-Starling and Guyton */

function StarlingGuyton() {
  const [c, setC] = useState(1);
  const [vol, setVol] = useState(1);
  const [tone, setTone] = useState(1);
  const [rvr, setRvr] = useState(1.6);
  const [family, setFamily] = useState(true);
  const msfp = 8 * vol * tone;
  const eq = P.guytonEq({ contractility: c, msfp, rvr });
  const eq0 = P.guytonEq({ contractility: 1, msfp: 8, rvr: 1.6 });
  const raps = Array.from({ length: 81 }, (_, i) => -4 + i * 0.25);
  const cf = (cc: number): [number, number][] => raps.map((r) => [r, Math.min(14, P.cardiacCurve(r, cc))]);
  const vr = (ms: number, rr: number): [number, number][] => raps.filter((r) => r <= ms + 0.01).map((r) => [r, Math.min(14, P.venousReturn(r, ms, rr))]);
  const notes: string[] = [];
  if (Math.abs(c - 1) > 0.01) notes.push(`Contractility ${c > 1 ? 'up' : 'down'}: the cardiac function curve ${c > 1 ? 'rises' : 'falls'}; the operating point moves along the same venous return curve, so CO ${c > 1 ? 'rises and RAP falls' : 'falls and RAP rises'}.`);
  if (Math.abs(vol - 1) > 0.01 || Math.abs(tone - 1) > 0.01) notes.push(`Mean systemic filling pressure ${f1(msfp)} mmHg (${vol !== 1 ? (vol > 1 ? 'more stressed volume' : 'less stressed volume') : ''}${vol !== 1 && tone !== 1 ? ', ' : ''}${tone !== 1 ? (tone > 1 ? 'venoconstriction recruits unstressed volume' : 'venodilation') : ''}): the venous return curve shifts ${msfp > 8 ? 'right' : 'left'} in parallel, so both RAP and CO ${msfp > 8 ? 'rise' : 'fall'}.`);
  if (Math.abs(rvr - 1.6) > 0.01) notes.push(`Resistance to venous return ${rvr > 1.6 ? 'up' : 'down'}: the venous return curve pivots on the same MSFP (x-intercept) and gets ${rvr > 1.6 ? 'flatter' : 'steeper'}; CO ${rvr > 1.6 ? 'falls' : 'rises'}.`);
  return (
    <Frame id="starling-guyton" title="Frank-Starling meets Guyton" sub="Cardiac output must equal venous return. The heart's function curve and the circulation's venous return curve cross at the only RAP and CO the system can sit at." src={['ph-magder', 'ph-walley']}>
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="min-w-0">
          <Plot w={380} h={280} x={[-4, 16]} y={[0, 14]} xTicks={[-4, 0, 4, 8, 12, 16]} yTicks={[0, 2, 4, 6, 8, 10, 12, 14]} xLabel="Right atrial pressure (mmHg)" yLabel="CO or venous return (L/min)" title="Cardiac function and venous return curves">
            {(sx, sy) => (
              <g>
                {family && [0.5, 1.5].map((cc) => <path key={`fam${cc}`} d={pathOf(cf(cc), sx, sy)} stroke={RED} strokeOpacity={0.25} strokeDasharray="3 3" fill="none" />)}
                <path d={pathOf(cf(1), sx, sy)} stroke="currentColor" className="text-muted-foreground" strokeDasharray="5 3" fill="none" />
                <path d={pathOf(vr(8, 1.6), sx, sy)} stroke="currentColor" className="text-muted-foreground" strokeDasharray="5 3" fill="none" />
                <path d={pathOf(cf(c), sx, sy)} stroke={RED} strokeWidth={2.2} fill="none" />
                <path d={pathOf(vr(msfp, rvr), sx, sy)} stroke={BLUE} strokeWidth={2.2} fill="none" />
                <line x1={sx(eq.rap)} x2={sx(eq.rap)} y1={sy(0)} y2={sy(eq.co)} stroke="currentColor" className="text-muted-foreground" strokeDasharray="2 2" />
                <line x1={sx(-4)} x2={sx(eq.rap)} y1={sy(eq.co)} y2={sy(eq.co)} stroke="currentColor" className="text-muted-foreground" strokeDasharray="2 2" />
                <circle cx={sx(eq0.rap)} cy={sy(eq0.co)} r={4} fill="none" stroke="currentColor" className="text-muted-foreground" />
                <circle cx={sx(eq.rap)} cy={sy(eq.co)} r={5} fill={AMBER} stroke="white" strokeWidth={1.2} />
                <g fontSize={9} fontWeight={600}>
                  <text x={sx(10)} y={sy(Math.min(13.5, P.cardiacCurve(10, c))) - 5} fill={RED}>cardiac function</text>
                  <text x={sx(Math.min(msfp, 15.5))} y={sy(0) - 6} textAnchor="end" fill={BLUE}>MSFP {f1(msfp)}</text>
                  <text x={sx(-3.8)} y={sy(Math.min(13.5, P.venousReturn(-4, msfp, rvr))) - 5} fill={BLUE}>venous return</text>
                </g>
              </g>
            )}
          </Plot>
          <p className="text-xs text-muted-foreground">Grey dashed: baseline curves and operating point. Below an RAP of about 0 the great veins collapse, so venous return plateaus: lowering RAP further cannot pull more blood back. Faint red: the Frank-Starling family at lower and higher contractility.</p>
        </div>
        <div className="space-y-3">
          <Slider label="Contractility (cardiac function curve)" value={c} min={0.4} max={1.8} step={0.05} unit="×" onChange={setC} />
          <Slider label="Stressed volume (fluid, bleeding)" value={vol} min={0.5} max={1.6} step={0.05} unit="×" onChange={setVol} />
          <Slider label="Venous tone" value={tone} min={0.7} max={1.4} step={0.05} unit="×" onChange={setTone} hint="Venoconstriction moves unstressed into stressed volume" />
          <Slider label="Resistance to venous return" value={rvr} min={0.8} max={3} step={0.1} unit=" mmHg·min/L" onChange={setRvr} />
          <Toggle label="Show Frank-Starling family" on={family} onChange={setFamily} />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Operating CO" value={`${f1(eq.co)} L/min`} />
            <Stat label="Operating RAP" value={`${f1(eq.rap)} mmHg`} />
          </div>
        </div>
      </div>
      <div className="mt-3 space-y-2" aria-live="polite">
        {notes.length ? notes.map((n) => <Verdict key={n} tone="info" title="Why the operating point moved">{n}</Verdict>) : (
          <Verdict tone="ok" title="Baseline">Venous return = (MSFP − RAP) / resistance to venous return. Only about 25-30% of blood volume is stressed volume; it alone sets MSFP. The heart does not push blood around: it lowers RAP and lets the recoil of the veins drain back.</Verdict>
        )}
      </div>
    </Frame>
  );
}

/* ───────────────────────── 6. Shock profiles */

type ShockPreset = 'hypo' | 'cardio' | 'septic' | 'pe' | 'tamp' | 'rvmi';
const SHOCK_PRESETS: Record<ShockPreset, { l: string; x: P.ShockIn }> = {
  hypo: { l: 'Hemorrhage', x: { cvp: 2, pcwp: 5, ci: 1.8, svr: 1800, svo2: 55 } },
  cardio: { l: 'Anterior MI, cold and wet', x: { cvp: 12, pcwp: 26, ci: 1.6, svr: 1800, svo2: 48 } },
  septic: { l: 'Septic shock after fluids', x: { cvp: 7, pcwp: 10, ci: 4.4, svr: 550, svo2: 80 } },
  pe: { l: 'Massive PE', x: { cvp: 18, pcwp: 8, ci: 1.7, svr: 1700, svo2: 52 } },
  tamp: { l: 'Tamponade', x: { cvp: 18, pcwp: 19, ci: 1.6, svr: 1800, svo2: 50 } },
  rvmi: { l: 'RV infarct', x: { cvp: 16, pcwp: 10, ci: 1.8, svr: 1600, svo2: 52 } },
};
function ShockProfiles() {
  const [x, setX] = useState<P.ShockIn>(SHOCK_PRESETS.cardio.x);
  const [preset, setPreset] = useState<ShockPreset | null>('cardio');
  const set = (k: keyof P.ShockIn) => (v: number) => { setPreset(null); setX((s) => ({ ...s, [k]: v })); };
  const cls = P.classifyShock(x);
  // calculator
  const [c, setC] = useState({ map: 65, cvp: 12, mpap: 30, pcwp: 24, hb: 12, sao2: 96, svo2: 50, vo2i: 125, ht: 175, wt: 80 });
  const setc = (k: keyof typeof c) => (v: number) => setC((s) => ({ ...s, [k]: v }));
  const area = P.bsa(c.ht, c.wt);
  const ca = P.o2Content(c.hb, c.sao2 / 100, 90);
  const cv = P.o2Content(c.hb, c.svo2 / 100, 35);
  const coF = P.fickCO(c.vo2i * area, ca, cv);
  const ci = area > 0 ? coF / area : 0;
  const svrWU = P.resistanceWU(c.map, c.cvp, coF);
  const pvrWU = P.resistanceWU(c.mpap, c.pcwp, coF);
  const arrow = (v: number, lo: number, hi: number) => (v < lo ? '↓' : v > hi ? '↑' : '↔');
  const quad = x.ci >= 2.2 ? (x.pcwp > 18 ? 'Warm and wet' : 'Warm and dry') : (x.pcwp > 18 ? 'Cold and wet' : 'Cold and dry');
  return (
    <Frame id="shock-profiles" title="Shock profiles at the bedside and on the catheter" sub="Enter CVP, PCWP, cardiac index, SVR and SvO2, or pick a patient. The tool names the profile and shows why; the calculator below turns raw measurements into CO by Fick, SVR and PVR." src={['ph-zhang', 'ph-kearns', 'ph-esc-ph', 'ph-kwan', 'ph-kane', 'ph-forrester']}>
      <Chips label="Patient" active={preset ?? undefined} onPick={(k) => { setPreset(k); setX(SHOCK_PRESETS[k].x); }} items={(Object.keys(SHOCK_PRESETS) as ShockPreset[]).map((k) => ({ v: k, l: SHOCK_PRESETS[k].l }))} />
      <div className="mt-3 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-2">
          <Slider label="CVP / RAP" value={x.cvp} min={0} max={25} unit=" mmHg" onChange={set('cvp')} />
          <Slider label="PCWP" value={x.pcwp} min={2} max={35} unit=" mmHg" onChange={set('pcwp')} />
          <Slider label="Cardiac index" value={x.ci} min={0.8} max={6} step={0.1} unit=" L/min/m²" onChange={set('ci')} />
          <Slider label="SVR" value={x.svr} min={300} max={2600} step={50} unit=" dyn·s·cm⁻⁵" onChange={set('svr')} hint={`= ${f1(x.svr / 80)} WU`} />
          <Slider label="SvO2" value={x.svo2} min={30} max={90} unit="%" onChange={set('svo2')} />
        </div>
        <div className="min-w-0">
          <Plot w={300} h={240} x={[0, 36]} y={[0, 6]} xTicks={[0, 6, 12, 18, 24, 30, 36]} yTicks={[0, 1, 2, 2.2, 3, 4, 5, 6]} xLabel="PCWP (mmHg)" yLabel="Cardiac index (L/min/m²)" title="Forrester-style hemodynamic subsets">
            {(sx, sy) => (
              <g fontSize={9}>
                <rect x={sx(0)} y={sy(6)} width={sx(18) - sx(0)} height={sy(2.2) - sy(6)} fill="hsl(150 60% 45% / .1)" />
                <rect x={sx(18)} y={sy(6)} width={sx(36) - sx(18)} height={sy(2.2) - sy(6)} fill="hsl(38 92% 50% / .12)" />
                <rect x={sx(0)} y={sy(2.2)} width={sx(18) - sx(0)} height={sy(0) - sy(2.2)} fill="hsl(200 70% 50% / .12)" />
                <rect x={sx(18)} y={sy(2.2)} width={sx(36) - sx(18)} height={sy(0) - sy(2.2)} fill="hsl(0 70% 50% / .14)" />
                <line x1={sx(18)} x2={sx(18)} y1={sy(0)} y2={sy(6)} stroke="currentColor" className="text-muted-foreground" strokeDasharray="3 3" />
                <line x1={sx(0)} x2={sx(36)} y1={sy(2.2)} y2={sy(2.2)} stroke="currentColor" className="text-muted-foreground" strokeDasharray="3 3" />
                <text x={sx(1)} y={sy(5.6)} fill="currentColor" className="text-foreground">I warm-dry</text>
                <text x={sx(35)} y={sy(5.6)} textAnchor="end" fill="currentColor" className="text-foreground">II warm-wet</text>
                <text x={sx(1)} y={sy(0.3)} fill="currentColor" className="text-foreground">III cold-dry</text>
                <text x={sx(35)} y={sy(0.3)} textAnchor="end" fill="currentColor" className="text-foreground">IV cold-wet</text>
                <circle cx={sx(Math.min(35.5, x.pcwp))} cy={sy(Math.min(5.9, x.ci))} r={6} fill={RED} stroke="white" strokeWidth={1.5} />
              </g>
            )}
          </Plot>
          <div className="mt-1 grid grid-cols-5 gap-1 text-center text-xs">
            {[['CVP', arrow(x.cvp, 2, 8)], ['PCWP', arrow(x.pcwp, 6, 15)], ['CI', arrow(x.ci, 2.5, 4)], ['SVR', arrow(x.svr, 800, 1200)], ['SvO2', arrow(x.svo2, 65, 80)]].map(([k, a]) => (
              <div key={k} className="rounded-lg bg-muted/60 p-1"><div className="text-muted-foreground">{k}</div><div className="text-lg font-bold">{a}</div></div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-3">
        <Verdict tone={cls.key === 'normal' ? 'ok' : cls.key === 'distributive' ? 'warn' : 'stop'} title={`${cls.label} · ${quad}`}>
          <ul className="list-disc pl-5">{cls.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        </Verdict>
      </div>
      <details className="mt-4 rounded-xl border p-3">
        <summary className="cursor-pointer font-semibold">Calculator: Fick cardiac output, SVR, PVR, O2 delivery</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Slider label="MAP" value={c.map} min={30} max={140} unit=" mmHg" onChange={setc('map')} />
          <Slider label="CVP" value={c.cvp} min={0} max={30} unit=" mmHg" onChange={setc('cvp')} />
          <Slider label="Mean PAP" value={c.mpap} min={8} max={70} unit=" mmHg" onChange={setc('mpap')} />
          <Slider label="PCWP" value={c.pcwp} min={2} max={40} unit=" mmHg" onChange={setc('pcwp')} />
          <Slider label="Hemoglobin" value={c.hb} min={5} max={20} step={0.5} unit=" g/dL" onChange={setc('hb')} />
          <Slider label="SaO2" value={c.sao2} min={70} max={100} unit="%" onChange={setc('sao2')} />
          <Slider label="SvO2" value={c.svo2} min={20} max={90} unit="%" onChange={setc('svo2')} />
          <Slider label="VO2 index" value={c.vo2i} min={80} max={200} step={5} unit=" mL/min/m²" onChange={setc('vo2i')} hint="125 is a common assumed value: errors are large and unpredictable; measure it when you can" />
          <Slider label="Height" value={c.ht} min={50} max={210} unit=" cm" onChange={setc('ht')} />
          <Slider label="Weight" value={c.wt} min={3} max={160} unit=" kg" onChange={setc('wt')} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
          <Stat label="BSA (Mosteller)" value={`${f2(area)} m²`} />
          <Stat label="CaO2 / CvO2" value={`${f1(ca)} / ${f1(cv)}`} />
          <Stat label="Fick CO" value={`${f1(coF)} L/min`} />
          <Stat label="CI" value={`${f1(ci)} L/min/m²`} tone={ci < 2.2 ? RED : undefined} />
          <Stat label="SVR" value={`${f1(svrWU)} WU`} />
          <Stat label="SVR" value={`${f0(P.wuToDyn(svrWU))} dyn`} />
          <Stat label="PVR" value={`${f1(pvrWU)} WU`} tone={pvrWU > 2 ? RED : undefined} />
          <Stat label="DO2" value={`${f0(P.do2(ca, coF))} mL/min`} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">CO = VO2 / [(CaO2 − CvO2) × 10]; CaO2 = 1.34 × Hb × SaO2 + 0.003 × PaO2. SVR = (MAP − CVP)/CO and PVR = (mPAP − PCWP)/CO in Wood units; × 80 for dyn·s·cm⁻⁵. PVRI is in WU·m² (multiply, do not divide, by BSA).</p>
      </details>
    </Frame>
  );
}

/* ───────────────────────── 7. JVP waveform */

const JVP_INFO: Record<P.JvpKey, { l: string; tone: Tone; text: string }> = {
  normal: { l: 'Normal', tone: 'ok', text: 'Two crests per beat: a (atrial contraction, just before the carotid pulse) and v (venous filling at the end of systole). x descent = atrial relaxation in systole; y descent = tricuspid opening. The level falls on inspiration.' },
  af: { l: 'Atrial fibrillation', tone: 'warn', text: 'No coordinated atrial contraction: the a wave and most of the x descent disappear; the v wave and y descent remain. The rhythm of the pulse is irregularly irregular.' },
  chb: { l: 'Complete heart block', tone: 'stop', text: 'Atria and ventricles beat independently. When atrial contraction falls during ventricular systole the atrium squeezes against a closed tricuspid valve: an intermittent cannon a wave. Regular cannon waves suggest junctional rhythm or VT with retrograde conduction.' },
  tr: { l: 'Severe TR', tone: 'stop', text: 'The regurgitant jet fills the right atrium in systole: a giant c-v wave replaces the x descent (Lancisi sign), followed by a steep y descent.' },
  constriction: { l: 'Constriction', tone: 'stop', text: 'High JVP with a steep, deep y descent (rapid early filling halted abruptly by the rigid pericardium) and a prominent x. Kussmaul sign: the JVP rises on inspiration (toggle it). Kussmaul is also seen in restrictive cardiomyopathy, massive PE, RV infarction and tricuspid stenosis.' },
  tamponade: { l: 'Tamponade', tone: 'stop', text: 'High JVP with a preserved x descent but an absent y descent: the fluid-filled pericardium prevents early diastolic filling. Pair it with pulsus paradoxus. Kussmaul sign is not a feature of tamponade alone.' },
};
function JvpWave() {
  const [k, setK] = useState<P.JvpKey>('normal');
  const [insp, setInsp] = useState(false);
  const hr = k === 'chb' ? 40 : 72;
  const T = 60 / hr;
  const span = 3 * T;
  const clock = useClock(span, 0.5);
  const W = 560, L = 40, R = 10;
  const xs = (t: number) => L + (t / span) * (W - L - R);
  const yJ = (h: number) => 150 - h * 13;
  const yE = (mv: number) => 205 - mv * 22;
  const jPath = useMemo(() => Array.from({ length: 481 }, (_, i) => { const t = (i / 480) * span; return `${i ? 'L' : 'M'}${xs(t).toFixed(1)},${yJ(P.jvpAt(k, t, T, insp)).toFixed(1)}`; }).join(' '),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [k, insp, span, T]);
  const ePath = useMemo(() => Array.from({ length: 481 }, (_, i) => {
    const t = (i / 480) * span;
    let v = P.ecgAt(t, T, { p: k !== 'chb' && k !== 'af' });
    if (k === 'chb') { const Ta = T * 0.62; const xa = (((t - 0.03) % Ta) + Ta) % Ta; v += 0.15 * Math.exp(-((xa - Ta * 0.42) ** 2) / (2 * 0.022 ** 2)); }
    if (k === 'af') v += 0.04 * Math.sin(t * 2 * Math.PI * 6.3) * Math.sin(t * 2 * Math.PI * 1.1);
    return `${i ? 'L' : 'M'}${xs(t).toFixed(1)},${yE(v).toFixed(1)}`;
  }).join(' '),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [k, span, T]);
  const marks: [number, string][] = k === 'tr' ? [[0.93, 'a'], [0.3, 'cv'], [0.56, 'y']] : k === 'af' ? [[0.06, 'c'], [0.42, 'v'], [0.56, 'y']] : k === 'chb' ? [] : [[0.93, 'a'], [0.06, 'c'], [0.24, 'x'], [0.42, 'v'], [k === 'constriction' ? 0.53 : 0.56, 'y']];
  const info = JVP_INFO[k];
  return (
    <Frame id="jvp-wave" title="Jugular venous pulse" sub="The JVP is a manometer on the right atrium. Each wave is a cardiac-cycle event; each abnormality is a lesion you can name at the bedside." src={['ph-chua', 'ph-delrio', 'ph-kearns']}>
      <Chips label="Pattern" active={k} onPick={setK} items={(Object.keys(JVP_INFO) as P.JvpKey[]).map((v) => ({ v, l: JVP_INFO[v].l }))} />
      <div className="mt-3 min-w-0 overflow-x-auto">
        <svg viewBox={`0 0 ${W} 230`} className="h-auto w-full min-w-[460px]" role="img" aria-label={`JVP waveform, ${info.l}, with ECG`}>
          <g className="text-muted-foreground" fontSize={9}>
            {[0, 3, 6, 9].map((h) => <g key={`jh${h}`}><line x1={L} x2={W - R} y1={yJ(h)} y2={yJ(h)} stroke="currentColor" strokeOpacity={0.12} /><text x={L - 4} y={yJ(h) + 3} textAnchor="end" fill="currentColor">{h}</text></g>)}
            <text x={12} y={100} transform="rotate(-90 12 100)" textAnchor="middle" fill="currentColor">cm above sternal angle</text>
            <line x1={L} x2={W - R} y1={yJ(3)} y2={yJ(3)} stroke={AMBER} strokeDasharray="4 3" />
            <text x={W - R - 2} y={yJ(3) - 3} textAnchor="end" fill={AMBER}>upper limit of normal ≈ 3 cm</text>
          </g>
          <path d={jPath} fill="none" stroke={BLUE} strokeWidth={2} />
          <path d={ePath} fill="none" stroke="currentColor" className="text-foreground" strokeWidth={1.1} />
          {[0, 1, 2].map((b) => marks.map(([x, l]) => (
            <text key={`m${b}${l}`} x={xs(b * T + x * T)} y={yJ(P.jvpAt(k, b * T + x * T, T, insp)) - 7} fontSize={10} fontWeight={700} textAnchor="middle" fill="currentColor" className="text-foreground">{l}</text>
          )))}
          <line x1={xs(clock.t)} x2={xs(clock.t)} y1={20} y2={225} stroke={RED} strokeWidth={1.2} />
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <PlayButton playing={clock.playing} onToggle={() => clock.setPlaying(!clock.playing)} />
        <div className="min-w-[220px] flex-1"><Toggle label="Inspiration" on={insp} onChange={setInsp} hint={k === 'constriction' ? 'Kussmaul: JVP rises' : 'Normal: JVP falls'} /></div>
      </div>
      <div className="mt-3"><Verdict tone={info.tone} title={info.l}>{info.text}</Verdict></div>
      <p className="mt-2 text-xs text-muted-foreground">Measure the vertical height of the top of the pulsation above the sternal angle at whatever trunk angle brings it into view; about 3 cm is the upper limit of normal. The sternal angle sits 8-10 cm above the mid-right atrium, more than the classic 5 cm. A rise that persists beyond 10 s of firm abdominal pressure is a positive abdominojugular test.</p>
    </Frame>
  );
}

/* ───────────────────────── 8. Phonocardiogram */

const LESION_INFO: Record<P.Lesion, { l: string; timing: string; where: string; detail: string }> = {
  normal: { l: 'Normal', timing: 'S1 and S2 only', where: 'S1 loudest at the apex, S2 at the base', detail: 'S1 = mitral then tricuspid closure. S2 = aortic (A2) then pulmonic (P2) closure; the split widens on inspiration because more venous return lengthens RV ejection and the low-impedance pulmonary bed delays P2.' },
  as: { l: 'Aortic stenosis', timing: 'Midsystolic, crescendo-decrescendo', where: 'Right upper sternal border, radiating to the carotids', detail: 'Harsh. The more severe, the later the peak and the softer A2; S2 may become single or paradoxically split. An ejection click points to a mobile bicuspid valve. No single maneuver identifies AS; the diagnosis is by exclusion (Lembo).' },
  hcm: { l: 'Obstructive HCM', timing: 'Midsystolic, crescendo-decrescendo', where: 'Left lower sternal border and apex', detail: 'The only common systolic murmur that gets LOUDER with Valsalva (sensitivity 65%, specificity 96%) and squat-to-stand (95/84), and softer with stand-to-squat, passive leg raise and handgrip: a smaller LV narrows the outflow tract.' },
  mr: { l: 'Mitral regurgitation', timing: 'Holosystolic, plateau', where: 'Apex, radiating to the left axilla', detail: 'High-pitched and blowing, it starts with S1 and may run through A2. Louder with handgrip (68/92) and transient arterial occlusion (78/100), softer with amyl nitrite (80/90). An S3 with a short rumble means severe MR (high diastolic flow).' },
  mvp: { l: 'Mitral valve prolapse', timing: 'Mid-systolic click, then late systolic murmur', where: 'Apex', detail: 'Anything that makes the LV smaller (standing, Valsalva) moves the click earlier and lengthens the murmur; squatting moves it later and shortens or abolishes it.' },
  vsd: { l: 'Ventricular septal defect', timing: 'Holosystolic, harsh', where: 'Left lower sternal border, widely across the precordium', detail: 'Responds to maneuvers in parallel with MR. Any holosystolic murmur in a child is pathologic.' },
  ar: { l: 'Aortic regurgitation', timing: 'Early diastolic, decrescendo', where: 'Left sternal border, 3rd-4th space; patient sitting forward, breath held in expiration', detail: 'High-pitched and blowing, starting right at A2. A mid-diastolic apical rumble (Austin Flint) may accompany severe AR. Wide pulse pressure from a large stroke volume and low diastolic pressure.' },
  ms: { l: 'Mitral stenosis', timing: 'Opening snap, then mid-diastolic rumble with presystolic accentuation', where: 'Apex, with the bell, patient in left lateral decubitus', detail: 'Loud S1 while the leaflets are pliable. The shorter the A2-opening snap interval, the higher the LA pressure; under about 70 ms suggests severe MS. Presystolic accentuation comes from atrial contraction.' },
  asd: { l: 'Atrial septal defect', timing: 'Fixed split S2, systolic ejection murmur', where: 'Left upper sternal border', detail: 'The murmur is increased flow across the pulmonic valve, not flow through the defect. The split stays the same in inspiration and expiration. A large shunt adds a tricuspid flow rumble.' },
  pda: { l: 'Patent ductus arteriosus', timing: 'Continuous ("machinery"), peaking around S2', where: 'Left infraclavicular area', detail: 'Aortic pressure exceeds pulmonary pressure in systole and diastole, so flow and murmur continue through S2. A continuous murmur is pathologic except for the venous hum.' },
  ps: { l: 'Pulmonic stenosis', timing: 'Systolic ejection murmur after an ejection click', where: 'Left upper sternal border', detail: 'S2 is widely split; the murmur is louder with inspiration as right-sided murmurs are. The pulmonic ejection click is the exception that gets softer on inspiration.' },
  stills: { l: "Still's (innocent) murmur", timing: 'Early to midsystolic, short, grade 1-2', where: 'Between the left lower sternal border and the apex', detail: 'Low-pitched, musical or vibratory, typical at age 3-6 years. Softer or gone on standing; normal S2 splitting; no click. Disappearance of a murmur on standing has a 98% positive predictive value for an innocent murmur in children 2 years and older.' },
};

function Phonocardiogram() {
  const [lesion, setLesion] = useState<P.Lesion>('as');
  const [insp, setInsp] = useState(false);
  const [s3, setS3] = useState(false);
  const [s4, setS4] = useState(false);
  const [hr, setHr] = useState(70);
  const [audioOn, setAudioOn] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const srcRef = useRef<AudioBufferSourceNode | null>(null);
  const pcg = useMemo(() => P.phonocardiogram({ lesion, inspiration: insp, s3, s4, hr }), [lesion, insp, s3, s4, hr]);
  const T = pcg.T;
  const span = 2 * T;
  const audioOk = typeof window !== 'undefined' && typeof (window as unknown as { AudioContext?: unknown }).AudioContext === 'function';
  const stopAudio = () => { try { srcRef.current?.stop(); } catch { /* already stopped */ } srcRef.current = null; setAudioOn(false); };
  useEffect(() => () => { try { srcRef.current?.stop(); } catch { /* noop */ } ctxRef.current?.close().catch(() => undefined); }, []);
  useEffect(() => { if (audioOn) stopAudio(); /* restart needed after a change */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pcg]);
  const playAudio = () => {
    if (!audioOk) return;
    if (!ctxRef.current) ctxRef.current = new AudioContext();
    const ctx = ctxRef.current;
    const sr = ctx.sampleRate;
    const n = Math.max(1, Math.round(span * sr));
    const buf = ctx.createBuffer(1, n, sr);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = Math.max(-1, Math.min(1, pcg.signal(i / sr) * 0.6));
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true; src.connect(ctx.destination); src.start();
    srcRef.current = src; setAudioOn(true);
  };
  // ECG paper: 25 mm/s, 10 mm/mV
  const mmPerS = 25;
  const W = 600;
  const pxPerMm = (W - 20) / (span * mmPerS + 6);
  const x0 = 10 + 6 * pxPerMm; // after calibration pulse
  const xs = (t: number) => x0 + t * mmPerS * pxPerMm;
  const ecgBase = 70, pcgBase = 170;
  const yE = (mv: number) => ecgBase - mv * 10 * pxPerMm;
  const gridW = W, gridH = 110;
  const minor: number[] = [], major: number[] = [];
  for (let mm = 0; mm * pxPerMm <= gridW; mm++) (mm % 5 ? minor : major).push(10 + mm * pxPerMm);
  const hMinor: number[] = [], hMajor: number[] = [];
  for (let mm = 0; mm * pxPerMm <= gridH; mm++) (mm % 5 ? hMinor : hMajor).push(10 + mm * pxPerMm);
  const ecg = Array.from({ length: 601 }, (_, i) => { const t = (i / 600) * span; return `${i ? 'L' : 'M'}${xs(t).toFixed(1)},${yE(P.ecgAt(t, T, { wideQrs: false })).toFixed(1)}`; }).join(' ');
  const sig = Array.from({ length: 1501 }, (_, i) => { const t = (i / 1500) * span; return `${i ? 'L' : 'M'}${xs(t).toFixed(1)},${(pcgBase - pcg.signal(t) * 28).toFixed(1)}`; }).join(' ');
  const envTop = Array.from({ length: 301 }, (_, i) => { const t = (i / 300) * span; return [xs(t), pcgBase - pcg.envelope(t) * 30] as [number, number]; });
  const envPath = `M${envTop.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' L')} L${xs(span).toFixed(1)},${pcgBase} L${xs(0).toFixed(1)},${pcgBase} Z`;
  const info = LESION_INFO[lesion];
  return (
    <Frame id="phonocardiogram" title="Phonocardiogram synced to the ECG" sub="Choose a lesion: the tool draws S1, A2 and P2 (watch the split move with respiration), extra sounds and the murmur shape on standard ECG paper (25 mm/s, 10 mm/mV)." src={['ph-lembo', 'ph-chatterjee', 'ph-sm25', 'ph-ford', 'ph-menashe']}>
      <Chips label="Lesion" active={lesion} onPick={setLesion} items={(Object.keys(LESION_INFO) as P.Lesion[]).map((v) => ({ v, l: LESION_INFO[v].l }))} />
      <div className="mt-3 min-w-0 overflow-x-auto">
        <svg viewBox={`0 0 ${W} 215`} className="h-auto w-full min-w-[480px]" role="img" aria-label={`Phonocardiogram for ${info.l} with ECG`}>
          {minor.map((x) => <line key={`vm${x.toFixed(2)}`} x1={x} x2={x} y1={10} y2={10 + gridH} stroke="hsl(0 70% 60% / .25)" strokeWidth={0.5} />)}
          {major.map((x) => <line key={`vM${x.toFixed(2)}`} x1={x} x2={x} y1={10} y2={10 + gridH} stroke="hsl(0 70% 60% / .5)" strokeWidth={0.8} />)}
          {hMinor.map((y) => <line key={`hm${y.toFixed(2)}`} x1={10} x2={gridW} y1={y} y2={y} stroke="hsl(0 70% 60% / .25)" strokeWidth={0.5} />)}
          {hMajor.map((y) => <line key={`hM${y.toFixed(2)}`} x1={10} x2={gridW} y1={y} y2={y} stroke="hsl(0 70% 60% / .5)" strokeWidth={0.8} />)}
          <path d={`M${10 + pxPerMm},${ecgBase} L${10 + pxPerMm},${yE(1)} L${10 + 5 * pxPerMm},${yE(1)} L${10 + 5 * pxPerMm},${ecgBase}`} fill="none" stroke="currentColor" className="text-foreground" strokeWidth={1.2} />
          <path d={ecg} fill="none" stroke="currentColor" className="text-foreground" strokeWidth={1.2} />
          <path d={envPath} fill="hsl(38 92% 50% / .18)" />
          <path d={sig} fill="none" stroke={AMBER} strokeWidth={0.9} />
          <line x1={10} x2={W} y1={pcgBase} y2={pcgBase} stroke="currentColor" className="text-muted-foreground" strokeOpacity={0.4} />
          {[0, 1].map((b) => pcg.events.map((ev) => (
            <g key={`e${b}${ev.name}`}>
              <line x1={xs(ev.t + b * T)} x2={xs(ev.t + b * T)} y1={130} y2={pcgBase + 30} stroke="currentColor" className="text-muted-foreground" strokeOpacity={0.4} strokeDasharray="2 2" />
              <text x={xs(ev.t + b * T)} y={208} fontSize={9} textAnchor="middle" fontWeight={700} fill="currentColor" className="text-foreground">{ev.name}</text>
            </g>
          )))}
        </svg>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <Toggle label="Inspiration" on={insp} onChange={setInsp} hint="Watch A2-P2" />
        <Slider label="Heart rate" value={hr} min={50} max={140} step={5} unit=" bpm" onChange={setHr} />
        <Toggle label="Add S3" on={s3} onChange={setS3} hint="Rapid-filling sound: normal under ~40 y; in adults HF or volume overload" />
        <Toggle label="Add S4" on={s4} onChange={setS4} hint="Atrial sound into a stiff ventricle; needs sinus rhythm" />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {audioOk ? (
          <Button variant="outline" onClick={() => (audioOn ? stopAudio() : playAudio())} aria-label={audioOn ? 'Stop sound' : 'Play sound'}>
            {audioOn ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />} {audioOn ? 'Stop sound' : 'Play sound'}
          </Button>
        ) : <span className="text-xs text-muted-foreground">Sound playback is not available in this browser.</span>}
        <span className="text-xs text-muted-foreground">Synthesised, low-pitched: headphones help. Nothing plays until you tap.</span>
      </div>
      <div className="mt-3"><Verdict tone={lesion === 'normal' || lesion === 'stills' ? 'ok' : 'info'} title={`${info.l}: ${info.timing}`}><b>Where:</b> {info.where}. {info.detail}</Verdict></div>
    </Frame>
  );
}

/* ───────────────────────── 9. Dynamic maneuvers */

type Man = 'valsalva' | 'stand' | 'squat' | 'leg' | 'handgrip' | 'occlusion' | 'amyl' | 'insp';
type MLes = 'as' | 'hcm' | 'mr' | 'vsd' | 'mvp' | 'ar' | 'ms' | 'tr';
const MAN_INFO: Record<Man, { l: string; effect: string }> = {
  valsalva: { l: 'Valsalva (strain phase)', effect: 'Raised intrathoracic pressure cuts venous return: preload and LV size fall.' },
  stand: { l: 'Squat to stand', effect: 'Blood pools in the legs: preload and LV size fall.' },
  squat: { l: 'Stand to squat', effect: 'Venous return and afterload both rise: LV size rises.' },
  leg: { l: 'Passive leg raise', effect: 'Venous return rises: preload and LV size rise.' },
  handgrip: { l: 'Sustained handgrip', effect: 'Afterload (arterial pressure) and heart rate rise.' },
  occlusion: { l: 'Transient arterial occlusion', effect: 'Cuffs on both arms above systolic pressure for 20 s raise afterload.' },
  amyl: { l: 'Amyl nitrite inhalation', effect: 'Arterial vasodilation drops afterload, then reflex tachycardia raises flow.' },
  insp: { l: 'Inspiration', effect: 'More venous return to the right heart (Carvallo sign for TR).' },
};
const MAN_LES: Record<MLes, string> = { as: 'Aortic stenosis', hcm: 'Obstructive HCM', mr: 'Mitral regurgitation', vsd: 'VSD', mvp: 'MVP (click-murmur)', ar: 'Aortic regurgitation', ms: 'Mitral stenosis', tr: 'Tricuspid regurgitation' };
/** +1 louder (MVP: earlier and longer), −1 softer (MVP: later and shorter), 0 little change. */
const MAN_TABLE: Record<Man, Record<MLes, number>> = {
  valsalva: { as: -1, hcm: 1, mr: -1, vsd: -1, mvp: 1, ar: -1, ms: -1, tr: -1 },
  stand: { as: -1, hcm: 1, mr: -1, vsd: -1, mvp: 1, ar: -1, ms: -1, tr: -1 },
  squat: { as: 1, hcm: -1, mr: 1, vsd: 1, mvp: -1, ar: 1, ms: 1, tr: 1 },
  leg: { as: 1, hcm: -1, mr: 1, vsd: 1, mvp: -1, ar: 1, ms: 1, tr: 1 },
  handgrip: { as: -1, hcm: -1, mr: 1, vsd: 1, mvp: -1, ar: 1, ms: 1, tr: 0 },
  occlusion: { as: 0, hcm: -1, mr: 1, vsd: 1, mvp: -1, ar: 1, ms: 0, tr: 0 },
  amyl: { as: 1, hcm: 1, mr: -1, vsd: -1, mvp: 1, ar: -1, ms: 1, tr: 1 },
  insp: { as: 0, hcm: 0, mr: 0, vsd: 0, mvp: 0, ar: 0, ms: 0, tr: 1 },
};
const MAN_WHY = (man: Man, les: MLes, v: number) => {
  if (les === 'hcm' && (man === 'valsalva' || man === 'stand' || man === 'amyl')) return 'Smaller LV cavity and/or lower afterload pull the septum and mitral leaflet together: more outflow obstruction.';
  if (les === 'hcm') return 'A fuller LV or higher afterload holds the outflow tract open: less obstruction.';
  if (les === 'mvp') return v > 0 ? 'A smaller LV lets the leaflets prolapse earlier in systole: click earlier, murmur longer.' : 'A larger LV delays prolapse: click later, murmur shorter.';
  if ((les === 'mr' || les === 'vsd' || les === 'ar') && (man === 'handgrip' || man === 'occlusion')) return 'Higher afterload drives more blood backward through the leak (or across the septum).';
  if ((les === 'mr' || les === 'vsd' || les === 'ar') && man === 'amyl') return 'Lower afterload favours forward flow, so less regurgitates.';
  if (les === 'tr' && man === 'insp') return 'Inspiration fills the right heart: right-sided murmurs get louder (100% sensitive, 88% specific in Lembo).';
  if (man === 'insp') return 'Left-sided murmurs do not increase with inspiration.';
  if (les === 'as' && (man === 'handgrip' || man === 'occlusion')) return man === 'handgrip' ? 'Higher afterload lowers the transvalvular gradient and flow.' : 'Little change.';
  if (les === 'as' && man === 'amyl') return 'Vasodilation and reflex tachycardia increase flow across the valve.';
  if (les === 'ms' && (man === 'handgrip' || man === 'amyl')) return 'Faster heart rate and higher flow raise the transmitral gradient.';
  if (v > 0) return 'More preload means more flow across the lesion.';
  if (v < 0) return 'Less preload means less flow across the lesion.';
  return 'Little change.';
};
const QUIZ: { les: MLes; mans: Man[] }[] = [
  { les: 'hcm', mans: ['valsalva', 'leg', 'handgrip'] }, { les: 'mr', mans: ['handgrip', 'amyl', 'insp'] }, { les: 'tr', mans: ['insp', 'valsalva', 'handgrip'] },
  { les: 'mvp', mans: ['stand', 'squat', 'handgrip'] }, { les: 'as', mans: ['valsalva', 'handgrip', 'amyl'] }, { les: 'ar', mans: ['handgrip', 'amyl', 'squat'] },
];
const QUIZ_CHOICES: MLes[][] = [['as', 'hcm', 'mr', 'mvp'], ['vsd', 'as', 'mr', 'hcm'], ['mr', 'tr', 'as', 'hcm'], ['hcm', 'mvp', 'as', 'mr'], ['hcm', 'mr', 'tr', 'as'], ['as', 'mr', 'ar', 'hcm']];
function MurmurManeuvers() {
  const [mode, setMode] = useState<'table' | 'quiz'>('table');
  const [man, setMan] = useState<Man>('valsalva');
  const [qi, setQi] = useState(0);
  const [pick, setPick] = useState<MLes | null>(null);
  const [score, setScore] = useState(0);
  const sym = (v: number, les: MLes) => (les === 'mvp' ? (v > 0 ? 'earlier, longer' : v < 0 ? 'later, shorter' : '↔') : v > 0 ? 'louder' : v < 0 ? 'softer' : '↔');
  const q = QUIZ[qi % QUIZ.length];
  const choices = QUIZ_CHOICES[qi % QUIZ.length];
  return (
    <Frame id="murmur-maneuvers" title="Dynamic auscultation" sub="Change preload or afterload and the murmur tells you what it is. Table mode explains each response; quiz mode gives you the responses and asks for the lesion." src={['ph-lembo', 'ph-chatterjee', 'ph-ford']}>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Mode">
        {(['table', 'quiz'] as const).map((md) => <button key={md} type="button" role="radio" aria-checked={mode === md} onClick={() => setMode(md)} className={cn('rounded-xl border px-3 py-1.5 text-sm', mode === md && 'border-primary bg-primary/10')}>{md === 'table' ? 'Explore' : 'Quiz'}</button>)}
      </div>
      {mode === 'table' ? (
        <div className="mt-3">
          <Chips label="Maneuver" active={man} onPick={setMan} items={(Object.keys(MAN_INFO) as Man[]).map((v) => ({ v, l: MAN_INFO[v].l }))} />
          <p className="mt-2 text-sm text-muted-foreground">{MAN_INFO[man].effect}</p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1 pr-2">Murmur</th><th className="py-1 pr-2">Response</th><th className="py-1">Why</th></tr></thead>
              <tbody aria-live="polite">
                {(Object.keys(MAN_LES) as MLes[]).map((les) => {
                  const v = MAN_TABLE[man][les];
                  return (
                    <tr key={les} className="border-t align-top">
                      <td className="py-1.5 pr-2 font-medium">{MAN_LES[les]}</td>
                      <td className={cn('py-1.5 pr-2 font-semibold', v > 0 ? 'text-rose-600 dark:text-rose-400' : v < 0 ? 'text-sky-600 dark:text-sky-400' : 'text-muted-foreground')}>{v > 0 ? '▲ ' : v < 0 ? '▼ ' : ''}{sym(v, les)}</td>
                      <td className="py-1.5 text-muted-foreground">{MAN_WHY(man, les, v)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Measured accuracy (Lembo 1988, 50 patients): inspiration for right-sided murmurs, Valsalva and squat-stand for HCM, handgrip, transient arterial occlusion and amyl nitrite for MR and VSD. AR, MS and some AS responses are standard teaching rather than measured in that study.</p>
        </div>
      ) : (
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>Case {(qi % QUIZ.length) + 1} of {QUIZ.length}</span><span>{score} right</span></div>
          <div className="rounded-xl border-2 border-dashed p-3 text-sm">
            A systolic or diastolic murmur responds like this:
            <ul className="mt-1 list-disc pl-5">{q.mans.map((mm) => <li key={mm}><b>{MAN_INFO[mm].l}:</b> {sym(MAN_TABLE[mm][q.les], q.les)}</li>)}</ul>
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {choices.map((cl) => (
              <button key={cl} type="button" disabled={!!pick} onClick={() => { setPick(cl); if (cl === q.les) setScore((s) => s + 1); }}
                className={cn('rounded-xl border p-2 text-left text-sm transition', !pick && 'hover:border-primary', pick && cl === q.les && 'ring-2 ring-emerald-500', pick === cl && cl !== q.les && 'ring-2 ring-rose-500')}>{MAN_LES[cl]}</button>
            ))}
          </div>
          {pick && (
            <div className="mt-2" aria-live="polite">
              <Verdict tone={pick === q.les ? 'ok' : 'stop'} title={pick === q.les ? 'Right' : `It is ${MAN_LES[q.les]}`}>{q.mans.map((mm) => MAN_WHY(mm, q.les, MAN_TABLE[mm][q.les])).join(' ')}</Verdict>
              <div className="mt-2 flex justify-end"><Button onClick={() => { setQi((i) => i + 1); setPick(null); }}>Next case</Button></div>
            </div>
          )}
        </div>
      )}
    </Frame>
  );
}

/* ───────────────────────── 10. Splitting of S2 */

type SplitKey = 'physiologic' | 'wide' | 'fixed' | 'paradoxical';
const SPLIT: Record<SplitKey, { l: string; exp: number; insp: number; why: string; causes: string }> = {
  physiologic: { l: 'Physiologic', exp: 0, insp: 1, why: 'Inspiration increases venous return to the RV and lowers pulmonary impedance: RV ejection lasts longer, so P2 moves later and the split opens. In expiration A2 and P2 fuse into a single sound.', causes: 'Normal, best heard in children and young adults at the 2nd left intercostal space.' },
  wide: { l: 'Wide (persistent)', exp: 1, insp: 2, why: 'P2 is late all the time because RV activation or emptying is delayed; it still moves with respiration, so the split is present in expiration and wider in inspiration.', causes: 'Right bundle branch block, pulmonic stenosis, pulmonary hypertension; LV pre-excitation.' },
  fixed: { l: 'Fixed', exp: 1.6, insp: 1.6, why: 'The left-to-right atrial shunt keeps RV volume high in both phases and the two atria act as one chamber, so respiration no longer changes RV filling: the split stays the same.', causes: 'Atrial septal defect (also severe RV failure).' },
  paradoxical: { l: 'Paradoxical (reversed)', exp: -1.2, insp: -0.1, why: 'A2 comes after P2 because LV emptying or activation is delayed. Inspiration moves P2 later, toward A2, so the split NARROWS on inspiration and is heard in expiration.', causes: 'Left bundle branch block, RV pacing, RV premature beats, severe aortic stenosis; RV pre-excitation.' },
};
function SplitS2() {
  const [k, setK] = useState<SplitKey>('physiologic');
  const [insp, setInsp] = useState(false);
  const sp = SPLIT[k];
  const row = (val: number, label: string, y: number, active: boolean) => {
    const s1 = 40, a2Base = 250, unit = 22;
    const a2 = val < 0 ? a2Base - val * unit : a2Base;
    const p2 = val < 0 ? a2Base : a2Base + val * unit;
    const single = Math.abs(val) < 0.2;
    return (
      <g key={label} opacity={active ? 1 : 0.45}>
        <text x={4} y={y + 4} fontSize={10} fill="currentColor" className="text-foreground" fontWeight={active ? 700 : 400}>{label}</text>
        <line x1={90} x2={400} y1={y} y2={y} stroke="currentColor" className="text-muted-foreground" strokeOpacity={0.3} />
        <rect x={s1 + 60} y={y - 14} width={6} height={28} rx={2} fill="currentColor" className="text-foreground" />
        <text x={s1 + 63} y={y - 18} fontSize={9} textAnchor="middle" fill="currentColor" className="text-foreground">S1</text>
        {single ? (
          <g><rect x={a2 + 60} y={y - 14} width={7} height={28} rx={2} fill={BLUE} /><text x={a2 + 63} y={y - 18} fontSize={9} textAnchor="middle" fill={BLUE}>S2 (single)</text></g>
        ) : (
          <g>
            <rect x={a2 + 60} y={y - 14} width={6} height={28} rx={2} fill={RED} /><text x={a2 + 63} y={y - 18} fontSize={9} textAnchor="middle" fill={RED}>A2</text>
            <rect x={p2 + 60} y={y - 10} width={6} height={20} rx={2} fill={BLUE} /><text x={p2 + 63} y={y - 18} fontSize={9} textAnchor="middle" fill={BLUE}>P2</text>
          </g>
        )}
      </g>
    );
  };
  return (
    <Frame id="split-s2" title="Splitting of the second heart sound" sub="Toggle breathing and compare the four patterns. The question is always: when does P2 move, and which component comes first?" src={['ph-sm25', 'ph-ford']}>
      <Chips label="Pattern" active={k} onPick={setK} items={(Object.keys(SPLIT) as SplitKey[]).map((v) => ({ v, l: SPLIT[v].l }))} />
      <div className="mt-3 min-w-0 overflow-x-auto">
        <svg viewBox="0 0 420 120" className="h-auto w-full min-w-[340px]" role="img" aria-label={`S2 splitting, ${sp.l}, expiration and inspiration (schematic timing)`}>
          {row(sp.exp, 'Expiration', 40, !insp)}
          {row(sp.insp, 'Inspiration', 95, insp)}
        </svg>
      </div>
      <div className="mt-2"><Toggle label={insp ? 'Inspiration (tap for expiration)' : 'Expiration (tap for inspiration)'} on={insp} onChange={setInsp} /></div>
      <div className="mt-3"><Verdict tone={k === 'physiologic' ? 'ok' : 'warn'} title={sp.l}>{sp.why} <b>Causes:</b> {sp.causes}</Verdict></div>
      <p className="mt-2 text-xs text-muted-foreground">Schematic spacing, not to scale. A loud P2 (louder than A2 at the pulmonic area) suggests pulmonary hypertension.</p>
    </Frame>
  );
}

/* ───────────────────────── 11. Auscultation map */

type Area = 'aortic' | 'pulmonic' | 'erb' | 'tricuspid' | 'mitral';
const AREAS: Record<Area, { l: string; where: string; x: number; y: number; hears: string }> = {
  aortic: { l: 'Aortic', where: '2nd right intercostal space, right sternal border', x: 128, y: 104, hears: 'A2; aortic stenosis (radiating to the carotids); aortic sclerosis.' },
  pulmonic: { l: 'Pulmonic', where: '2nd left intercostal space, left sternal border', x: 172, y: 104, hears: 'S2 splitting and P2 loudness; pulmonic stenosis; ASD flow murmur; pulmonary flow murmur; PDA just above and lateral (infraclavicular).' },
  erb: { l: "Erb's point", where: '3rd left intercostal space, left sternal border', x: 174, y: 134, hears: 'Aortic regurgitation (sitting forward, end-expiration); often where both S1 and S2 are heard well.' },
  tricuspid: { l: 'Tricuspid', where: '4th-5th left intercostal space, lower left sternal border', x: 168, y: 170, hears: 'Tricuspid regurgitation (louder on inspiration), VSD, obstructive HCM, Still\'s murmur.' },
  mitral: { l: 'Mitral (apex)', where: '5th intercostal space, midclavicular line', x: 214, y: 186, hears: 'S1, S3, S4; mitral regurgitation (to the axilla); MVP click; mitral stenosis rumble with the bell in left lateral decubitus.' },
};
type MapLes = 'as' | 'ar' | 'mr' | 'ms' | 'hcm' | 'vsd' | 'tr' | 'ps' | 'asd' | 'pda' | 'stills' | 'hum';
const MAP_LES: Record<MapLes, { l: string; area: Area | 'infraL' | 'infraR'; to?: { x: number; y: number; l: string }; note: string }> = {
  as: { l: 'Aortic stenosis', area: 'aortic', to: { x: 118, y: 30, l: 'carotids' }, note: 'Harsh midsystolic crescendo-decrescendo with a slow-rising carotid pulse.' },
  ar: { l: 'Aortic regurgitation', area: 'erb', to: { x: 205, y: 180, l: 'toward apex (Austin Flint rumble)' }, note: 'Early decrescendo diastolic, high-pitched; diaphragm, patient sitting forward in held expiration.' },
  mr: { l: 'Mitral regurgitation', area: 'mitral', to: { x: 268, y: 170, l: 'left axilla' }, note: 'Holosystolic, blowing; diaphragm.' },
  ms: { l: 'Mitral stenosis', area: 'mitral', note: 'Localised low rumble after an opening snap; bell, left lateral decubitus.' },
  hcm: { l: 'Obstructive HCM', area: 'tricuspid', note: 'Midsystolic at the lower left sternal border and apex; louder with Valsalva and standing.' },
  vsd: { l: 'VSD', area: 'tricuspid', to: { x: 240, y: 150, l: 'across the precordium' }, note: 'Harsh holosystolic, often with a thrill when the defect is small.' },
  tr: { l: 'Tricuspid regurgitation', area: 'tricuspid', note: 'Holosystolic; louder on inspiration (Carvallo sign); look for a giant cv wave in the JVP.' },
  ps: { l: 'Pulmonic stenosis', area: 'pulmonic', to: { x: 205, y: 60, l: 'left neck and back' }, note: 'Ejection murmur after a click; wide split S2.' },
  asd: { l: 'ASD', area: 'pulmonic', note: 'Soft ejection murmur from pulmonary flow plus a fixed split S2.' },
  pda: { l: 'PDA', area: 'infraL', note: 'Continuous machinery murmur below the left clavicle.' },
  stills: { l: "Still's murmur", area: 'tricuspid', to: { x: 210, y: 184, l: 'toward apex' }, note: 'Musical, vibratory, grade 1-2, softer standing; age 3-6 years.' },
  hum: { l: 'Venous hum', area: 'infraR', note: 'Continuous, louder in diastole, above and below the clavicles; only upright; gone supine or with light jugular compression.' },
};
function AuscultationMap() {
  const [area, setArea] = useState<Area>('aortic');
  const [les, setLes] = useState<MapLes | null>(null);
  const L = les ? MAP_LES[les] : null;
  const pos = (a: MapLes) => { const ar = MAP_LES[a].area; return ar === 'infraL' ? { x: 188, y: 78 } : ar === 'infraR' ? { x: 112, y: 70 } : AREAS[ar]; };
  return (
    <Frame id="auscultation-map" title="Where to listen" sub="Tap an area to see what it hears best, or a lesion to see where it is loudest and where it radiates." src={['ph-chatterjee', 'ph-ford', 'ph-menashe', 'ph-lembo']}>
      <div className="grid gap-4 md:grid-cols-[minmax(0,320px)_1fr]">
        <svg viewBox="0 0 300 300" className="mx-auto h-auto w-full max-w-[320px]" role="img" aria-label="Chest diagram with the five auscultation areas">
          <g className="text-muted-foreground" stroke="currentColor" fill="none" strokeOpacity={0.5}>
            <path d="M120 18 Q150 8 180 18 L182 50 Q240 56 272 92 L262 290 L38 290 L28 92 Q60 56 118 50 Z" />
            <path d="M118 50 Q100 64 70 70 M182 50 Q200 64 230 70" />
            <rect x={142} y={66} width={16} height={150} rx={6} />
            {[90, 120, 150, 180, 210].map((y) => <g key={`rib${y}`}><path d={`M142 ${y} Q100 ${y + 6} 60 ${y + 24}`} strokeOpacity={0.25} /><path d={`M158 ${y} Q200 ${y + 6} 240 ${y + 24}`} strokeOpacity={0.25} /></g>)}
            <path d="M150 140 Q200 130 236 190 Q190 235 150 210 Q130 180 150 140" strokeOpacity={0.35} strokeDasharray="3 3" />
          </g>
          {L && (
            <g>
              <circle cx={pos(les!).x} cy={pos(les!).y} r={20} fill="hsl(0 70% 52% / .25)" />
              {L.to && <path d={`M${pos(les!).x},${pos(les!).y} L${L.to.x},${L.to.y}`} stroke={RED} strokeWidth={2.5} markerEnd="url(#ph-arrow)" />}
              {L.to && <text x={L.to.x} y={L.to.y - 6} fontSize={10} textAnchor="middle" fill={RED} fontWeight={700}>{L.to.l}</text>}
            </g>
          )}
          <defs><marker id="ph-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill={RED} /></marker></defs>
          {(Object.keys(AREAS) as Area[]).map((a) => (
            <g key={a} role="button" tabIndex={0} aria-label={`${AREAS[a].l} area`} onClick={() => { setArea(a); setLes(null); }} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setArea(a); setLes(null); } }} className="cursor-pointer">
              <circle cx={AREAS[a].x} cy={AREAS[a].y} r={11} fill={area === a && !les ? BLUE : 'hsl(215 75% 55% / .2)'} stroke={BLUE} strokeWidth={1.5} />
              <text x={AREAS[a].x} y={AREAS[a].y + 3.5} fontSize={9} textAnchor="middle" fontWeight={700} fill="currentColor" className="text-foreground">{AREAS[a].l[0]}</text>
            </g>
          ))}
        </svg>
        <div className="min-w-0 space-y-3">
          <Chips label="Lesion" active={les ?? undefined} onPick={(v) => setLes(v)} items={(Object.keys(MAP_LES) as MapLes[]).map((v) => ({ v, l: MAP_LES[v].l }))} />
          <div aria-live="polite">
            {L ? (
              <Verdict tone="info" title={`${L.l}: loudest at ${L.area === 'infraL' ? 'the left infraclavicular area' : L.area === 'infraR' ? 'the right supraclavicular and infraclavicular area' : AREAS[L.area].l.toLowerCase() + ' area'}`}>{L.note}{L.to ? ` Radiates to ${L.to.l}.` : ''}</Verdict>
            ) : (
              <Verdict tone="info" title={`${AREAS[area].l} area: ${AREAS[area].where}`}>{AREAS[area].hears}</Verdict>
            )}
          </div>
          <p className="text-xs text-muted-foreground">Diaphragm for high-pitched sounds (S1, S2, AR, MR); bell, lightly applied, for low-pitched ones (S3, S4, MS rumble). The areas name where a valve's sound is best heard, not where the valve sits.</p>
        </div>
      </div>
    </Frame>
  );
}


export const TOOLS_PHYSIO: Record<string, () => ReactElement> = {
  'wiggers': () => <Wiggers />,
  'pv-loop': () => <PvLoop />,
  'phase-order': () => <PhaseOrder />,
  'pac-trace': () => <PacTrace />,
  'starling-guyton': () => <StarlingGuyton />,
  'shock-profiles': () => <ShockProfiles />,
  'jvp-wave': () => <JvpWave />,
  'phonocardiogram': () => <Phonocardiogram />,
  'murmur-maneuvers': () => <MurmurManeuvers />,
  'split-s2': () => <SplitS2 />,
  'auscultation-map': () => <AuscultationMap />,
};
