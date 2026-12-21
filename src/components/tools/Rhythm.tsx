/* eslint-disable react-refresh/only-export-components */
import { useEffect, useId, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Pause, Play, Shuffle } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Tree, type TreeNode } from './Kit';
import { CalPulse, Chips, StripView, TwelveLeadView, BeatRow } from './Ecg';
import { Slider, Toggle, Segmented, Verdict } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import * as E from '@/lib/clinical/ecg';
import * as R from '@/lib/clinical/rhythm';

/* ═══════════════════════════ shared: strip + ladder on one sheet */

const BLUE = 'hsl(215 75% 55%)';
const VIOLET = 'hsl(265 60% 58%)';
const RED = 'hsl(0 70% 52%)';
const GREEN = 'hsl(150 60% 40%)';
const AMBER = 'hsl(38 92% 50%)';
const f0 = (v: number) => (Number.isFinite(v) ? Math.round(v).toString() : '–');

const prefersReduced = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Scrolling clock: returns the window start (ms) and play/pause. Stops on unmount, pauses when the page is hidden, starts paused with reduced motion. */
function useScroll(totalMs: number, windowMs: number) {
  const [playing, setPlaying] = useState(false);
  const [t0, setT0] = useState(0);
  const last = useRef<number | null>(null);
  const acc = useRef(0);
  useEffect(() => { setPlaying(!prefersReduced()); }, []);
  useEffect(() => {
    if (!playing || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;
    let raf = 0;
    const span = Math.max(1, totalMs - windowMs);
    const step = (ts: number) => {
      if (document.hidden) { last.current = null; raf = requestAnimationFrame(step); return; }
      if (last.current !== null) {
        acc.current += ts - last.current;
        if (acc.current > 40) { const d = acc.current; acc.current = 0; setT0((v) => (v + d) % span); }
      }
      last.current = ts;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); last.current = null; };
  }, [playing, totalMs, windowMs]);
  return { t0: Math.min(t0, Math.max(0, totalMs - windowMs)), playing, setPlaying, reset: () => setT0(0) };
}

const LEFT = 8;
const STRIP_H = 30;
const TIER = { a0: 32, a1: 38, av0: 38, av1: 49, v0: 49, v1: 55 };

/** One rung of the ladder (atria / AV junction / ventricles). */
function Rung({ r, X }: { r: R.Rung; X: (t: number) => number }) {
  const col = r.tag === 'capture' || r.tag === 'fusion' ? GREEN : r.origin === 'ventricle' ? RED : r.origin === 'junction' ? AMBER : r.dir === 'reentry' ? VIOLET : BLUE;
  const sw = 0.35;
  const out: ReactNode[] = [];
  const k = `${r.a ?? ''}-${r.v ?? ''}-${r.origin}`;
  if (r.a !== undefined && r.dir !== 'retro' && r.dir !== 'reentry') {
    const xa = X(r.a);
    out.push(<line key={`${k}A`} x1={xa} y1={TIER.a0} x2={xa + 0.8} y2={TIER.a1} stroke={r.tag === 'f' ? VIOLET : col} strokeWidth={sw} />);
    if (r.blockedAt !== undefined) {
      const f = E.clamp(r.blockedAt, 0.05, 1);
      const yb = TIER.av0 + f * (TIER.av1 - TIER.av0);
      const xb = xa + 0.8 + f * 3.2;
      out.push(<line key={`${k}B`} x1={xa + 0.8} y1={TIER.av0} x2={xb} y2={yb} stroke={col} strokeWidth={sw} />);
      out.push(<line key={`${k}Bb`} x1={xb - 0.9} y1={yb} x2={xb + 0.9} y2={yb} stroke={RED} strokeWidth={0.5} />);
    } else if (r.v !== undefined) {
      const xv = X(r.v);
      const pw = r.path === 'pathway';
      out.push(<line key={`${k}N`} x1={xa + 0.8} y1={TIER.av0} x2={xv} y2={TIER.av1} stroke={pw ? RED : col} strokeWidth={sw} strokeDasharray={pw ? '0.8 0.5' : undefined} />);
      out.push(<line key={`${k}V`} x1={xv} y1={TIER.v0} x2={xv + 1} y2={TIER.v1} stroke={col} strokeWidth={sw} />);
    }
  }
  if (r.dir === 'retro' && r.v !== undefined && r.a !== undefined) {
    const xv = X(r.v), xa = X(r.a);
    const pw = r.path === 'pathway';
    out.push(<line key={`${k}V`} x1={xv} y1={TIER.v1} x2={xv + 1} y2={TIER.v0} stroke={col} strokeWidth={sw} />);
    out.push(<line key={`${k}R`} x1={xv + 1} y1={TIER.av1} x2={xa} y2={TIER.av0} stroke={pw ? RED : BLUE} strokeWidth={sw} strokeDasharray={pw ? '0.8 0.5' : undefined} />);
    out.push(<line key={`${k}A`} x1={xa} y1={TIER.a0} x2={xa + 0.8} y2={TIER.a1} stroke={BLUE} strokeWidth={sw} />);
  }
  if (r.dir === 'reentry' && r.v !== undefined && r.a !== undefined) {
    const xv = X(r.v), xa = X(r.a), xf = X(r.from ?? r.v - 200);
    out.push(<line key={`${k}S`} x1={xf} y1={TIER.av0} x2={xv} y2={TIER.av1} stroke={VIOLET} strokeWidth={sw} strokeDasharray="0.8 0.5" />);
    out.push(<line key={`${k}F`} x1={xv} y1={TIER.av1} x2={xa} y2={TIER.av0} stroke={BLUE} strokeWidth={sw} />);
    out.push(<line key={`${k}A`} x1={xa} y1={TIER.a0} x2={xa + 0.8} y2={TIER.a1} stroke={BLUE} strokeWidth={sw} />);
    out.push(<line key={`${k}V`} x1={xv} y1={TIER.v0} x2={xv + 1} y2={TIER.v1} stroke={BLUE} strokeWidth={sw} />);
  }
  if (r.v !== undefined && (r.origin === 'ventricle' || r.origin === 'paced') && r.dir !== 'retro') {
    const xv = X(r.v) + 0.5, yc = TIER.v0 + (TIER.v1 - TIER.v0) * 0.55;
    out.push(<circle key={`${k}d`} cx={xv} cy={yc} r={0.7} fill={col} />);
    out.push(<line key={`${k}u`} x1={xv} y1={yc} x2={xv - 1} y2={TIER.v0} stroke={col} strokeWidth={sw} />);
    out.push(<line key={`${k}w`} x1={xv} y1={yc} x2={xv + 1.4} y2={TIER.v1} stroke={col} strokeWidth={sw} />);
  }
  if (r.v !== undefined && r.origin === 'junction') {
    const xv = X(r.v), yc = TIER.av1 - 2;
    out.push(<circle key={`${k}j`} cx={xv - 0.6} cy={yc} r={0.7} fill={AMBER} />);
    out.push(<line key={`${k}jl`} x1={xv - 0.6} y1={yc} x2={xv} y2={TIER.av1} stroke={AMBER} strokeWidth={sw} />);
    out.push(<line key={`${k}jv`} x1={xv} y1={TIER.v0} x2={xv + 1} y2={TIER.v1} stroke={AMBER} strokeWidth={sw} />);
  }
  return <g>{out}</g>;
}

