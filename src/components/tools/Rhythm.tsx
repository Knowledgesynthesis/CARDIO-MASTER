/* eslint-disable react-refresh/only-export-components */
import { useEffect, useId, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Pause, Play, Shuffle } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Tree, type TreeNode } from './Kit';
import { CalPulse, Chips, StripView, TwelveLeadView, BeatRow } from './Ecg';
import { Slider, Toggle, Segmented, Verdict } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Plot } from '@/components/ui/Plot';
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

/* ═══════════════════════════ af 1. stroke-bleed */

type Sex = 'm' | 'f';
interface StrokePreset { l: string; sex: Sex; age: number; chf: boolean; htn: boolean; dm: boolean; stroke: boolean; vascular: boolean; bleed: Partial<R.BleedItems> }
const STROKE_PRESETS: StrokePreset[] = [
  { l: 'Woman 68, no other risk', sex: 'f', age: 68, chf: false, htn: false, dm: false, stroke: false, vascular: false, bleed: {} },
  { l: 'Man 72, HTN, DM, on NSAID', sex: 'm', age: 72, chf: false, htn: true, dm: true, stroke: false, vascular: false, bleed: { htn: true, drugs: true } },
  { l: 'Woman 81, prior stroke, HF', sex: 'f', age: 81, chf: true, htn: true, dm: false, stroke: true, vascular: true, bleed: { renal: true } },
  { l: 'Man 45, no risk factors', sex: 'm', age: 45, chf: false, htn: false, dm: false, stroke: false, vascular: false, bleed: {} },
];
const NO_BLEED: R.BleedItems = { htn: false, renal: false, liver: false, stroke: false, bleeding: false, labileInr: false, elderly: false, drugs: false, alcohol: false };