/** Strip (one lead) with optional ladder and "show me why" marks, drawn on one sheet so they scroll together. */
function RhythmSheet({ build, lead, t0, windowMs, why, ladder = true, label, extra, wiggleAtria }: {
  build: R.RhythmBuild; lead: E.Lead; t0: number; windowMs: number; why: boolean; ladder?: boolean; label: string;
  extra?: (X: (t: number) => number) => ReactNode; wiggleAtria?: boolean;
}) {
  const raw = useId();
  const id = 'r' + raw.replace(/[^a-zA-Z0-9]/g, '');
  const pxMs = 0.025;
  const W = LEFT + windowMs * pxMs + 2;
  const H = ladder ? TIER.v1 + 3 : STRIP_H;
  const total = useMemo(() => {
    const last = Math.max(windowMs, ...build.sp.events.map((e) => e.t)) + 400;
    return E.stripFromSpec(build.sp, lead, Math.min(30500, last), 4);
  }, [build, lead, windowMs]);
  const pts = total.filter(([t]) => t >= t0 && t <= t0 + windowMs);
  const X = (t: number) => LEFT + (t - t0) * pxMs;
  const y0 = STRIP_H * 0.6;
  const vis = (t: number) => t >= t0 - 300 && t <= t0 + windowMs + 50;
  return (
    <div className="min-w-0 overflow-x-auto rounded-xl border bg-card">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" style={{ minWidth: 640 }} role="img" aria-label={label}>
        <defs>
          <pattern id={`${id}m`} width={1} height={1} patternUnits="userSpaceOnUse"><path d="M1 0 L0 0 0 1" fill="none" stroke="hsl(0 70% 60% / .25)" strokeWidth={0.08} /></pattern>
          <pattern id={`${id}M`} width={5} height={5} patternUnits="userSpaceOnUse"><rect width={5} height={5} fill={`url(#${id}m)`} /><path d="M5 0 L0 0 0 5" fill="none" stroke="hsl(0 70% 60% / .5)" strokeWidth={0.18} /></pattern>
          <clipPath id={`${id}c`}><rect x={LEFT} y={0} width={windowMs * pxMs} height={H} /></clipPath>
        </defs>
        <rect width={W} height={STRIP_H} fill={`url(#${id}M)`} />
        <CalPulse x={0.5} y={y0} />
        <g clipPath={`url(#${id}c)`}>
          <path d={E.tracePath(pts, { x0: LEFT, y0, pxPerMs: pxMs, pxPerMv: 10, t0 })} fill="none" stroke="currentColor" strokeWidth={0.3} className="text-foreground" strokeLinejoin="round" />
          {why && build.marks.filter((m) => vis(m.t)).map((m, i) => (
            <text key={`m${m.t}-${i}`} x={X(m.t)} y={3.5} fontSize={2.6} textAnchor="middle" fontWeight={600} fill={m.color ?? BLUE}>{m.text}</text>
          ))}
          {extra?.(X)}
          {ladder && (
            <g>
              {wiggleAtria && <path d={Array.from({ length: Math.ceil((windowMs * pxMs) / 1.5) + 1 }, (_, i) => `${i ? 'L' : 'M'}${(LEFT + i * 1.5).toFixed(1)},${i % 2 ? TIER.a0 + 1 : TIER.a1 - 1}`).join('')} fill="none" stroke={VIOLET} strokeWidth={0.15} opacity={0.6} />}
              {build.ladder.filter((r) => vis(r.a ?? r.v ?? -1e9) || vis(r.v ?? r.a ?? -1e9)).map((r, i) => <Rung key={`g${i}-${r.a ?? 0}-${r.v ?? 0}`} r={r} X={X} />)}
            </g>
          )}
        </g>
        <text x={W - 2} y={STRIP_H - 1.2} fontSize={2.4} textAnchor="end" fill="currentColor" className="text-muted-foreground">{lead} · 25 mm/s · 10 mm/mV</text>
        {ladder && (
          <g className="text-muted-foreground" fill="currentColor" fontSize={2.6}>
            {[TIER.a0, TIER.av0, TIER.v0, TIER.v1].map((y) => <line key={y} x1={LEFT} x2={W - 2} y1={y} y2={y} stroke="currentColor" strokeOpacity={0.35} strokeWidth={0.15} />)}
            <text x={1} y={(TIER.a0 + TIER.a1) / 2 + 1}>A</text>
            <text x={1} y={(TIER.av0 + TIER.av1) / 2 + 1}>AV</text>
            <text x={1} y={(TIER.v0 + TIER.v1) / 2 + 1}>V</text>
            {build.ladder.length === 0 && <text x={W / 2} y={(TIER.av0 + TIER.av1) / 2 + 1} textAnchor="middle">no organized activation to draw</text>}
          </g>
        )}
      </svg>
    </div>
  );
}

function Legend() {
  const item = (c: string, t: string, dash?: boolean) => (
    <span className="inline-flex items-center gap-1"><svg width="18" height="8" aria-hidden><line x1="1" y1="4" x2="17" y2="4" stroke={c} strokeWidth="2" strokeDasharray={dash ? '3 2' : undefined} /></svg>{t}</span>
  );
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {item(BLUE, 'sinus / atrial / nodal conduction')}{item(VIOLET, 'slow pathway or fibrillating atria', true)}{item(RED, 'ventricular focus or accessory pathway', true)}{item(GREEN, 'capture / fusion')}{item(AMBER, 'junctional escape')}
      <span>short red bar = conduction blocked</span>
    </div>
  );
}

/* ═══════════════════════════ tachy 1. rhythm-strip (showpiece) */

const LEAD_CHIPS: { v: E.Lead; l: string }[] = [{ v: 'II', l: 'II' }, { v: 'V1', l: 'V1' }, { v: 'I', l: 'I' }, { v: 'aVF', l: 'aVF' }, { v: 'aVR', l: 'aVR' }];

function RhythmStrip() {
  const [id, setId] = useState<R.TachyId>('avnrt');
  const info = R.TACHY_BY_ID[id];
  const [rate, setRate] = useState(info.rate[2]);
  const [lead, setLead] = useState<E.Lead>('II');
  const [why, setWhy] = useState(true);
  const [seed, setSeed] = useState(3);
  const windowMs = 8000, totalMs = 24000;
  const build = useMemo(() => R.buildTachy(id, rate, totalMs, seed), [id, rate, seed]);
  const sc = useScroll(totalMs, windowMs);
  const pick = (v: R.TachyId) => { setId(v); setRate(R.TACHY_BY_ID[v].rate[2]); sc.reset(); };
  const vRate = useMemo(() => {
    const vs = build.sp.events.filter((e) => e.kind === 'V' && e.t < totalMs).map((e) => e.t).sort((a, b) => a - b);
    if (vs.length < 2) return NaN;
    return (60000 * (vs.length - 1)) / (vs[vs.length - 1] - vs[0]);
  }, [build]);
  const flutter = id === 'fl21' || id === 'fl41' || id === 'flVar';
  return (
    <Frame id="rhythm-strip" title="Rhythm strip generator with ladder diagram" sub="Pick a rhythm, set the rate, press play. The ladder under the strip shows where each impulse starts and how it travels: atria (A), AV junction (AV), ventricles (V)." src={['rh-acc-svt-2015', 'rh-esc-svt-2019', 'rh-esc-va-2022']}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Rhythm">
          {R.TACHY_LIST.map((r) => (
            <button key={r.id} type="button" onClick={() => pick(r.id)} aria-pressed={id === r.id}
              className={cn('rounded-full border px-2.5 py-1 text-xs font-medium transition hover:border-primary', id === r.id && 'border-primary bg-primary/10')}>{r.name}</button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          {id === 'vf' ? <p className="text-sm text-muted-foreground">VF has no rate to set: there are no QRS complexes.</p>
            : <Slider label={flutter ? 'Ventricular rate (atrial rate follows the conduction ratio)' : 'Rate'} value={rate} min={info.rate[0]} max={info.rate[1]} step={5} unit=" /min" onChange={setRate} />}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => sc.setPlaying(!sc.playing)} aria-label={sc.playing ? 'Pause scrolling' : 'Play scrolling strip'}>{sc.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{sc.playing ? 'Pause' : 'Play'}</Button>
            <Button variant="outline" onClick={() => setSeed((s) => (s % 97) + 1)} aria-label="New variation of this rhythm"><Shuffle className="h-4 w-4" />Vary</Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Chips items={LEAD_CHIPS} active={lead} onPick={setLead} label="Lead" />
          <div className="w-full sm:w-64"><Toggle label="Show me why" on={why} onChange={setWhy} hint="Marks P waves, flutter waves, fusion and capture" /></div>
        </div>
        <RhythmSheet build={build} lead={lead} t0={sc.t0} windowMs={windowMs} why={why} label={`${info.name}, lead ${lead}, with ladder diagram`} wiggleAtria={id === 'af' || id === 'preAf'} />
        <Legend />
        <div className="grid gap-2 sm:grid-cols-3">
          <Stat label="Ventricular rate (measured)" value={id === 'vf' ? '–' : `${f0(vRate)} /min`} />
          <Stat label="Regularity" value={info.regular} />
          <Stat label="QRS" value={info.qrs} />
        </div>
        <Verdict tone="info" title={info.name}>
          <p>{build.note}</p>
          <ul className="mt-1 list-disc pl-5">{info.clues.map((c) => <li key={c}>{c}</li>)}</ul>
        </Verdict>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ tachy 2. strip-quiz */

function StripQuiz() {
  const [round, setRound] = useState(1);
  const [picked, setPicked] = useState<R.TachyId | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const q = useMemo(() => {
    const rnd = E.rng(round * 7919 + 13);
    const list = R.TACHY_LIST;
    const truth = list[Math.floor(rnd() * list.length) % list.length];
    const rate = Math.round((truth.rate[0] + rnd() * (truth.rate[1] - truth.rate[0])) / 5) * 5;
    const others = list.filter((r) => r.id !== truth.id);
    const pool = [...others.filter((r) => r.qrs === truth.qrs), ...others.filter((r) => r.qrs !== truth.qrs)];
    const opts: R.RhythmInfo[] = [truth];
    while (opts.length < 4 && pool.length) {
      const i = Math.floor(rnd() * Math.min(pool.length, 6)) % pool.length;
      opts.push(pool.splice(i, 1)[0]);
    }
    const order = opts.map((o) => ({ o, k: rnd() })).sort((a, b) => a.k - b.k).map((x) => x.o);
    return { truth, rate, order, build: R.buildTachy(truth.id, rate, 10000, round) };
  }, [round]);
  const pts = useMemo(() => E.stripFromSpec(q.build.sp, 'II', 10000, 4), [q]);
  const answer = (v: R.TachyId) => {
    if (picked) return;
    setPicked(v);
    setScore((s) => ({ right: s.right + (v === q.truth.id ? 1 : 0), total: s.total + 1 }));
  };
  const ok = picked === q.truth.id;
  return (
    <Frame id="strip-quiz" title="Name that rhythm" sub="A new generated lead II strip each round. Pick the rhythm; the feedback lists the clues and draws the ladder." src={['rh-acc-svt-2015', 'rh-esc-va-2022']}>
      <div className="space-y-3">
        <div className="flex items-center justify-between text-sm"><span className="text-muted-foreground">Round {round}</span><span className="font-semibold tabular-nums" aria-live="polite">{score.right} / {score.total} correct</span></div>
        <StripView pts={pts} durationMs={10000} label="Quiz strip, lead II, 10 seconds" />
        <div className="grid gap-2 sm:grid-cols-2">
          {q.order.map((o) => (
            <button key={o.id} type="button" onClick={() => answer(o.id)} disabled={!!picked}
              className={cn('rounded-xl border p-2.5 text-left text-sm transition hover:border-primary hover:bg-primary/5 disabled:cursor-default',
                picked && o.id === q.truth.id && 'border-emerald-500 bg-emerald-500/10', picked === o.id && o.id !== q.truth.id && 'border-rose-500 bg-rose-500/10')}>{o.name}</button>
          ))}
        </div>
        {picked && (
          <div className="space-y-2">
            <Verdict tone={ok ? 'ok' : 'warn'} title={ok ? `Correct: ${q.truth.name}` : `It was ${q.truth.name}`}>
              <ul className="list-disc pl-5">{q.truth.clues.map((c) => <li key={c}>{c}</li>)}</ul>
              {!ok && <p className="mt-1">You chose {R.TACHY_BY_ID[picked].name}, whose key clue is: {R.TACHY_BY_ID[picked].clues[0].toLowerCase()}. Look for it on this strip.</p>}
            </Verdict>
            <RhythmSheet build={q.build} lead="II" t0={0} windowMs={8000} why label="Answer with ladder diagram" wiggleAtria={q.truth.id === 'af' || q.truth.id === 'preAf'} />
            <Button onClick={() => { setPicked(null); setRound((r) => r + 1); }}>Next strip</Button>
          </div>
        )}
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ tachy 3. wct-algorithm */

const WCT_RATE: Record<R.WctId, number> = { vtConcordant: 170, vtRS: 160, svtRbbb: 180, svtLbbb: 175 };

function wctSpec(c: R.WctCase): E.StripSpec {
  const rr = 60000 / WCT_RATE[c.id];
  const events: E.StripEvent[] = [];
  for (let t = 150; t < 10400; t += rr) events.push({ kind: 'V', t });
  if (c.avDissociation) for (let t = 300; t < 10400; t += 800) events.push({ kind: 'P', t, params: { pAmp: 1.2 } });
  return { base: E.makeBeat(c.beat), events };
}

function WctAlgorithm() {
  const [cid, setCid] = useState<R.WctId>('vtRS');
  const [algo, setAlgo] = useState<'brugada' | 'vereckei'>('brugada');
  const [shown, setShown] = useState(1);
  const c = R.WCT_CASES.find((x) => x.id === cid) ?? R.WCT_CASES[0];
  const steps = useMemo(() => (algo === 'brugada' ? R.brugadaSteps(cid) : R.vereckeiSteps(cid)), [algo, cid]);
  const sp = useMemo(() => wctSpec(c), [c]);
  const beatP = useMemo(() => E.makeBeat(c.beat), [c]);
  const vis = steps.slice(0, shown);
  const cur = vis[vis.length - 1];
  const done = !!cur?.verdict;
  const final = steps[steps.length - 1]?.verdict;
  return (
    <Frame id="wct-algorithm" title="Wide-complex tachycardia: Brugada and Vereckei, step by step" sub="Each step highlights the leads that answer it and measures the generated complex. Pick a patient and an algorithm." src={['rh-brugada-1991', 'rh-vereckei-2008', 'rh-esc-svt-2019']}>
      <div className="space-y-3">
        <Chips items={R.WCT_CASES.map((x) => ({ v: x.id, l: `Patient ${x.label.split(':')[0]}` }))} active={cid} onPick={(v) => { setCid(v); setShown(1); }} label="Case" />
        <p className="text-sm"><span className="font-semibold">{c.label}.</span> {c.story}</p>
        <Segmented value={algo} onChange={(v) => { setAlgo(v); setShown(1); }} options={[{ v: 'brugada', l: 'Brugada 1991 (precordial)' }, { v: 'vereckei', l: 'Vereckei 2008 (aVR)' }]} label="Algorithm" />
        <TwelveLeadView sp={sp} highlight={cur?.lead ?? []} label={`Generated 12-lead ECG, patient ${c.label}`} />
        {cur && <BeatRow beatP={beatP} leads={cur.lead.slice(0, 6)} />}
        <ol className="space-y-2" aria-live="polite">
          {vis.map((s, i) => (
            <li key={s.q} className="rounded-xl border p-3 text-sm">
              <div className="font-medium">{s.q}</div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', s.answer ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300' : 'bg-muted')}>{s.answer ? 'Yes' : 'No'}</span>
                <span className="text-muted-foreground">Leads: {s.lead.join(', ')}</span>
              </div>
              <p className="mt-1">{s.detail}</p>
              {s.verdict && i === vis.length - 1 && <p className="mt-1 font-semibold">Algorithm stops: {s.verdict}.</p>}
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2">
          {!done && <Button onClick={() => setShown((n) => Math.min(steps.length, n + 1))}>Next step</Button>}
          <Button variant="outline" onClick={() => setShown(1)}>Restart steps</Button>
        </div>
        {done && (
          <Verdict tone={final === c.truth ? 'ok' : 'warn'} title={`Algorithm: ${final}. Final diagnosis: ${c.truth}${c.truth === 'SVT' ? ' with aberrancy' : ''}.`}>
            <p>{c.morphology}</p>
            <p className="mt-1">Evidence caveat: outside their derivation cohorts the published algorithms reach a specificity of only 40-80%, and 70-75% of wide-complex tachycardias are VT. When in doubt, treat as VT; never give verapamil or diltiazem.</p>
          </Verdict>
        )}
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ tachy 4. tachy-pathway (2025 adult tachyarrhythmia with a pulse) */

const TACHY_NODES: Record<string, TreeNode> = {
  start: {
    q: 'Is the tachyarrhythmia causing instability?',
    help: 'Hypotension, acutely altered mental status, signs of shock, ischemic chest discomfort or acute heart failure. The algorithm applies when the rate is typically >= 150 /min; slower rates are rarely the cause.',
    options: [
      { label: 'Yes, unstable', result: { tone: 'stop', title: 'Synchronized cardioversion now', body: 'Sedate if it does not delay the shock. Energy: the device-specific recommendation, maximum if unknown (2025). AF: start >= 200 J; flutter: 200 J may be reasonable. If it persists: look for the cause, increase energy, add an antiarrhythmic, call an expert. Polymorphic VT cannot be synchronized: defibrillate.', src: ['rh-aha-2025-tachy', 'rh-aha-2025-als'] } },
      { label: 'No, stable', next: 'qrs' },
    ],
  },
  qrs: {
    q: 'QRS width on the 12-lead?',
    help: 'Support breathing, oxygen if hypoxemic, monitor, IV access, 12-lead ECG.',
    options: [{ label: 'Narrow (< 0.12 s)', next: 'nreg' }, { label: 'Wide (>= 0.12 s)', next: 'wreg' }],
  },
  nreg: {
    q: 'Narrow: regular or irregular?',
    options: [
      { label: 'Regular', result: { tone: 'info', title: 'Vagal maneuver, then adenosine', body: <ul className="list-disc pl-5"><li>Modified Valsalva: 15 s strain at 40 mmHg semi-recumbent, then lie flat with legs raised (43% vs 17% conversion).</li><li>Adenosine 6 mg rapid IV push with a flush; 12 mg if needed. About 1 mg after heart transplant or via a central line.</li><li>Then diltiazem 0.25 mg/kg IV over 2 min, verapamil 5-10 mg IV over 2 min, or metoprolol 2.5-5 mg IV over 2 min.</li><li>If adenosine unmasks flutter or atrial tachycardia, control the rate and treat that rhythm.</li></ul>, src: ['rh-aha-2025-tachy', 'rh-revert', 'rh-acc-svt-2015'] } },
      { label: 'Irregular', result: { tone: 'info', title: 'Probably AF, flutter with variable block or MAT', body: 'Beta-blocker, or diltiazem/verapamil only if LVEF > 40%; digoxin if those fail; amiodarone in the critically ill. MAT: treat the lung disease. Anticoagulation decisions: see the atrial fibrillation topic.', src: ['rh-acc-af-2023', 'rh-acc-svt-2015'] } },
    ],
  },
  wreg: {
    q: 'Wide: regular and monomorphic?',
    options: [
      { label: 'Regular, monomorphic', result: { tone: 'warn', title: 'Treat as VT', body: <ul className="list-disc pl-5"><li>Adenosine may be considered only because the rhythm is regular and monomorphic.</li><li>Procainamide 20-50 mg/min until suppressed, hypotension, QRS +50% or 17 mg/kg; then 1-4 mg/min. Avoid with long QT or HF.</li><li>Or amiodarone 150 mg over 10 min, repeat as needed, then 1 mg/min for 6 h.</li><li>Expert consultation. Never verapamil or diltiazem.</li></ul>, src: ['rh-aha-2025-tachy', 'rh-aha-2025-als'] } },
      { label: 'Irregular or polymorphic', next: 'wirr' },
    ],
  },
  wirr: {
    q: 'Which irregular wide rhythm?',
    options: [
      { label: 'Very fast, QRS width varies (pre-excited AF)', result: { tone: 'stop', title: 'Pre-excited AF: no AV nodal blockers', body: 'Adenosine, beta-blockers, diltiazem, verapamil, digoxin and IV amiodarone are harmful (3, Harm). Cardiovert if unstable; expert help for drug therapy, and refer for pathway ablation.', src: ['rh-aha-2025-als', 'rh-esc-svt-2019'] } },
      { label: 'Polymorphic, long QT between runs', result: { tone: 'stop', title: 'Torsades de pointes', body: 'Sustained: unsynchronized shock. Stop QT-prolonging drugs, correct K and Mg; IV magnesium may be considered for recurrences; pause-dependent: overdrive pacing or isoproterenol with expert help.', src: ['rh-aha-2025-als'] } },
      { label: 'Polymorphic, normal QT', result: { tone: 'stop', title: 'Polymorphic VT: think ischemia', body: 'Sustained: unsynchronized shock at maximum energy. Treat ischemia; lidocaine or amiodarone may be considered; magnesium does not help with a normal QT.', src: ['rh-aha-2025-als'] } },
      { label: 'AF with a known bundle branch block', result: { tone: 'info', title: 'AF with aberrancy', body: 'Same QRS as the baseline ECG and no pre-excitation: rate control as for narrow AF. If there is any doubt, treat as pre-excited AF or VT.', src: ['rh-acc-af-2023'] } },
    ],
  },
};

function TachyPathway() {
  return <Tree id="tachy-pathway" title="Adult tachycardia with a pulse (AHA 2025)" sub="Walk the 2025 algorithm; each end point gives the doses and the reason." src={['rh-aha-2025-tachy', 'rh-aha-2025-als']} start="start" nodes={TACHY_NODES} />;
}

/* ═══════════════════════════ brady 1. av-block-ladder */

function prLabels(build: R.RhythmBuild) {
  return (X: (t: number) => number) => build.ladder.filter((r) => r.a !== undefined && r.v !== undefined && r.dir === 'ante' && r.origin === 'sinus').map((r) => (
    <text key={`pr${r.a}`} x={(X(r.a!) + X(r.v!)) / 2} y={STRIP_H - 3.5} fontSize={2.3} textAnchor="middle" fill={BLUE}>{Math.round(r.v! - r.a!)}</text>
  ));
}

function AvBlockLadder() {
  const [id, setId] = useState<R.BlockId>('mobitz1');
  const [atrial, setAtrial] = useState(80);
  const [pr, setPr] = useState(180);
  const [incr, setIncr] = useState(100);
  const [cond, setCond] = useState(3);
  const [esc, setEsc] = useState(40);
  const [quiz, setQuiz] = useState(false);
  const [qRound, setQRound] = useState(1);
  const [guess, setGuess] = useState<R.BlockId | null>(null);
  const qId = useMemo(() => R.BLOCK_LIST[Math.floor(E.rng(qRound * 131 + 5)() * R.BLOCK_LIST.length) % R.BLOCK_LIST.length].id, [qRound]);
  const shownId = quiz ? qId : id;
  const info = R.BLOCK_LIST.find((b) => b.id === shownId) ?? R.BLOCK_LIST[0];
  const build = useMemo(() => R.buildBlock(shownId, quiz ? {} : { atrialRate: atrial, pr, incr, conducted: cond, escapeRate: esc }, 10000), [shownId, quiz, atrial, pr, incr, cond, esc]);
  const reveal = !quiz || guess !== null;
  return (
    <Frame id="av-block-ladder" title="AV block ladder" sub="Generated lead II with the ladder below and each conducted PR printed in ms. The red bar shows where the impulse dies." src={['rh-acc-brady-2018', 'rh-msd-avb']}>
      <div className="space-y-3">
        <Segmented value={quiz ? 'quiz' : 'explore'} onChange={(v) => { setQuiz(v === 'quiz'); setGuess(null); }} options={[{ v: 'explore', l: 'Explore' }, { v: 'quiz', l: 'Quiz me' }]} label="Mode" />
        {!quiz && (
          <>
            <Chips items={R.BLOCK_LIST.map((b) => ({ v: b.id, l: b.name.replace('Second-degree ', '').replace(' AV block', '').replace('Third-degree (complete) AV block, ', 'CHB, ') }))} active={id} onPick={setId} label="Block" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Slider label="Atrial (sinus) rate" value={atrial} min={50} max={130} step={5} unit=" /min" onChange={setAtrial} />
              {id !== 'chbJ' && id !== 'chbV' && <Slider label={id === 'mobitz1' ? 'First PR of the cycle' : 'PR interval'} value={pr} min={120} max={300} step={10} unit=" ms" onChange={setPr} hint={id === 'first' ? 'First-degree block uses at least 240 ms here' : undefined} />}
              {id === 'mobitz1' && <Slider label="First PR increment" value={incr} min={20} max={200} step={10} unit=" ms" onChange={setIncr} hint="Each later increment halves" />}
              {(id === 'mobitz1' || id === 'mobitz2') && <Slider label="Conducted beats per cycle" value={cond} min={2} max={7} onChange={setCond} hint={`${cond + 1}:${cond} conduction`} />}
              {(id === 'chbJ' || id === 'chbV') && <Slider label="Escape rate" value={esc} min={20} max={65} step={1} unit=" /min" onChange={setEsc} hint={id === 'chbV' ? 'Ventricular escape: about 20-40 /min' : 'Junctional escape: about 35-50 /min'} />}
            </div>
          </>
        )}
        <RhythmSheet build={build} lead="II" t0={0} windowMs={8000} why={reveal} label={reveal ? `${info.name} with ladder` : 'Quiz strip with ladder'} extra={reveal ? prLabels(build) : undefined} ladder={reveal} />
        {quiz && guess === null && (
          <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Choose the block">
            {R.BLOCK_LIST.map((b) => <button key={b.id} type="button" onClick={() => setGuess(b.id)} className="rounded-xl border p-2.5 text-left text-sm hover:border-primary hover:bg-primary/5">{b.name}</button>)}
          </div>
        )}
        {reveal && (
          <Verdict tone={quiz ? (guess === shownId ? 'ok' : 'warn') : 'info'} title={quiz ? (guess === shownId ? `Correct: ${info.name}` : `It was ${info.name}`) : info.name}>
            <p>{build.note}</p>
            <p className="mt-1"><span className="font-medium">Level:</span> {info.level}.</p>
            <ul className="mt-1 list-disc pl-5">{info.clues.map((c) => <li key={c}>{c}</li>)}</ul>
          </Verdict>
        )}
        {quiz && guess !== null && <Button onClick={() => { setGuess(null); setQRound((r) => r + 1); }}>Next strip</Button>}
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ brady 2. wenckebach-calc */

function WenckebachCalc() {
  const [pp, setPp] = useState(800);
  const [prs, setPrs] = useState<number[]>([200, 300, 350]);
  const res = useMemo(() => R.wenckebachRR(pp, prs), [pp, prs]);
  const build = useMemo<R.RhythmBuild>(() => {
    const ev: E.StripEvent[] = [];
    const lad: R.Rung[] = [];
    const n = prs.length;
    for (let i = 0, a = 200; a < 10000; i += 1, a += pp) {
      const k = i % (n + 1);
      ev.push({ kind: 'P', t: a });
      if (k < n) {
        const p = E.clamp(prs[k], 80, 600);
        ev.push({ kind: 'V', t: a + p, params: { pr: p, qt: E.qtForRR(420, pp) } });
        lad.push({ a, v: a + p, origin: 'sinus', dir: 'ante', path: 'node' });
      } else lad.push({ a, origin: 'sinus', dir: 'ante', path: 'node', blockedAt: 0.45, tag: 'dropped' });
    }
    return { sp: { base: E.makeBeat(), events: ev }, ladder: lad, marks: [], note: '' };
  }, [pp, prs]);
  const shortening = res.rr.length >= 2 && res.rr.every((v, i) => i === 0 || v < res.rr[i - 1]);
  const setPr = (i: number, v: number) => setPrs((a) => a.map((x, k) => (k === i ? v : x)));
  return (
    <Frame id="wenckebach-calc" title="Wenckebach arithmetic" sub="Set the PP interval and the PR of each conducted beat. The tool computes every RR and the pause, and draws the grouped beating." src={['rh-acc-brady-2018']}>
      <div className="space-y-3">
        <Slider label="PP interval (constant sinus rate)" value={pp} min={500} max={1200} step={10} unit=" ms" onChange={setPp} hint={`Atrial rate ${f0(60000 / pp)} /min`} />
        <div className="grid gap-3 sm:grid-cols-2">
          {prs.map((v, i) => <Slider key={`pr${i}`} label={`PR of conducted beat ${i + 1}`} value={v} min={120} max={500} step={10} unit=" ms" onChange={(x) => setPr(i, x)} />)}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={prs.length >= 6} onClick={() => setPrs((a) => [...a, Math.min(500, a[a.length - 1] + 20)])}>Add a beat</Button>
          <Button variant="outline" disabled={prs.length <= 2} onClick={() => setPrs((a) => a.slice(0, -1))}>Remove a beat</Button>
          <Button variant="outline" onClick={() => { setPp(800); setPrs([200, 300, 350]); }}>Classic 4:3 example</Button>
        </div>
        <RhythmSheet build={build} lead="II" t0={0} windowMs={8000} why={false} label="Wenckebach strip built from your PR intervals" extra={prLabels(build)} />
        <div className="min-w-0 overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1 pr-3">Interval</th><th className="py-1 pr-3">PR increment</th><th className="py-1">RR = PP + increment</th></tr></thead>
            <tbody>
              {res.rr.map((rr, i) => (
                <tr key={`rr${i}`} className="border-t"><td className="py-1 pr-3">RR {i + 1} (beat {i + 1} to {i + 2})</td><td className="py-1 pr-3">{res.increments[i] >= 0 ? '+' : ''}{f0(res.increments[i])} ms</td><td className="py-1">{f0(pp)} + {f0(res.increments[i])} = <b>{f0(rr)} ms</b></td></tr>
              ))}
              <tr className="border-t"><td className="py-1 pr-3">Pause with the blocked P</td><td className="py-1 pr-3">total {f0(prs[prs.length - 1] - prs[0])} ms</td><td className="py-1">2 × {f0(pp)} − {f0(prs[prs.length - 1] - prs[0])} = <b>{f0(res.pause)} ms</b></td></tr>
            </tbody>
          </table>
        </div>
        <Verdict tone={shortening && res.pause < 2 * pp ? 'ok' : 'warn'} title={shortening ? 'Classic Wenckebach: RR shortens, pause < 2 × PP' : 'Atypical Wenckebach'}>
          {shortening
            ? 'The PR grows by smaller and smaller steps, so each RR is shorter than the one before, and the pause is less than two PP intervals. This is why the beats look grouped.'
            : 'Your increments do not shrink, so the RR does not shorten steadily. Atypical Wenckebach (largest increment late in the cycle) is common in long cycles; the diagnosis still rests on a lengthening PR before the dropped P and a shorter PR after it.'}
        </Verdict>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ brady 3. brady-pathway (2025 adult bradyarrhythmia) */

const BRADY_NODES: Record<string, TreeNode> = {
  start: {
    q: 'Is the bradycardia causing hypotension, acutely altered mental status, shock, ischemic chest discomfort or acute heart failure?',
    help: 'Applies when HR is typically < 50 /min. Support breathing, oxygen if hypoxemic, monitor, IV access, 12-lead ECG; look for reversible causes.',
    options: [
      { label: 'No', result: { tone: 'info', title: 'Monitor and find the cause', body: <ul className="list-disc pl-5"><li>Review drugs (beta-blocker, diltiazem/verapamil, digoxin, antiarrhythmics, ivabradine), potassium, thyroid, ischemia, Lyme serology where exposure fits, sleep apnea.</li><li>Acquired Mobitz II, high-grade or complete block without a reversible cause: permanent pacemaker regardless of symptoms.</li><li>Sinus node dysfunction, first-degree or Mobitz I: pace only if symptoms correlate.</li></ul>, src: ['rh-acc-brady-2018'] } },
      { label: 'Yes', next: 'atropine' },
    ],
  },
  atropine: {
    q: 'Give atropine 1 mg IV (repeat every 3-5 min, max 3 mg). Is it working?',
    help: 'Atropine acts on vagal tone at the sinus and AV nodes. It rarely helps an infranodal block (wide escape) and should be avoided after heart transplant.',
    options: [
      { label: 'Yes, rate and perfusion improve', result: { tone: 'ok', title: 'Monitor; treat the cause', body: 'Keep pads on. Plan definitive care: stop culprit drugs, correct electrolytes, and refer for pacing if a non-reversible high-grade block is present.', src: ['rh-aha-2025-brady', 'rh-acc-brady-2018'] } },
      { label: 'No, or wide-QRS escape / transplant heart', next: 'pace' },
    ],
  },
  pace: {
    q: 'Second line: which is available first?',
    options: [
      { label: 'Transcutaneous pacing', result: { tone: 'warn', title: 'Transcutaneous pacing', body: 'Sedate and give analgesia; confirm electrical AND mechanical capture (palpable femoral pulse). Arrange transvenous pacing (2a if refractory) and expert consultation.', src: ['rh-aha-2025-brady', 'rh-aha-2025-als'] } },
      { label: 'Drug infusion', result: { tone: 'warn', title: 'Chronotropic infusion', body: 'Dopamine 5-20 mcg/kg/min (start at 5, increase by 5 every 2 min; above 20 causes vasoconstriction and arrhythmias) or epinephrine 2-10 mcg/min, titrated to response. Bridge to transvenous pacing.', src: ['rh-aha-2025-brady', 'rh-acc-brady-2018'] } },
    ],
  },
};

function BradyPathway() {
  return <Tree id="brady-pathway" title="Adult bradycardia (AHA 2025)" sub="Walk the 2025 adult bradyarrhythmia algorithm with doses." src={['rh-aha-2025-brady', 'rh-acc-brady-2018']} start="start" nodes={BRADY_NODES} />;
}

/* ═══════════════════════════ brady 4. pacemaker-sim */

const UNDERLYING: { v: R.Underlying; l: string }[] = [
  { v: 'sinusBrady', l: 'Sinus bradycardia 38 /min' }, { v: 'chb', l: 'Complete heart block' }, { v: 'normal', l: 'Normal sinus 82 /min' }, { v: 'sndAvb', l: 'Slow sinus + AV block' }, { v: 'afSlow', l: 'AF with slow response' },
];
const MARK_COL: Record<R.PaceMarker['m'], string> = { AP: RED, VP: RED, AS: BLUE, VS: BLUE, noise: AMBER };

function PacemakerSim() {
  const [mode, setMode] = useState<R.PaceMode>('DDD');
  const [u, setU] = useState<R.Underlying>('chb');
  const [lr, setLr] = useState(60);
  const [avd, setAvd] = useState(180);
  const [fault, setFault] = useState<'none' | 'noCapture' | 'underSense' | 'overSense'>('none');
  const res = useMemo(() => R.simulatePacer({ mode, lowerRate: lr, avDelay: avd, underlying: u, noCapture: fault === 'noCapture', underSense: fault === 'underSense', overSense: fault === 'overSense' }, 10000), [mode, lr, avd, u, fault]);
  const build = useMemo<R.RhythmBuild>(() => ({
    sp: res.sp, ladder: [], note: '',
    marks: res.markers.map((m) => ({ t: m.t, text: m.m === 'noise' ? 'noise' : `${m.m}${m.captured === false ? '×' : ''}`, color: m.captured === false ? AMBER : MARK_COL[m.m] })),
  }), [res]);
  const notes = [...new Set(res.markers.map((m) => m.note).filter(Boolean))] as string[];
  const explain: Record<typeof fault, string> = {
    none: 'Every spike captures and every intrinsic beat inhibits the device: normal function.',
    noCapture: 'Failure to capture: spikes appear on time but no P or QRS follows. Causes: lead dislodgement or fracture, rising threshold (fibrosis, hyperkalemia, antiarrhythmics), battery depletion. Pacemaker-dependent patients need transcutaneous pacing while it is fixed.',
    underSense: 'Undersensing: the device misses intrinsic beats and paces on its own schedule; a spike can land on the T wave. Spikes that fall in the refractory period cannot capture (functional non-capture), so the problem is sensing, not capture.',
    overSense: 'Oversensing: the device reads noise, myopotentials or T waves as beats and withholds pacing, producing pauses longer than the lower-rate interval. A magnet switches the device to asynchronous pacing (no sensing) while the cause is found.',
  };
  const lri = 60000 / lr;
  const pauseFlag = res.longestRR > lri * 1.15;
  return (
    <Frame id="pacemaker-sim" title="Pacemaker timing simulator" sub="Choose a mode, a lower rate and the patient’s own rhythm; add a fault and read the strip. Marker row: AP/VP paced (red), AS/VS sensed (blue), × = no capture." src={['rh-nbg', 'rh-acc-brady-2018']}>
      <div className="space-y-3">
        <Segmented value={mode} onChange={setMode} options={[{ v: 'VVI', l: 'VVI' }, { v: 'AAI', l: 'AAI' }, { v: 'DDD', l: 'DDD' }]} label="Mode (NBG code)" />
        <Chips items={UNDERLYING} active={u} onPick={setU} label="Underlying rhythm" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Slider label="Lower rate" value={lr} min={40} max={100} step={5} unit=" /min" onChange={setLr} hint={`Lower-rate interval ${f0(lri)} ms`} />
          {mode === 'DDD' && <Slider label="AV delay" value={avd} min={120} max={250} step={10} unit=" ms" onChange={setAvd} />}
        </div>
        <Segmented value={fault} onChange={setFault} options={[{ v: 'none', l: 'Normal' }, { v: 'noCapture', l: 'Failure to capture' }, { v: 'underSense', l: 'Undersensing' }, { v: 'overSense', l: 'Oversensing' }]} label="Fault" />
        <RhythmSheet build={build} lead="II" t0={0} windowMs={10000} why ladder={false} label={`${mode} pacemaker strip, ${UNDERLYING.find((x) => x.v === u)?.l}`} />
        <div className="grid gap-2 sm:grid-cols-3">
          <Stat label="Paced events" value={res.paced} />
          <Stat label="Sensed events" value={res.sensed} />
          <Stat label="Longest RR" value={`${f0(res.longestRR)} ms`} tone={pauseFlag ? RED : undefined} />
        </div>
        <Verdict tone={fault === 'none' && !pauseFlag ? 'ok' : 'warn'} title={fault === 'none' ? `${mode} at ${lr} /min` : 'What went wrong'}>
          <p>{explain[fault]}</p>
          {mode === 'AAI' && (u === 'chb' || u === 'sndAvb') && <p className="mt-1">AAI paces and senses only the atrium: with AV block the paced P waves do not conduct, so the ventricles depend on a slow escape. AV block needs a ventricular lead.</p>}
          {mode === 'AAI' && u === 'afSlow' && <p className="mt-1">Fibrillating atria cannot be captured or tracked: AAI is useless in AF.</p>}
          {mode === 'DDD' && u === 'afSlow' && <p className="mt-1">In AF a DDD device must switch mode (to a non-tracking mode such as DDI or VVI), or it would track fibrillation.</p>}
          {notes.length > 0 && <ul className="mt-1 list-disc pl-5">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        </Verdict>
        <p className="text-xs text-muted-foreground">Simplified timing: fixed refractory periods, no upper-rate behaviour, hysteresis or rate response.</p>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ registry */

export const TOOLS_RHYTHM: Record<string, () => ReactElement> = {
  'rhythm-strip': () => <RhythmStrip />,
  'strip-quiz': () => <StripQuiz />,
  'wct-algorithm': () => <WctAlgorithm />,
  'tachy-pathway': () => <TachyPathway />,
  'av-block-ladder': () => <AvBlockLadder />,
  'wenckebach-calc': () => <WenckebachCalc />,
  'brady-pathway': () => <BradyPathway />,
  'pacemaker-sim': () => <PacemakerSim />,
};