function ScoreTable({ items, total, title }: { items: [string, number, ...unknown[]][]; total: number; title: string }) {
  return (
    <div className="min-w-0 rounded-xl border">
      <div className="flex items-center justify-between border-b px-3 py-2 text-sm font-semibold"><span>{title}</span><span className="tabular-nums text-lg">{total}</span></div>
      <ul className="divide-y text-sm">
        {items.map(([l, p]) => (
          <li key={l} className={cn('flex items-center justify-between gap-2 px-3 py-1.5', p === 0 && 'text-muted-foreground')}>
            <span>{l}</span><span className="tabular-nums font-semibold">{p ? `+${p}` : '0'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Bar chart of untreated stroke rate by CHA2DS2-VASc (Olesen 2012), with the 1%/y and 2%/y lines. */
function StrokeBars({ score }: { score: number }) {
  const keys = [0, 1, 2, 3, 4];
  return (
    <Plot w={360} h={190} x={[-0.6, 4.6]} y={[0, 9]} xTicks={keys} yTicks={[0, 2, 4, 6, 8]} xLabel="CHA2DS2-VASc score" yLabel="per 100 person-years" title="Untreated stroke or thromboembolism rate by CHA2DS2-VASc (Olesen 2012)">
      {(sx, sy) => (
        <g>
          {keys.map((k) => {
            const r = R.OLESEN_RATE[k];
            const on = Math.min(score, 4) === k;
            return (
              <g key={k}>
                <rect x={sx(k) - 18} y={sy(r)} width={36} height={sy(0) - sy(r)} rx={3} fill={on ? 'hsl(255 70% 58%)' : 'hsl(255 30% 60% / .35)'} />
                <text x={sx(k)} y={sy(r) - 4} fontSize={10} textAnchor="middle" fill="currentColor" className="text-foreground">{r}</text>
              </g>
            );
          })}
          {[1, 2].map((v) => <g key={v}><line x1={sx(-0.6)} x2={sx(4.6)} y1={sy(v)} y2={sy(v)} stroke={v === 2 ? RED : AMBER} strokeDasharray="4 3" /><text x={sx(4.55)} y={sy(v) - 3} fontSize={9} textAnchor="end" fill={v === 2 ? RED : AMBER}>{v}%/y</text></g>)}
        </g>
      )}
    </Plot>
  );
}

function StrokeBleed() {
  const [sex, setSex] = useState<Sex>('f');
  const [age, setAge] = useState(68);
  const [f, setF] = useState({ chf: false, htn: false, dm: false, stroke: false, vascular: false });
  const [b, setB] = useState<R.BleedItems>(NO_BLEED);
  const female = sex === 'f';
  const s: R.StrokeItems = { ...f, age, female };
  const vasc = R.cha2ds2vasc(s);
  const va = R.cha2ds2va(s);
  const acc = R.accAhaOac(vasc.total, female);
  const esc = R.escOac(va.total);
  const bleed = R.hasBled({ ...b, elderly: age > 65, stroke: f.stroke });
  const rate = R.strokeRate(vasc.total);
  const load = (p: StrokePreset) => { setSex(p.sex); setAge(p.age); setF({ chf: p.chf, htn: p.htn, dm: p.dm, stroke: p.stroke, vascular: p.vascular }); setB({ ...NO_BLEED, ...p.bleed }); };
  const tog = (k: keyof typeof f, label: string, hint?: string) => <Toggle key={k} label={label} hint={hint} on={f[k]} onChange={(v) => setF((o) => ({ ...o, [k]: v }))} />;
  const btog = (k: keyof R.BleedItems, label: string) => <Toggle key={k} label={label} on={b[k]} onChange={(v) => setB((o) => ({ ...o, [k]: v }))} />;
  return (
    <Frame id="stroke-bleed" title="Stroke and bleeding risk: CHA2DS2-VASc, CHA2DS2-VA, HAS-BLED" sub="Set the patient once. Both stroke scores update side by side with what ACC/AHA 2023 and ESC 2024 each recommend; HAS-BLED lists the bleeding risks you can change." src={['rh-lip-2010', 'rh-olesen', 'rh-pisters', 'rh-acc-af-2023', 'rh-esc-af-2024']}>
      <div className="space-y-3">
        <Chips items={STROKE_PRESETS.map((p, i) => ({ v: String(i), l: p.l }))} onPick={(v) => load(STROKE_PRESETS[Number(v)])} label="Example patients" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Segmented value={sex} onChange={setSex} options={[{ v: 'f', l: 'Female' }, { v: 'm', l: 'Male' }]} label="Sex" />
          <Slider label="Age" value={age} min={18} max={100} unit=" y" onChange={setAge} />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {tog('chf', 'Heart failure or LV dysfunction', 'C: 1 point')}
          {tog('htn', 'Hypertension', 'H: 1 point')}
          {tog('dm', 'Diabetes', 'D: 1 point')}
          {tog('stroke', 'Prior stroke, TIA or thromboembolism', 'S2: 2 points (also HAS-BLED S)')}
          {tog('vascular', 'Vascular disease: prior MI, PAD, aortic plaque', 'V: 1 point')}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <ScoreTable title="CHA2DS2-VASc (ACC/AHA 2023)" items={vasc.items} total={vasc.total} />
          <ScoreTable title="CHA2DS2-VA (ESC 2024)" items={va.items} total={va.total} />
        </div>
        <div className="grid gap-3 md:grid-cols-2" aria-live="polite">
          <Verdict tone={acc.tone} title={`ACC/AHA 2023: ${acc.cls === 'none' ? 'no anticoagulation' : `Class ${acc.cls}`}`}><p>{acc.text}</p></Verdict>
          <Verdict tone={esc.tone} title={`ESC 2024: ${esc.cls === 'none' ? 'no anticoagulation' : `Class ${esc.cls}`}`}><p>{esc.text}</p></Verdict>
        </div>
        {female && vasc.total !== va.total && acc.level === esc.level && <p className="text-sm text-muted-foreground">Same decision, different arithmetic: ACC/AHA keeps the sex point but raises the threshold for women by one; ESC removes the point.</p>}
        <div className="grid items-start gap-3 md:grid-cols-[1fr_200px]">
          <StrokeBars score={vasc.total} />
          <div className="space-y-2">
            <Stat label="Untreated stroke/TE rate" value={Number.isFinite(rate) ? `${rate} /100 py` : 'above table'} />
            <p className="text-xs text-muted-foreground">Olesen 2012 (Danish cohort, CHADS2 0-1, no anticoagulation) reports scores 0-4 only. ACC/AHA: low about &lt; 1%/y, intermediate 1-2%/y, high &gt; 2%/y; scores can over- or underestimate risk in a given population.</p>
          </div>
        </div>
        <div className="space-y-2 border-t pt-3">
          <h4 className="font-semibold">HAS-BLED</h4>
          <div className="grid gap-2 sm:grid-cols-2">
            {btog('htn', 'Uncontrolled hypertension, SBP > 160 mmHg')}
            {btog('renal', 'Abnormal renal function')}
            {btog('liver', 'Abnormal liver function')}
            {btog('bleeding', 'Prior major bleeding or predisposition')}
            {btog('labileInr', 'Labile INR (on warfarin)')}
            {btog('drugs', 'Antiplatelet or NSAID')}
            {btog('alcohol', 'Alcohol >= 8 drinks/week')}
          </div>
          <p className="text-xs text-muted-foreground">E (age &gt; 65 y) and S (prior stroke) are taken from the patient above.</p>
          <div className="grid gap-3 md:grid-cols-[1fr_1fr]">
            <ScoreTable title="HAS-BLED" items={bleed.items} total={bleed.total} />
            <div className="space-y-2">
              <Stat label="Major bleeding (Pisters 2010 derivation)" value={`${R.bleedRate(bleed.total)} /100 patient-years`} tone={bleed.total >= 3 ? RED : undefined} />
              <Verdict tone={bleed.total >= 3 ? 'warn' : 'info'} title={bleed.total >= 3 ? `HAS-BLED ${bleed.total}: high bleeding risk, not a veto` : `HAS-BLED ${bleed.total}`}>
                <p>Use the score to find and fix bleeding risks and to plan closer follow-up. ACC/AHA 2023: bleeding scores should not be used alone to decide anticoagulation (3: No Benefit).</p>
                {bleed.modifiable.length > 0 ? <><p className="mt-1 font-medium">Modifiable now:</p><ul className="list-disc pl-5">{bleed.modifiable.map((m) => <li key={m}>{m}</li>)}</ul></> : <p className="mt-1">No modifiable item ticked.</p>}
              </Verdict>
            </div>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ af 2. doac-dose */

const DOACS: { v: R.Doac; l: string }[] = [{ v: 'apixaban', l: 'Apixaban' }, { v: 'rivaroxaban', l: 'Rivaroxaban' }, { v: 'dabigatran', l: 'Dabigatran' }, { v: 'edoxaban', l: 'Edoxaban' }];
const DOAC_PRESETS: { l: string; v: Omit<R.DoacIn, 'drug'> }[] = [
  { l: '82 y woman, 58 kg, SCr 1.1', v: { age: 82, weightKg: 58, scr: 1.1, female: true, dialysis: false, pgpCyp3a4Strong: false, dronedaroneOrKeto: false } },
  { l: '44 y man, 92 kg, SCr 0.8', v: { age: 44, weightKg: 92, scr: 0.8, female: false, dialysis: false, pgpCyp3a4Strong: false, dronedaroneOrKeto: false } },
  { l: '78 y woman, 55 kg, SCr 1.3', v: { age: 78, weightKg: 55, scr: 1.3, female: true, dialysis: false, pgpCyp3a4Strong: false, dronedaroneOrKeto: false } },
  { l: '70 y man on hemodialysis', v: { age: 70, weightKg: 75, scr: 6, female: false, dialysis: true, pgpCyp3a4Strong: false, dronedaroneOrKeto: false } },
];

/** CrCl on a band with the label cut-offs. */
function CrclBand({ crcl }: { crcl: number }) {
  const W = 360, x = (v: number) => 10 + (Math.min(Math.max(v, 0), 150) / 150) * (W - 20);
  const cuts: [number, string][] = [[15, '15'], [30, '30'], [50, '50'], [95, '95']];
  return (
    <svg viewBox={`0 0 ${W} 54`} className="h-auto w-full" role="img" aria-label={`Creatinine clearance ${f0(crcl)} mL/min on the DOAC label cut-offs`}>
      <rect x={10} y={18} width={W - 20} height={10} rx={5} fill="hsl(255 30% 60% / .25)" />
      {cuts.map(([v, l]) => <g key={l} className="text-muted-foreground"><line x1={x(v)} x2={x(v)} y1={14} y2={32} stroke="currentColor" /><text x={x(v)} y={44} fontSize={10} textAnchor="middle" fill="currentColor">{l}</text></g>)}
      <text x={W - 10} y={44} fontSize={10} textAnchor="end" fill="currentColor" className="text-muted-foreground">150+</text>
      <circle cx={x(crcl)} cy={23} r={6} fill="hsl(255 70% 58%)" />
      <text x={x(crcl)} y={10} fontSize={10} textAnchor="middle" fontWeight={600} fill="hsl(255 70% 58%)">{f0(crcl)} mL/min</text>
    </svg>
  );
}

function DoacDose() {
  const [drug, setDrug] = useState<R.Doac>('apixaban');
  const [v, setV] = useState<Omit<R.DoacIn, 'drug'>>(DOAC_PRESETS[0].v);
  const [valve, setValve] = useState(false);
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((o) => ({ ...o, [k]: val }));
  const out = R.doacDose({ drug, ...v });
  const all = DOACS.map((d) => ({ d, r: R.doacDose({ drug: d.v, ...v }) }));
  const a = Math.round(v.age), w = Math.round(v.weightKg);
  return (
    <Frame id="doac-dose" title="DOAC dose by the label" sub="Cockcroft-Gault with actual body weight, as the US labels specify, then each drug's own rule. The criterion that fired is named." src={['rh-apixaban-label', 'rh-rivaroxaban-label', 'rh-dabigatran-label', 'rh-edoxaban-label', 'rh-esc-af-2024']}>
      <div className="space-y-3">
        <Chips items={DOAC_PRESETS.map((p, i) => ({ v: String(i), l: p.l }))} onPick={(k) => setV(DOAC_PRESETS[Number(k)].v)} label="Example patients" />
        <Segmented value={drug} onChange={setDrug} options={DOACS} label="Drug" />
        <div className="grid gap-3 sm:grid-cols-3">
          <Slider label="Age" value={v.age} min={18} max={100} unit=" y" onChange={(x) => set('age', x)} />
          <Slider label="Weight" value={v.weightKg} min={35} max={160} unit=" kg" onChange={(x) => set('weightKg', x)} />
          <Slider label="Serum creatinine" value={v.scr} min={0.4} max={8} step={0.1} unit=" mg/dL" onChange={(x) => set('scr', Math.round(x * 10) / 10)} hint={`= ${f0(v.scr * 88.4)} µmol/L`} />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Toggle label="Female" on={v.female} onChange={(x) => set('female', x)} hint="× 0.85 in Cockcroft-Gault" />
          <Toggle label="End-stage kidney disease on hemodialysis" on={v.dialysis} onChange={(x) => set('dialysis', x)} />
          <Toggle label="Combined strong CYP3A4 + P-gp inhibitor" on={v.pgpCyp3a4Strong} onChange={(x) => set('pgpCyp3a4Strong', x)} hint="Ketoconazole, itraconazole, ritonavir (apixaban rule)" />
          <Toggle label="Dronedarone or systemic ketoconazole (P-gp)" on={v.dronedaroneOrKeto} onChange={(x) => set('dronedaroneOrKeto', x)} hint="Dabigatran rule" />
          <Toggle label="Mechanical heart valve or moderate-severe mitral stenosis" on={valve} onChange={setValve} />
        </div>
        <div className="rounded-xl bg-muted/60 p-3 text-sm">
          <div className="font-medium">Cockcroft-Gault</div>
          <div className="tabular-nums">CrCl = (140 − {a}) × {w}{v.female ? ' × 0.85' : ''} / (72 × {v.scr.toFixed(1)}) = <b>{f0(out.crcl)} mL/min</b></div>
          <CrclBand crcl={out.crcl} />
        </div>
        {valve ? (
          <Verdict tone="stop" title="No DOAC: warfarin, INR 2.0-3.0">
            <p>DOACs are not for mechanical heart valves or moderate-severe mitral stenosis; ACC/AHA 2023 and ESC 2024 keep warfarin for these patients.</p>
          </Verdict>
        ) : (
          <Verdict tone={out.tone} title={`${DOACS.find((d) => d.v === drug)?.l}: ${out.dose}`}>
            <ul className="list-disc pl-5">{out.why.map((x) => <li key={x}>{x}</li>)}</ul>
          </Verdict>
        )}
        <div className="min-w-0 overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="mb-1 text-left text-xs text-muted-foreground">The same patient on each DOAC</caption>
            <thead><tr className="border-b text-left"><th className="py-1 pr-2">Drug</th><th className="py-1 pr-2">Label dose</th></tr></thead>
            <tbody>
              {all.map(({ d, r }) => (
                <tr key={d.v} className={cn('border-b', d.v === drug && 'bg-primary/5')}>
                  <td className="py-1 pr-2 font-medium">{d.l}</td>
                  <td className="py-1 pr-2" style={{ color: r.tone === 'stop' ? RED : r.tone === 'warn' ? AMBER : undefined }}>{valve ? 'not for valve AF' : r.dose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">ESC 2024: a reduced DOAC dose is not recommended unless the drug-specific criteria are met (III, B). The labels use Cockcroft-Gault, not eGFR.</p>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ af 3. af-rate-sim */

const RATE_DRUGS: { v: R.RateDrug; l: string; dose: string }[] = [
  { v: 'none', l: 'No drug', dose: '' },
  { v: 'betablocker', l: 'Beta-blocker', dose: 'Metoprolol 2.5-5 mg IV over 2 min, repeat every 10 min up to 3 doses; any LVEF (cautious when decompensated).' },
  { v: 'diltiazem', l: 'Diltiazem', dose: 'Diltiazem 0.25 mg/kg IV over 2 min, then 5-15 mg/h; only if LVEF > 40%.' },
  { v: 'digoxin', l: 'Digoxin', dose: 'Digoxin 0.25-0.5 mg IV, then 0.25 mg to a maximum of 1.0 mg in 24 h; slow onset; second-line acutely, useful with HF.' },
  { v: 'amiodarone', l: 'IV amiodarone', dose: 'IV amiodarone in the critically ill or decompensated HF (2b); may convert to sinus, so anticoagulation timing matters.' },
  { v: 'combo', l: 'Beta-blocker + digoxin', dose: 'Combination therapy when one drug is not enough (ESC 2024 IIa), avoiding bradycardia.' },
  { v: 'procainamide', l: 'Procainamide', dose: 'Procainamide 20-50 mg/min IV until the rhythm slows or converts, hypotension, QRS widening > 50% or 17 mg/kg.' },
];

/** Poincaré plot: each RR against the next. AF gives a scattered cloud; a regular rhythm a tight dot on the diagonal. */
function Poincare({ rr }: { rr: number[] }) {
  const pts = rr.slice(0, -1).map((x, i) => [x, rr[i + 1]] as [number, number]);
  return (
    <Plot w={260} h={230} x={[150, 1500]} y={[150, 1500]} xTicks={[300, 600, 900, 1200, 1500]} yTicks={[300, 600, 900, 1200, 1500]} xLabel="RR n (ms)" yLabel="RR n+1 (ms)" title="Poincaré plot of successive RR intervals" pad={{ l: 44, r: 10, t: 10, b: 36 }}>
      {(sx, sy) => (
        <g>
          <line x1={sx(150)} y1={sy(150)} x2={sx(1500)} y2={sy(1500)} stroke="currentColor" strokeOpacity={0.3} strokeDasharray="3 3" className="text-muted-foreground" />
          {pts.map(([a, b], i) => <circle key={`p${i}`} cx={sx(Math.min(a, 1500))} cy={sy(Math.min(b, 1500))} r={3} fill="hsl(255 70% 58% / .7)" />)}
        </g>
      )}
    </Plot>
  );
}

function AfRateSim() {
  const [pre, setPre] = useState(false);
  const [base, setBase] = useState(140);
  const [drug, setDrug] = useState<R.RateDrug>('none');
  const [ef, setEf] = useState<'pres' | 'red'>('pres');
  const [seed, setSeed] = useState(4);
  const lo = pre ? 160 : 90, hi = pre ? 260 : 170;
  const b = Math.min(hi, Math.max(lo, base));
  const resp = R.afResponse(b, drug, pre);
  const build = useMemo(() => R.buildTachy(pre ? 'preAf' : 'af', resp.rate, 10000, seed), [pre, resp.rate, seed]);
  const rr = useMemo(() => {
    const vs = build.sp.events.filter((e) => e.kind === 'V' && e.t < 10000).map((e) => e.t).sort((x, y) => x - y);
    return vs.slice(1).map((t, i) => t - vs[i]);
  }, [build]);
  const measured = rr.length ? 60000 / (rr.reduce((s, x) => s + x, 0) / rr.length) : NaN;
  const nodal = drug === 'betablocker' || drug === 'diltiazem' || drug === 'digoxin' || drug === 'combo';
  const d = RATE_DRUGS.find((x) => x.v === drug)!;
  let tone: 'ok' | 'warn' | 'stop' | 'info' = 'info';
  const msgs: string[] = [];
  if (pre && (nodal || drug === 'amiodarone')) { tone = 'stop'; msgs.push('Pre-excited AF: AV nodal blockers and IV amiodarone can speed conduction over the accessory pathway and cause VF (3: Harm). Cardiovert, or give procainamide.'); }
  else if (pre && drug === 'procainamide') { tone = 'warn'; msgs.push('Procainamide slows the accessory pathway; cardiovert at once if the patient becomes unstable, then refer for pathway ablation.'); }
  else if (pre) { tone = 'stop'; msgs.push('Very fast, irregular, wide and changing QRS: pre-excited AF. Pads on.'); }
  else if (drug === 'diltiazem' && ef === 'red') { tone = 'stop'; msgs.push('IV nondihydropyridine CCBs are harmful with LVEF < 40% (3: Harm): negative inotropy can precipitate cardiogenic shock. Use a beta-blocker cautiously, digoxin, or amiodarone if critically ill.'); }
  else if (drug === 'procainamide') { tone = 'warn'; msgs.push('Procainamide is not a rate-control drug in ordinary AF; it belongs to pre-excited AF or pharmacological conversion.'); }
  else if (drug === 'none') { msgs.push(resp.rate >= 110 ? 'Rate above the lenient target. Look for a driver (fever, sepsis, bleeding, thyrotoxicosis, pain) before adding drugs.' : 'Rate already under the lenient target.'); }
  else { tone = resp.rate < 110 ? 'ok' : 'warn'; msgs.push(resp.rate < 110 ? 'Resting rate under 110 /min: the lenient target (ESC 2024 IIa; RACE II noninferior to < 80 /min). Go stricter only if symptoms persist.' : 'Still above 110 /min: titrate, combine agents, or reconsider rhythm control.'); }
  return (
    <Frame id="af-rate-sim" title="AF rate-control simulator" sub="Set the untreated ventricular rate, choose a drug and the LVEF. The generated strip and the Poincaré plot show the irregularly irregular response; the warnings explain each choice." src={['rh-acc-af-2023', 'rh-esc-af-2024', 'rh-race2', 'rh-acc-svt-2015', 'rh-aha-2025-als']}>
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Slider label="Untreated ventricular rate" value={b} min={lo} max={hi} step={5} unit=" /min" onChange={setBase} />
          <div className="space-y-2">
            <Segmented value={ef} onChange={setEf} options={[{ v: 'pres', l: 'LVEF > 40%' }, { v: 'red', l: 'LVEF < 40%' }]} label="Left ventricle" />
            <Toggle label="Pre-excitation (WPW)" on={pre} onChange={(x) => { setPre(x); setBase(x ? 220 : 140); }} hint="AF conducting over an accessory pathway" />
          </div>
        </div>
        <Segmented value={drug} onChange={setDrug} options={RATE_DRUGS.map(({ v, l }) => ({ v, l }))} label="Drug" />
        <RhythmSheet build={build} lead="II" t0={0} windowMs={10000} why={false} label={`${pre ? 'Pre-excited AF' : 'AF'} at about ${resp.rate} per minute, lead II, with ladder`} wiggleAtria />
        <div className="grid items-start gap-3 md:grid-cols-[260px_1fr]">
          <Poincare rr={rr} />
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Mean rate on strip" value={`${f0(measured)} /min`} tone={measured >= 110 ? RED : GREEN} />
              <Stat label="RR range" value={rr.length ? `${f0(Math.min(...rr))}-${f0(Math.max(...rr))} ms` : '–'} />
            </div>
            <Verdict tone={tone} title={pre ? 'Pre-excited AF' : drug === 'none' ? 'Untreated AF' : d.l}>
              {msgs.map((m) => <p key={m}>{m}</p>)}
              {d.dose && <p className="mt-1 text-xs">{d.dose}</p>}
            </Verdict>
            <Button variant="outline" onClick={() => setSeed((x) => (x % 97) + 1)} aria-label="New strip with the same settings"><Shuffle className="h-4 w-4" />New strip</Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">The size of each drug's effect is an illustrative model, not trial data; the directions and warnings follow the guidelines.</p>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ af 4. af-strategy */

type Step = { k: string; title: string; text: ReactNode; tone: 'ok' | 'warn' | 'stop' | 'info' };

function AfStrategy() {
  const [unstable, setUnstable] = useState(false);
  const [pre, setPre] = useState(false);
  const [dur, setDur] = useState<R.DurBand>('24to48');
  const [oac3, setOac3] = useState(false);
  const [female, setFemale] = useState(false);
  const [vascIn, setVasc] = useState(2);
  const [ef, setEf] = useState<'pres' | 'red'>('pres');
  const [sym, setSym] = useState<'few' | 'many'>('many');
  const [early, setEarly] = useState(true);
  const vasc = Math.max(female ? 1 : 0, vascIn);
  const va = vasc - (female ? 1 : 0);
  const acc = R.accAhaOac(vasc, female);
  const esc = R.escOac(va);
  const cv = R.cvTiming(dur, vasc, oac3);
  const steps: Step[] = [];
  if (unstable) steps.push({ k: 's', title: '1. Unstable: synchronized cardioversion now', tone: 'stop', text: 'Hypotension, shock, ischemia or acute HF caused by the rate: synchronized cardioversion (biphasic, initial >= 200 J), sedation if it does not delay the shock. Start anticoagulation as soon as possible and continue >= 4 weeks.' });
  else if (pre) steps.push({ k: 's', title: '1. Stable pre-excited AF', tone: 'stop', text: 'No AV nodal blockers or IV amiodarone. Procainamide or elective synchronized cardioversion; then pathway ablation.' });
  else steps.push({ k: 's', title: '1. Stable: look for the driver', tone: 'ok', text: 'Check for sepsis, bleeding, thyrotoxicosis, PE, alcohol, surgery. ECG, echo for LVEF and valves.' });
  steps.push({ k: 'a', title: '2. Anticoagulation by the score', tone: acc.level === 2 || esc.level === 2 ? 'stop' : acc.level || esc.level ? 'warn' : 'ok', text: <><p>CHA2DS2-VASc {vasc}{female ? ' (woman)' : ''} / CHA2DS2-VA {va}.</p><p>ACC/AHA 2023: {acc.text}</p><p>ESC 2024: {esc.text}</p></> });
  if (!pre) steps.push({ k: 'r', title: '3. Rate control', tone: ef === 'red' ? 'warn' : 'info', text: ef === 'red' ? 'LVEF < 40%: beta-blocker with care, or digoxin; IV amiodarone if critically ill. No diltiazem or verapamil (3: Harm).' : 'Beta-blocker or diltiazem/verapamil (LVEF > 40%); digoxin if these fail. Target resting HR < 110 /min (lenient), stricter if symptoms persist.' });
  const rhythmWhy: string[] = [];
  if (early) rhythmWhy.push('diagnosed within 12 months: early rhythm control (EAST-AFNET 4; ESC 2024 IIa)');
  if (sym === 'many') rhythmWhy.push('symptoms despite rate control');
  if (ef === 'red') rhythmWhy.push('HFrEF: catheter ablation Class 1 in appropriate patients (CASTLE-AF, CASTLE-HTx)');
  steps.push({ k: 'h', title: `${pre ? 3 : 4}. Rhythm control`, tone: rhythmWhy.length ? 'warn' : 'info', text: rhythmWhy.length ? <><p>Favour rhythm control: {rhythmWhy.join('; ')}.</p><p>Catheter ablation is first-line in selected patients; flecainide or propafenone only without structural heart disease.</p></> : 'Rate control alone is reasonable if asymptomatic and AF is long established; revisit at each review.' });
  if (!unstable) steps.push({ k: 'c', title: `${pre ? 4 : 5}. Cardioversion timing (${R.DUR_LABEL[dur]})`, tone: cv.accEarly && cv.escEarly ? 'ok' : cv.accEarly || cv.escEarly ? 'warn' : 'stop', text: <><p><b>ACC/AHA 2023:</b> {cv.acc}</p><p><b>ESC 2024:</b> {cv.esc}</p><p>{cv.after}</p></> });
  steps.push({ k: 'f', title: `${steps.length + 1}. Risk factors, every visit`, tone: 'info', text: 'Weight loss >= 10% if overweight, alcohol <= 3 drinks/week (ESC) or none, 210 min/week exercise, blood pressure control, sleep apnea assessment, no smoking.' });
  const col: Record<Step['tone'], string> = { ok: GREEN, warn: AMBER, stop: RED, info: 'hsl(215 75% 55%)' };
  return (
    <Frame id="af-strategy" title="AF management pathway" sub="Describe the patient; the pathway assembles the plan step by step and shows where ACC/AHA 2023 and ESC 2024 agree or differ." src={['rh-acc-af-2023', 'rh-esc-af-2024', 'rh-east', 'rh-castle-af', 'rh-aha-2025-als']}>
      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <Toggle label="Unstable from the rate" on={unstable} onChange={setUnstable} hint="Hypotension, shock, ischemic pain, acute HF, altered mentation" />
          <Toggle label="Pre-excitation (wide, varying QRS)" on={pre} onChange={setPre} />
          <Toggle label="Female" on={female} onChange={setFemale} />
          <Toggle label="Already >= 3 weeks of therapeutic anticoagulation" on={oac3} onChange={setOac3} />
          <Toggle label="AF diagnosed within the last 12 months" on={early} onChange={setEarly} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Slider label="CHA2DS2-VASc" value={vasc} min={female ? 1 : 0} max={9} onChange={setVasc} hint={`CHA2DS2-VA ${va}`} />
          <Segmented value={dur} onChange={setDur} options={(Object.keys(R.DUR_LABEL) as R.DurBand[]).map((k) => ({ v: k, l: R.DUR_LABEL[k] }))} label="Duration of this episode" />
          <Segmented value={ef} onChange={setEf} options={[{ v: 'pres', l: 'LVEF > 40%' }, { v: 'red', l: 'LVEF < 40%' }]} label="Left ventricle" />
          <Segmented value={sym} onChange={setSym} options={[{ v: 'many', l: 'Symptomatic' }, { v: 'few', l: 'Few or no symptoms' }]} label="Symptoms" />
        </div>
        <ol className="relative space-y-3 border-l-2 border-muted pl-5" aria-live="polite">
          {steps.map((s) => (
            <li key={s.k} className="relative">
              <span className="absolute -left-[27px] top-1 h-3.5 w-3.5 rounded-full border-2 border-background" style={{ background: col[s.tone] }} aria-hidden />
              <Verdict tone={s.tone} title={s.title}><div className="space-y-1">{s.text}</div></Verdict>
            </li>
          ))}
        </ol>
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
  'stroke-bleed': () => <StrokeBleed />,
  'doac-dose': () => <DoacDose />,
  'af-rate-sim': () => <AfRateSim />,
  'af-strategy': () => <AfStrategy />,
};
