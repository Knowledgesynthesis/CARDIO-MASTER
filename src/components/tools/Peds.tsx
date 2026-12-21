/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Sorter } from './Kit';
import { Chips, StripView, TwelveLeadView } from './Ecg';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Plot } from '@/components/ui/Plot';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as E from '@/lib/clinical/ecg';
import * as P from '@/lib/clinical/peds';

/* ═══════════════════════════ shared helpers */

const f0 = (v: number) => (Number.isFinite(v) ? Math.round(v).toString() : '–');
const f1 = (v: number) => (Number.isFinite(v) ? (Math.round(v * 10) / 10).toFixed(1) : '–');
const f2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '–');
/** Saturation to colour: 40% deep blue, 100% red, purple in between; null = no flow (gray). */
const satHue = (s: number) => 230 + 130 * Math.min(1, Math.max(0, (s - 40) / 60));
const satColor = (s: number | null, a = 1) => (s == null ? `hsl(0 0% 55% / ${a * 0.5})` : `hsl(${satHue(s) % 360} 70% 50% / ${a})`);
const prefersReduced = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** requestAnimationFrame phase that stops on unmount and pauses when the tab is hidden. */
function usePhase(playing: boolean) {
  const [phase, setPhase] = useState(0);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!playing || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;
    let raf = 0;
    const step = (ts: number) => {
      if (document.hidden) { last.current = null; raf = requestAnimationFrame(step); return; }
      if (last.current != null && ts - last.current < 33) { raf = requestAnimationFrame(step); return; }
      const dt = last.current == null ? 0 : ts - last.current;
      last.current = ts;
      setPhase((p) => (p + dt * 0.03) % 1200);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); last.current = null; };
  }, [playing]);
  return phase;
}

/* ═══════════════════════════ 1. fetal-circulation */

type Lesion = 'normal' | 'tga' | 'hlhs' | 'coarc' | 'tof' | 'pda';
type ShuntState = 'R>L' | 'L>R' | 'bidir' | 'closed' | 'restrictive' | 'closing' | 'open';
interface CircState {
  /** saturations (%), null = no forward flow */
  s: { uv: number | null; ivc: number; svc: number; ra: number; rv: number; pa: number; pv: number; la: number; lv: number | null; ao: number | null; dao: number | null };
  dv: ShuntState; fo: ShuntState; da: ShuntState; vsd?: ShuntState;
  /** relative flows: lungs (Qp), upper body, lower body (1 = normal neonatal) */
  qp: number; upper: number; lower: number;
  tone: Tone; title: string; note: string;
}
const STAGES = [
  { l: 'Fetus', t: 'before birth', pvr: 1, svr: 0.35, pa: 52, ao: 48 },
  { l: 'First breaths', t: 'cord clamped, seconds to minutes', pvr: 0.5, svr: 0.8, pa: 45, ao: 60 },
  { l: 'Foramen ovale shuts', t: 'minutes to hours', pvr: 0.4, svr: 0.85, pa: 38, ao: 62 },
  { l: 'Ductus closes', t: 'about 1-3 days', pvr: 0.3, svr: 0.9, pa: 30, ao: 65 },
  { l: 'Two weeks', t: 'PVR near adult level', pvr: 0.15, svr: 1, pa: 22, ao: 70 },
];
const FETAL: CircState['s'] = { uv: 80, ivc: 67, svc: 40, ra: 55, rv: 50, pa: 50, pv: 45, la: 63, lv: 63, ao: 63, dao: 55 };
const NORMAL: CircState[] = [
  { s: FETAL, dv: 'open', fo: 'R>L', da: 'R>L', qp: 0.2, upper: 1, lower: 1, tone: 'info', title: 'Two circuits in parallel', note: 'The placenta oxygenates. Umbilical-vein blood (about 80%) bypasses the liver through the ductus venosus and streams across the foramen ovale to the left heart, so the brain gets the best blood (ascending aorta about 60-68%). High PVR sends most right-ventricular output through the ductus arteriosus to the descending aorta; the lungs take about 16% of output.' },
  { s: { uv: null, ivc: 65, svc: 60, ra: 63, rv: 63, pa: 78, pv: 97, la: 96, lv: 96, ao: 93, dao: 90 }, dv: 'closing', fo: 'L>R', da: 'bidir', qp: 0.9, upper: 1, lower: 1, tone: 'info', title: 'Lungs open, placenta gone', note: 'Air and oxygen drop PVR sharply and pulmonary flow rises many-fold; clamping the cord removes the low-resistance placenta, so SVR rises. Ductal flow turns left-to-right within about 10 minutes. Pulmonary veins now return fully saturated blood.' },
  { s: { uv: null, ivc: 68, svc: 68, ra: 68, rv: 68, pa: 76, pv: 99, la: 98, lv: 98, ao: 97, dao: 97 }, dv: 'closing', fo: 'closed', da: 'L>R', qp: 1.05, upper: 1, lower: 1, tone: 'info', title: 'Foramen ovale flap closes', note: 'Left atrial pressure now exceeds right, pressing the flap against the septum (functional closure; anatomical sealing takes months). A small left-to-right ductal shunt remains.' },
  { s: { uv: null, ivc: 70, svc: 70, ra: 70, rv: 70, pa: 70, pv: 99, la: 98, lv: 98, ao: 98, dao: 98 }, dv: 'closed', fo: 'closed', da: 'closed', qp: 1, upper: 1, lower: 1, tone: 'ok', title: 'Circuits in series', note: 'Oxygen-driven constriction closes the ductus arteriosus functionally over days; the ductus venosus has constricted as umbilical flow stopped. Pulmonary artery pressure is about half systemic at 24 h.' },
  { s: { uv: null, ivc: 70, svc: 70, ra: 70, rv: 70, pa: 70, pv: 99, la: 98, lv: 98, ao: 98, dao: 98 }, dv: 'closed', fo: 'closed', da: 'closed', qp: 1, upper: 1, lower: 1, tone: 'ok', title: 'Adult pattern', note: 'PVR reaches adult levels by about 2 weeks. This is why left-to-right shunts (VSD, PDA) get louder and cause heart failure at 4-6 weeks. Remnants: ligamentum venosum, fossa ovalis, ligamentum arteriosum.' },
];
const LESION_STATES: Record<Exclude<Lesion, 'normal'>, CircState[]> = {
  tga: [
    { s: { uv: 80, ivc: 67, svc: 40, ra: 55, rv: 55, pa: 62, pv: 45, la: 62, lv: 62, ao: 55, dao: 58 }, dv: 'open', fo: 'R>L', da: 'R>L', qp: 0.25, upper: 1, lower: 1, tone: 'info', title: 'd-TGA in the fetus: well tolerated', note: 'The aorta arises from the right ventricle and the pulmonary artery from the left. The placenta still oxygenates, so the fetus grows, but the brain receives the less saturated right-heart blood.' },
    { s: { uv: null, ivc: 55, svc: 50, ra: 56, rv: 56, pa: 93, pv: 98, la: 97, lv: 93, ao: 68, dao: 72 }, dv: 'closing', fo: 'L>R', da: 'bidir', qp: 1.4, upper: 1, lower: 1, tone: 'warn', title: 'Parallel circuits: mixing keeps the baby alive', note: 'Body blood returns to the body and lung blood to the lungs. Saturated blood reaches the aorta only where the circuits mix: the foramen ovale and the ductus. Severe cyanosis appears within hours.' },
    { s: { uv: null, ivc: 36, svc: 35, ra: 45, rv: 45, pa: 98, pv: 99, la: 98, lv: 98, ao: 50, dao: 52 }, dv: 'closing', fo: 'restrictive', da: 'L>R', qp: 1.3, upper: 1, lower: 1, tone: 'stop', title: 'Restrictive foramen ovale', note: 'With little atrial mixing the systemic saturation falls to about 50% and acidosis follows. Start PGE1 and arrange balloon atrial septostomy.' },
    { s: { uv: null, ivc: 28, svc: 28, ra: 35, rv: 35, pa: 99, pv: 99, la: 99, lv: 99, ao: 38, dao: 38 }, dv: 'closed', fo: 'restrictive', da: 'closed', qp: 1, upper: 0.7, lower: 0.7, tone: 'stop', title: 'Ductus closes: no mixing left', note: 'Not compatible with life without mixing. PGE1 reopens the duct; septostomy opens the atrial septum; the arterial switch follows, usually in the first week.' },
    { s: { uv: null, ivc: 28, svc: 28, ra: 35, rv: 35, pa: 99, pv: 99, la: 99, lv: 99, ao: 38, dao: 38 }, dv: 'closed', fo: 'restrictive', da: 'closed', qp: 1, upper: 0.5, lower: 0.5, tone: 'stop', title: 'Would not reach 2 weeks untreated', note: 'Definitive repair (arterial switch) is done in the first week of life; survival after surgery exceeds 95%.' },
  ],
  hlhs: [
    { s: { uv: 80, ivc: 67, svc: 40, ra: 58, rv: 58, pa: 58, pv: 45, la: 70, lv: null, ao: 58, dao: 58 }, dv: 'open', fo: 'L>R', da: 'R>L', qp: 0.2, upper: 1, lower: 1, tone: 'info', title: 'HLHS in the fetus', note: 'The left ventricle is tiny. Placental blood crosses the foramen ovale the "wrong" way (left to right) and the right ventricle pumps everything: to the lungs, and through the ductus to the whole body, filling the arch and coronaries backwards.' },
    { s: { uv: null, ivc: 60, svc: 58, ra: 82, rv: 82, pa: 82, pv: 97, la: 97, lv: null, ao: 82, dao: 82 }, dv: 'closing', fo: 'L>R', da: 'R>L', qp: 1.3, upper: 1, lower: 1, tone: 'warn', title: 'Balanced on the ductus', note: 'Systemic flow depends entirely on the open ductus. As PVR falls, more output goes to the lungs and less to the body: avoid oxygen and hyperventilation, target SpO2 about 70-80%, start PGE1 0.05-0.1 mcg/kg/min.' },
    { s: { uv: null, ivc: 52, svc: 50, ra: 60, rv: 60, pa: 60, pv: 97, la: 97, lv: null, ao: 60, dao: 60 }, dv: 'closing', fo: 'restrictive', da: 'R>L', qp: 0.8, upper: 0.9, lower: 0.9, tone: 'stop', title: 'Restrictive atrial septum', note: 'In HLHS the atrial septum must stay open: pulmonary venous blood has no other exit. A restrictive septum causes severe cyanosis and pulmonary venous congestion and needs emergency opening.' },
    { s: { uv: null, ivc: 45, svc: 45, ra: 80, rv: 80, pa: 80, pv: 97, la: 97, lv: null, ao: null, dao: null }, dv: 'closed', fo: 'L>R', da: 'closed', qp: 1.8, upper: 0.1, lower: 0.1, tone: 'stop', title: 'Ductus closes: shock', note: 'With the duct shut the right ventricle can only pump to the lungs. The body and coronaries lose flow: gray, pulseless, acidotic, usually at 24-48 h. PGE1 now, then Norwood in week 1, Glenn at 3-6 months, Fontan at 18-36 months.' },
    { s: { uv: null, ivc: 45, svc: 45, ra: 80, rv: 80, pa: 80, pv: 97, la: 97, lv: null, ao: null, dao: null }, dv: 'closed', fo: 'L>R', da: 'closed', qp: 1.8, upper: 0, lower: 0, tone: 'stop', title: 'Fatal without the ductus', note: 'Survival depends on keeping the duct open until surgery, or on transplant.' },
  ],
  coarc: [
    { s: FETAL, dv: 'open', fo: 'R>L', da: 'R>L', qp: 0.2, upper: 1, lower: 1, tone: 'info', title: 'Critical coarctation in the fetus', note: 'The narrowing sits beside the ductus. Ductal flow feeds the descending aorta below it, so the fetus is fine.' },
    { s: { uv: null, ivc: 62, svc: 62, ra: 63, rv: 63, pa: 70, pv: 97, la: 96, lv: 96, ao: 96, dao: 85 }, dv: 'closing', fo: 'L>R', da: 'R>L', qp: 0.9, upper: 1, lower: 0.9, tone: 'warn', title: 'Differential cyanosis', note: 'While PVR is still high, the ductus sends right-heart blood to the lower body: the foot saturation reads lower than the right hand. The 2020 screen catches this only if the gap exceeds 3% or the foot falls below 95%.' },
    { s: { uv: null, ivc: 66, svc: 66, ra: 66, rv: 66, pa: 72, pv: 99, la: 98, lv: 98, ao: 97, dao: 90 }, dv: 'closing', fo: 'closed', da: 'R>L', qp: 0.95, upper: 1, lower: 0.85, tone: 'warn', title: 'Lower body still fed by the ductus', note: 'Lower-body perfusion still depends on the duct. Femoral pulses may be palpable now; one normal check does not clear the baby.' },
    { s: { uv: null, ivc: 60, svc: 68, ra: 66, rv: 66, pa: 66, pv: 99, la: 98, lv: 98, ao: 98, dao: 98 }, dv: 'closed', fo: 'closed', da: 'closed', qp: 1, upper: 1, lower: 0.15, tone: 'stop', title: 'Ductus closes: lower-body shock', note: 'The left ventricle faces a near-complete obstruction: weak or absent femoral pulses, arm-leg BP gradient, acidosis, renal failure. Saturations may look normal, so oximetry can miss it. PGE1 reopens the duct; surgical repair follows.' },
    { s: { uv: null, ivc: 60, svc: 68, ra: 66, rv: 66, pa: 66, pv: 99, la: 98, lv: 98, ao: 98, dao: 98 }, dv: 'closed', fo: 'closed', da: 'closed', qp: 1, upper: 1, lower: 0.1, tone: 'stop', title: 'Untreated: cardiogenic shock', note: 'Left-sided obstructions are the lesions screening most often misses: feel the femoral pulses and compare arm and leg BP.' },
  ],
  tof: [
    { s: { uv: 80, ivc: 67, svc: 40, ra: 55, rv: 55, pa: 55, pv: 45, la: 63, lv: 63, ao: 60, dao: 58 }, dv: 'open', fo: 'R>L', da: 'R>L', vsd: 'bidir', qp: 0.1, upper: 1, lower: 1, tone: 'info', title: 'TOF with severe outflow obstruction', note: 'The large VSD lets both ventricles eject into the overriding aorta; the narrow right ventricular outflow tract limits pulmonary flow.' },
    { s: { uv: null, ivc: 60, svc: 58, ra: 62, rv: 62, pa: 90, pv: 98, la: 97, lv: 96, ao: 86, dao: 86 }, dv: 'closing', fo: 'L>R', da: 'L>R', vsd: 'R>L', qp: 0.8, upper: 1, lower: 1, tone: 'warn', title: 'Lungs fed partly by the ductus', note: 'Blood crosses the VSD right-to-left into the aorta; the aorta feeds the lungs through the ductus. A saturation around 85% looks reassuring but depends on the duct.' },
    { s: { uv: null, ivc: 62, svc: 60, ra: 62, rv: 62, pa: 90, pv: 99, la: 98, lv: 96, ao: 86, dao: 86 }, dv: 'closing', fo: 'closed', da: 'L>R', vsd: 'R>L', qp: 0.8, upper: 1, lower: 1, tone: 'warn', title: 'Still ductal dependent', note: 'The atrial shunt closes; pulmonary flow still leans on the ductus.' },
    { s: { uv: null, ivc: 45, svc: 42, ra: 45, rv: 45, pa: 45, pv: 99, la: 98, lv: 96, ao: 65, dao: 65 }, dv: 'closed', fo: 'closed', da: 'closed', vsd: 'R>L', qp: 0.35, upper: 1, lower: 1, tone: 'stop', title: 'Ductus closes: deep cyanosis', note: 'Pulmonary flow collapses and saturation falls to about 65%. PGE1 reopens the duct; a shunt, catheter intervention or early repair follows. With milder obstruction a child is not ductal dependent but can have spells.' },
    { s: { uv: null, ivc: 45, svc: 42, ra: 45, rv: 45, pa: 45, pv: 99, la: 98, lv: 96, ao: 65, dao: 65 }, dv: 'closed', fo: 'closed', da: 'closed', vsd: 'R>L', qp: 0.35, upper: 1, lower: 1, tone: 'stop', title: 'Untreated: progressive hypoxemia', note: 'Elective complete repair is usually done at 2-6 months in infants who are not ductal dependent.' },
  ],
  pda: [
    NORMAL[0], NORMAL[1], NORMAL[2],
    { s: { uv: null, ivc: 70, svc: 70, ra: 70, rv: 70, pa: 84, pv: 99, la: 98, lv: 98, ao: 98, dao: 97 }, dv: 'closed', fo: 'closed', da: 'L>R', qp: 1.8, upper: 1, lower: 0.9, tone: 'warn', title: 'The ductus stays open', note: 'Common in prematurity. Aortic blood runs into the pulmonary artery throughout the cycle (continuous "machinery" murmur, a step-up in PA saturation); diastolic run-off widens the pulse pressure and the pulses bound.' },
    { s: { uv: null, ivc: 70, svc: 70, ra: 70, rv: 70, pa: 88, pv: 99, la: 98, lv: 98, ao: 98, dao: 97 }, dv: 'closed', fo: 'closed', da: 'L>R', qp: 2.4, upper: 1, lower: 0.85, tone: 'warn', title: 'Shunt grows as PVR falls', note: 'Lower PVR means more left-to-right flow: tachypnea, poor feeding and heart failure. Medical or catheter/surgical closure depends on gestation and size.' },
  ],
};
const LESIONS: { v: Lesion; l: string }[] = [
  { v: 'normal', l: 'Normal' }, { v: 'tga', l: 'd-TGA' }, { v: 'hlhs', l: 'HLHS' }, { v: 'coarc', l: 'Coarctation' }, { v: 'tof', l: 'Severe TOF' }, { v: 'pda', l: 'Persistent PDA' },
];
const SHUNT_LABEL: Record<ShuntState, string> = { 'R>L': 'right-to-left', 'L>R': 'left-to-right', bidir: 'bidirectional', closed: 'closed', restrictive: 'restrictive', closing: 'closing', open: 'open' };

function Box({ x, y, w, h, label, sat, faded, sub }: { x: number; y: number; w: number; h: number; label: string; sat: number | null; faded?: boolean; sub?: string }) {
  return (
    <g opacity={faded ? 0.5 : 1}>
      <rect x={x} y={y} width={w} height={h} rx={8} fill={satColor(sat, 0.22)} stroke={satColor(sat)} strokeWidth={2} />
      <text x={x + w / 2} y={y + h / 2 - 2} textAnchor="middle" fontSize={10} fontWeight={600} fill="currentColor">{label}</text>
      <text x={x + w / 2} y={y + h / 2 + 11} textAnchor="middle" fontSize={10} fill="currentColor">{sub ?? (sat == null ? 'no flow' : `${sat}%`)}</text>
    </g>
  );
}
/** A vessel: solid when flowing, with moving dashes; width by relative flow. */
function Vessel({ d, sat, flow = 1, phase }: { d: string; sat: number | null; flow?: number; phase: number }) {
  const w = 1.5 + 4 * Math.min(1.6, Math.max(0, flow));
  if (flow <= 0.02 || sat == null) return <path d={d} fill="none" stroke="hsl(0 0% 55% / .5)" strokeWidth={2} strokeDasharray="3 4" />;
  return (
    <g>
      <path d={d} fill="none" stroke={satColor(sat, 0.85)} strokeWidth={w} strokeLinecap="round" />
      <path d={d} fill="none" stroke="hsl(0 0% 100% / .7)" strokeWidth={Math.max(1, w / 3)} strokeDasharray="2 10" strokeDashoffset={-phase} strokeLinecap="round" />
    </g>
  );
}
function Shunt({ d, dRev, state, sat, satRev, phase, label, lx, ly }: { d: string; dRev: string; state: ShuntState; sat: number | null; satRev: number | null; phase: number; label: string; lx: number; ly: number }) {
  const closed = state === 'closed';
  const path = state === 'L>R' ? dRev : d;
  const s = state === 'L>R' ? satRev : sat;
  return (
    <g>
      {closed ? (
        <path d={d} fill="none" stroke="hsl(0 0% 55% / .7)" strokeWidth={2} strokeDasharray="2 3" />
      ) : (
        <>
          <path d={path} fill="none" stroke={satColor(s, 0.9)} strokeWidth={state === 'restrictive' || state === 'closing' ? 2.5 : 5} strokeLinecap="round" />
          <path d={path} fill="none" stroke="hsl(0 0% 100% / .8)" strokeWidth={1.6} strokeDasharray={state === 'bidir' ? '2 4' : '2 8'} strokeDashoffset={state === 'bidir' ? 0 : -phase} strokeLinecap="round" />
        </>
      )}
      <text x={lx} y={ly} textAnchor="middle" fontSize={9} fontWeight={600} fill="currentColor" className={closed ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-300'}>{label}: {SHUNT_LABEL[state]}</text>
    </g>
  );
}

function FetalCirculation() {
  const [stage, setStage] = useState(0);
  const [lesion, setLesion] = useState<Lesion>('normal');
  const [playing, setPlaying] = useState(() => !prefersReduced());
  const phase = usePhase(playing);
  const list = lesion === 'normal' ? NORMAL : LESION_STATES[lesion];
  const st = list[stage];
  const S = STAGES[stage];
  const s = st.s;
  const tga = lesion === 'tga';
  const hlhs = lesion === 'hlhs';
  const prev = stage > 0 ? list[stage - 1] : null;
  const changes: string[] = [];
  if (prev) {
    (['dv', 'fo', 'da'] as const).forEach((k) => {
      if (prev[k] !== st[k]) changes.push(`${{ dv: 'Ductus venosus', fo: 'Foramen ovale', da: 'Ductus arteriosus' }[k]}: ${SHUNT_LABEL[prev[k]]} → ${SHUNT_LABEL[st[k]]}`);
    });
    const fmt = (v: number | null) => (v == null ? 'no flow' : `${v}%`);
    if (prev.s.ao !== s.ao) changes.push(`Blood to the brain: ${fmt(prev.s.ao)} → ${fmt(s.ao)}`);
    if (prev.s.dao !== s.dao) changes.push(`Blood to the lower body: ${fmt(prev.s.dao)} → ${fmt(s.dao)}`);
  }
  return (
    <Frame id="fetal-circulation" title="Fetal circulation and the transition at birth" sub="Step through birth and watch the three shunts close; then pick a lesion to see what closing the ductus does." src={['pd-morton2016', 'pd-prsa2014', 'pd-sun2015', 'pd-tan2020', 'pd-merck-hlhs', 'pd-merck-tga']}>
      <div className="grid gap-3 lg:grid-cols-[1fr_17rem]">
        <div className="min-w-0">
          <svg viewBox="0 0 400 330" className="h-auto w-full" role="img" aria-label={`Circulation diagram: ${LESIONS.find((x) => x.v === lesion)?.l}, ${S.l}`}>
            <Vessel d="M75 40 L90 110" sat={s.svc} flow={st.upper} phase={phase} />
            <Vessel d="M60 286 L95 156" sat={s.ivc} flow={st.lower} phase={phase} />
            <Vessel d="M110 156 L125 200" sat={s.ra} flow={1} phase={phase} />
            <Vessel d="M290 156 L270 200" sat={s.la} flow={hlhs ? 0 : 1} phase={phase} />
            {tga ? (
              <>
                <Vessel d="M135 200 L155 88" sat={s.rv} flow={1} phase={phase} />
                <Vessel d="M285 200 L265 88" sat={s.lv} flow={1} phase={phase} />
              </>
            ) : (
              <>
                <Vessel d="M150 200 L250 88" sat={s.rv} flow={lesion === 'tof' ? Math.max(0.15, st.qp * 0.6) : 1} phase={phase} />
                <Vessel d="M250 200 L160 88" sat={s.lv} flow={hlhs ? 0 : 1} phase={phase} />
              </>
            )}
            <Vessel d="M265 60 L290 40" sat={s.pa} flow={st.qp} phase={phase} />
            <Vessel d="M340 40 L305 110" sat={s.pv} flow={st.qp} phase={phase} />
            <Vessel d="M150 60 L100 40" sat={s.ao} flow={st.upper} phase={phase} />
            <Vessel d="M120 74 L40 74 L40 286" sat={s.dao} flow={st.lower} phase={phase} />
            {lesion === 'coarc' && <g><rect x={33} y={148} width={14} height={10} rx={2} fill="hsl(0 0% 45%)" /><text x={50} y={156} fontSize={8} fill="currentColor">coarctation</text></g>}
            <Shunt d="M160 300 L72 240" dRev="M72 240 L160 300" state={st.dv} sat={s.uv} satRev={s.ivc} phase={phase} label="Ductus venosus" lx={150} ly={262} />
            <Shunt d="M150 133 L250 133" dRev="M250 133 L150 133" state={st.fo} sat={s.ra} satRev={s.la} phase={phase} label="Foramen ovale" lx={200} ly={126} />
            <Shunt d="M230 74 L190 74" dRev="M190 74 L230 74" state={st.da} sat={s.pa} satRev={s.ao} phase={phase} label="Ductus arteriosus" lx={210} ly={54} />
            {st.vsd && <Shunt d="M170 223 L230 223" dRev="M230 223 L170 223" state={st.vsd} sat={s.rv} satRev={s.lv} phase={phase} label="VSD" lx={200} ly={194} />}
            <Box x={20} y={8} w={110} h={32} label="Brain, upper body" sat={s.ao} />
            <Box x={250} y={8} w={130} h={32} label={stage === 0 ? 'Lungs (fluid-filled)' : 'Lungs'} sat={s.pv} />
            <Box x={120} y={60} w={70} h={28} label="Aorta" sat={s.ao} />
            <Box x={230} y={60} w={70} h={28} label="Pulm. artery" sat={s.pa} />
            <Box x={70} y={110} w={80} h={46} label="RA" sat={s.ra} />
            <Box x={250} y={110} w={80} h={46} label="LA" sat={s.la} />
            <Box x={90} y={200} w={80} h={46} label={tga ? 'RV → aorta' : 'RV'} sat={s.rv} />
            <Box x={230} y={200} w={80} h={46} label={hlhs ? 'LV (tiny)' : tga ? 'LV → PA' : 'LV'} sat={s.lv} faded={hlhs} />
            <Box x={20} y={286} w={110} h={32} label="Lower body" sat={s.dao} />
            <Box x={160} y={286} w={90} h={32} label="Placenta" sat={s.uv} faded={s.uv == null} sub={s.uv == null ? 'removed' : `UV ${s.uv}%`} />
            <g fontSize={9} fill="currentColor" className="text-muted-foreground">
              <text x={262} y={300}>Systolic pressure</text>
              <text x={262} y={312}>PA {S.pa} · Ao {S.ao} mmHg</text>
              <text x={262} y={324}>{S.pa > S.ao ? 'PA > Ao: duct runs R→L' : 'Ao > PA: duct runs L→R'}</text>
            </g>
          </svg>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>Saturation:</span>
            <span className="h-2.5 w-32 rounded-full" style={{ background: `linear-gradient(90deg, ${satColor(40)}, ${satColor(70)}, ${satColor(100)})` }} aria-hidden />
            <span>40% → 100%</span>
            <span className="ml-auto">Rounded teaching values</span>
          </div>
        </div>
        <div className="space-y-3">
          <Segmented label="Lesion" value={lesion} onChange={setLesion} options={LESIONS} />
          <Slider label={`Step ${stage + 1} of 5: ${S.l}`} value={stage} min={0} max={4} onChange={(v) => setStage(Math.round(P.clampN(v, 0, 4)))} hint={S.t} />
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStage((v) => Math.max(0, v - 1))} disabled={stage === 0} aria-label="Previous step">Back</Button>
            <Button onClick={() => setStage((v) => Math.min(4, v + 1))} disabled={stage === 4} aria-label="Next step">Next step</Button>
            <Button variant="ghost" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause flow animation' : 'Play flow animation'}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="To the brain" value={s.ao == null ? 'no flow' : `${s.ao}%`} tone={satColor(s.ao)} />
            <Stat label="To the lower body" value={s.dao == null ? 'no flow' : `${s.dao}%`} tone={satColor(s.dao)} />
            <Stat label="PVR / SVR (rel.)" value={`${f2(S.pvr)} / ${f2(S.svr)}`} />
            <Stat label="Lung flow (rel.)" value={f1(st.qp)} />
          </div>
        </div>
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        <Verdict tone={st.tone} title={st.title}>{st.note}</Verdict>
        <div className="rounded-xl bg-muted/60 p-3 text-sm" aria-live="polite">
          <div className="font-semibold">What changed at this step</div>
          {changes.length ? <ul className="mt-1 list-disc pl-5">{changes.map((c) => <li key={c}>{c}</li>)}</ul> : <p className="mt-1 text-muted-foreground">{stage === 0 ? 'Start here: three open shunts, the placenta as the gas exchanger.' : 'No shunt changed state; flows shift with resistance.'}</p>}
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 2. cchd-screen */

const CCHD_PRESETS = [
  { l: 'Pass', v: [98, 97, 98, 97] as const },
  { l: 'Gap 4%: repeat', v: [97, 93, 97, 96] as const },
  { l: 'Repeat fails', v: [95, 91, 96, 91] as const },
  { l: 'Below 90%', v: [92, 86, 97, 96] as const },
];
function CchdScreen() {
  const [h1, setH1] = useState(97), [ft1, setF1] = useState(93), [h2, setH2] = useState(97), [ft2, setF2] = useState(96);
  const r1 = P.cchdScreen(h1, ft1, 1);
  const r2 = r1.verdict === 'repeat' ? P.cchdScreen(h2, ft2, 2) : null;
  const final = r2 ?? r1;
  const tone: Tone = final.verdict === 'pass' ? 'ok' : final.verdict === 'fail' ? 'stop' : 'warn';
  const active = (k: string) => (k === 'start') || (k === 'fail90' && r1.verdict === 'fail') || (k === 'pass1' && r1.verdict === 'pass') || (k === 'repeat' && r1.verdict === 'repeat') || (k === 'pass2' && r2?.verdict === 'pass') || (k === 'fail2' && r2?.verdict === 'fail');
  const node = (k: string, x: number, y: number, w: number, text: string[], hue: number) => (
    <g key={k}>
      <rect x={x} y={y} width={w} height={12 + text.length * 11} rx={6} fill={active(k) ? `hsl(${hue} 70% 50% / .25)` : 'transparent'} stroke={active(k) ? `hsl(${hue} 70% 45%)` : 'currentColor'} strokeOpacity={active(k) ? 1 : 0.3} strokeWidth={active(k) ? 2 : 1} />
      {text.map((t, i) => <text key={t} x={x + w / 2} y={y + 15 + i * 11} textAnchor="middle" fontSize={9.5} fill="currentColor">{t}</text>)}
    </g>
  );
  return (
    <Frame id="cchd-screen" title="CCHD pulse oximetry screen (2020 algorithm)" sub="Right hand (pre-ductal) and one foot (post-ductal) at 24 h of age or later. One repeat only." src={['pd-martin2020', 'pd-cdc-cchd']}>
      <Chips label="Presets" items={CCHD_PRESETS.map((p) => ({ v: p.l, l: p.l }))} onPick={(l) => { const p = CCHD_PRESETS.find((x) => x.l === l); if (!p) return; setH1(p.v[0]); setF1(p.v[1]); setH2(p.v[2]); setF2(p.v[3]); }} />
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <div className="rounded-xl border p-3">
            <div className="mb-2 text-sm font-semibold">First screen</div>
            <Slider label="Right hand SpO2" value={h1} min={70} max={100} unit="%" onChange={setH1} />
            <Slider label="Foot SpO2" value={ft1} min={70} max={100} unit="%" onChange={setF1} />
            <div className="mt-1 text-xs text-muted-foreground">Difference {Math.abs(h1 - ft1)}%</div>
          </div>
          <div className={cn('rounded-xl border p-3 transition', !r2 && 'opacity-50')}>
            <div className="mb-2 text-sm font-semibold">Repeat 1 hour later {r2 ? '' : '(not needed)'}</div>
            <Slider label="Right hand SpO2 (repeat)" value={h2} min={70} max={100} unit="%" onChange={setH2} />
            <Slider label="Foot SpO2 (repeat)" value={ft2} min={70} max={100} unit="%" onChange={setF2} />
            <div className="mt-1 text-xs text-muted-foreground">Difference {Math.abs(h2 - ft2)}%</div>
          </div>
        </div>
        <div className="min-w-0">
          <svg viewBox="0 0 300 228" className="h-auto w-full" role="img" aria-label="CCHD screening flowchart with the active path highlighted">
            <g stroke="currentColor" strokeOpacity={0.35} fill="none">
              <path d="M120 27 L69 48" /><path d="M180 27 L231 48" /><path d="M150 27 L150 112" /><path d="M120 146 L69 180" /><path d="M180 146 L231 180" />
            </g>
            {node('start', 75, 4, 150, ['Screen at ≥ 24 h: right hand + foot'], 210)}
            {node('fail90', 4, 48, 130, ['Any reading < 90%', '→ FAIL'], 0)}
            {node('pass1', 166, 48, 130, ['Both ≥ 95% and', 'difference ≤ 3% → PASS'], 140)}
            {node('repeat', 60, 112, 180, ['Otherwise (90-94% or gap > 3%)', '→ repeat once in 1 hour'], 40)}
            {node('fail2', 4, 180, 130, ['Repeat: < 95% or', 'gap > 3% → FAIL'], 0)}
            {node('pass2', 166, 180, 130, ['Repeat: both ≥ 95%', 'and gap ≤ 3% → PASS'], 140)}
          </svg>
          <div className="mt-2">
            <Verdict tone={tone} title={final.verdict === 'pass' ? 'PASS' : final.verdict === 'fail' ? 'FAIL: evaluate now' : 'REPEAT in 1 hour'}>
              <div>{r1.rule}</div>
              {r2 && <div className="mt-1">Repeat: {r2.rule}</div>}
              {final.verdict === 'fail' && <div className="mt-1">Examine (femoral pulses, 4-limb BP), look for sepsis, pneumonia and PPHN, and get an echocardiogram; do not delay evaluation while waiting for it. Do not discharge until the low saturation is explained.</div>}
              {final.verdict === 'pass' && <div className="mt-1">A pass does not exclude CCHD: coarctation and other left-sided lesions are often missed. The exam still matters.</div>}
            </Verdict>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 3. shunt-calc */

const OX_PRESETS: { l: string; r: P.OxRun }[] = [
  { l: 'Normal', r: { svc: 70, ivc: 76, ra: 72, rv: 72, pa: 72, pv: 98, lv: 97, ao: 97 } },
  { l: 'ASD', r: { svc: 68, ivc: 76, ra: 82, rv: 83, pa: 83, pv: 98, lv: 97, ao: 97 } },
  { l: 'VSD', r: { svc: 70, ivc: 74, ra: 71, rv: 80, pa: 81, pv: 98, lv: 97, ao: 97 } },
  { l: 'PDA', r: { svc: 69, ivc: 75, ra: 70, rv: 71, pa: 80, pv: 98, lv: 97, ao: 97 } },
  { l: 'Eisenmenger VSD', r: { svc: 65, ivc: 70, ra: 66, rv: 68, pa: 68, pv: 97, lv: 90, ao: 86 } },
];
const OX_LABEL: Record<keyof P.OxRun, string> = { svc: 'SVC', ivc: 'IVC', ra: 'Right atrium', rv: 'Right ventricle', pa: 'Pulmonary artery', pv: 'Pulmonary vein', lv: 'Left ventricle', ao: 'Aorta' };
function ShuntCalc() {
  const [r, setR] = useState<P.OxRun>(OX_PRESETS[1].r);
  const set = (k: keyof P.OxRun) => (v: number) => setR((o) => ({ ...o, [k]: v }));
  const mv = P.flamm(r.svc, r.ivc);
  const q = P.qpqs(r.ao, mv, r.pv, r.pa);
  const steps = P.stepUps(r);
  const invalid = q >= 99;
  const dir = invalid ? 'Not computable: pulmonary arterial saturation is at or above pulmonary venous' : q > 1.05 ? 'Net left-to-right shunt' : q < 0.95 ? 'Net right-to-left shunt' : 'Balanced: no net shunt';
  const tone: Tone = invalid ? 'warn' : q >= 1.5 ? 'stop' : q > 1.05 ? 'warn' : q < 0.95 ? 'stop' : 'ok';
  const hl = new Set(steps.map((s) => s.to));
  const pos: Record<string, [number, number]> = { SVC: [70, 30], IVC: [70, 210], RA: [70, 120], RV: [125, 175], PA: [150, 40], PV: [262, 70], LV: [215, 175], Ao: [205, 30] };
  const vals: Record<string, number> = { SVC: r.svc, IVC: r.ivc, RA: r.ra, RV: r.rv, PA: r.pa, PV: r.pv, LV: r.lv, Ao: r.ao };
  return (
    <Frame id="shunt-calc" title="Oximetry run: Qp:Qs and step-up" sub="Enter catheter saturations. Mixed venous by Flamm, Qp:Qs by the oximetric Fick ratio, step-ups by Antman mean-value criteria." src={['pd-stark2013', 'pd-bhende2023', 'pd-flamm1969']}>
      <Chips label="Presets" items={OX_PRESETS.map((p) => ({ v: p.l, l: p.l }))} onPick={(l) => { const p = OX_PRESETS.find((x) => x.l === l); if (p) setR(p.r); }} />
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          {(Object.keys(OX_LABEL) as (keyof P.OxRun)[]).map((k) => (
            <Slider key={k} label={OX_LABEL[k]} value={r[k]} min={30} max={100} unit="%" onChange={set(k)} />
          ))}
        </div>
        <div className="min-w-0">
          <svg viewBox="0 0 300 240" className="h-auto w-full" role="img" aria-label="Heart diagram with the saturation at each sampling site">
            <path d="M70 50 L70 100 M70 190 L70 140 M88 132 L110 160 M135 155 L148 60 M255 90 L240 118 M222 157 L208 50" stroke="currentColor" strokeOpacity={0.25} strokeWidth={6} fill="none" strokeLinecap="round" />
            <rect x={190} y={112} width={76} height={34} rx={8} fill={satColor(r.pv, 0.2)} stroke={satColor(r.pv)} />
            <text x={228} y={133} textAnchor="middle" fontSize={10} fill="currentColor">LA</text>
            {Object.entries(pos).map(([k, [x, y]]) => (
              <g key={k}>
                <circle cx={x} cy={y} r={20} fill={satColor(vals[k], 0.25)} stroke={hl.has(k) ? 'hsl(38 92% 50%)' : satColor(vals[k])} strokeWidth={hl.has(k) ? 4 : 2} />
                <text x={x} y={y - 3} textAnchor="middle" fontSize={9} fontWeight={600} fill="currentColor">{k}</text>
                <text x={x} y={y + 9} textAnchor="middle" fontSize={10} fill="currentColor">{vals[k]}%</text>
              </g>
            ))}
            <text x={8} y={236} fontSize={9} fill="currentColor" className="text-muted-foreground">Mixed venous (Flamm) = (3 × {r.svc} + {r.ivc}) / 4 = {f1(mv)}%</text>
          </svg>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <Stat label="Mixed venous" value={`${f1(mv)}%`} />
            <Stat label="Qp:Qs" value={invalid ? '–' : f2(q)} />
            <Stat label="Step-ups" value={steps.length} />
          </div>
          <div className="mt-2">
            <Verdict tone={tone} title={dir}>
              {!invalid && <div>Qp:Qs = (Ao {r.ao} − MV {f1(mv)}) / (PV {r.pv} − PA {r.pa}) = {f1(r.ao - mv)} / {f1(r.pv - r.pa)} = {f2(q)}.</div>}
              {steps.length ? steps.map((s) => <div key={s.level} className="mt-1">Step-up at {s.level} level: {s.from} → {s.to} rises {f1(s.delta)}% (threshold ≥ {s.threshold}%). Suggests {s.lesion}.</div>) : <div className="mt-1">No significant step-up: no left-to-right shunt localized.</div>}
              {r.ao < 93 && r.pv >= 95 && <div className="mt-1">Systemic desaturation (aorta {r.ao}%) with a normal pulmonary venous saturation means right-to-left shunting; with a Qp:Qs below 1 think Eisenmenger physiology, where defect closure is harmful.</div>}
            </Verdict>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 4. cyanotic-sort */

function CyanoticSort() {
  return (
    <Sorter id="cyanotic-sort" title="Sort the lesion: what keeps this baby alive?" sub="Ductal-dependent pulmonary flow, ductal-dependent systemic flow, a mixing lesion, or an acyanotic left-to-right shunt." src={['pd-merck-hlhs', 'pd-merck-tga', 'pd-merck-tof', 'pd-cdc-cchd', 'pd-ford2022']}
      buckets={[
        { id: 'pulm', label: 'Duct feeds the lungs', hue: 210, hint: 'Cyanosis as the duct closes' },
        { id: 'sys', label: 'Duct feeds the body', hue: 0, hint: 'Shock as the duct closes' },
        { id: 'mix', label: 'Mixing lesion', hue: 280, hint: 'Blood must mix' },
        { id: 'lr', label: 'Left-to-right shunt', hue: 140, hint: 'Acyanotic; failure as PVR falls' },
      ]}
      items={[
        { text: 'Pulmonary atresia with intact septum: cyanosis on day 1-2, decreased pulmonary markings', bucket: 'pulm', why: 'No antegrade pulmonary flow: the lungs are fed only by the ductus, so PGE1 is life-saving.' },
        { text: 'Hypoplastic left heart: gray and pulseless at 36 h, cardiomegaly with pulmonary edema', bucket: 'sys', why: 'The right ventricle supplies the body through the ductus; closure causes shock.' },
        { text: 'd-TGA: severe cyanosis within hours, "egg on a string" with a narrow mediastinum', bucket: 'mix', why: 'Parallel circuits: survival needs mixing at the atrial septum and ductus (PGE1, septostomy).' },
        { text: 'Tetralogy of Fallot with severe RVOT obstruction: "boot-shaped" heart, oligemic lungs', bucket: 'pulm', why: 'Severe outflow obstruction makes pulmonary flow depend on the ductus; milder forms are not ductal dependent.' },
        { text: 'Critical coarctation: weak femoral pulses, arm-leg BP gradient on day 3', bucket: 'sys', why: 'The duct feeds the descending aorta beyond the narrowing.' },
        { text: 'Supracardiac TAPVR: "snowman" silhouette', bucket: 'mix', why: 'All pulmonary veins drain to the right side; blood must cross the atrial septum to reach the left heart. Obstructed TAPVR is a surgical emergency that PGE1 does not fix.' },
        { text: 'Tricuspid atresia with a small VSD: decreased pulmonary flow', bucket: 'pulm', why: 'With a small VSD little blood reaches the pulmonary artery except through the duct.' },
        { text: 'Interrupted aortic arch type B in a baby with 22q11.2 deletion', bucket: 'sys', why: 'The lower body depends on the ductus.' },
        { text: 'Large VSD: holosystolic murmur and failure to thrive at 6 weeks', bucket: 'lr', why: 'The left-to-right shunt grows as PVR falls; not cyanotic, not ductal dependent.' },
        { text: 'Truncus arteriosus: one great artery over a VSD, increased pulmonary flow', bucket: 'mix', why: 'Systemic and pulmonary venous blood mix in the common trunk.' },
        { text: 'Severe Ebstein anomaly: massive "box-shaped" heart, cyanosis', bucket: 'pulm', why: 'The displaced, regurgitant tricuspid valve and high neonatal PVR leave little forward pulmonary flow; the duct supports the lungs until PVR falls.' },
        { text: 'Secundum ASD: fixed split S2 and a soft pulmonary flow murmur at age 4', bucket: 'lr', why: 'Atrial left-to-right shunt, usually found in childhood.' },
        { text: 'Critical aortic stenosis: poor pulses and shock in the first days', bucket: 'sys', why: 'The left ventricle cannot supply the body; ductal flow sustains it.' },
      ]} />
  );
}

/* ═══════════════════════════ 5. tet-spell */

type TetStep = { id: string; label: string; dose: (w: number) => string; dRvot: number; dSvr: number; good: boolean; why: string };
const TET_STEPS: TetStep[] = [
  { id: 'calm', label: 'Calm, knee-chest position', dose: () => 'Knees to chest on a parent\'s shoulder', dRvot: -0.5, dSvr: 1.5, good: true, why: 'Kinks the femoral arteries (raises SVR), increases venous return and calms the infant, reducing catecholamine drive on the infundibulum.' },
  { id: 'o2', label: 'Oxygen', dose: () => 'By face mask or blow-by if tolerated', dRvot: 0, dSvr: 0.3, good: true, why: 'A pulmonary vasodilator and mild systemic vasoconstrictor; helps a little, but a struggle with the mask can worsen the spell.' },
  { id: 'morphine', label: 'Morphine', dose: (w) => `0.1 mg/kg = ${f2(0.1 * w)} mg IV/IM/SC (caution under 3 months)`, dRvot: -1.2, dSvr: 0, good: true, why: 'Reduces agitation and hyperpnea, easing infundibular spasm.' },
  { id: 'fluid', label: 'Fluid bolus', dose: (w) => `0.9% saline 5-10 mL/kg = ${f0(5 * w)}-${f0(10 * w)} mL; may repeat once`, dRvot: -0.6, dSvr: 0.3, good: true, why: 'Improves RV filling so more blood is pushed across the RVOT.' },
  { id: 'phenyl', label: 'Phenylephrine', dose: (w) => `5-20 mcg/kg IV = ${f0(5 * w)}-${f0(Math.min(500, 20 * w))} mcg (max 500 mcg), then 0.1-0.5 mcg/kg/min`, dRvot: 0, dSvr: 3, good: true, why: 'A pure alpha-agonist: raises SVR so less blood crosses the VSD right-to-left.' },
  { id: 'bb', label: 'Propranolol or esmolol', dose: (w) => `Propranolol 0.015-0.02 mg/kg = ${f2(0.015 * w)}-${f2(0.02 * w)} mg IV, titrated; or esmolol 600 mcg/kg = ${f0(600 * w)} mcg, then 300-900 mcg/kg/min`, dRvot: -2, dSvr: 0, good: true, why: 'Relaxes the hypercontractile infundibulum and slows the heart, improving filling.' },
  { id: 'bicarb', label: 'Sodium bicarbonate', dose: (w) => `1 mEq/kg = ${f1(w)} mEq IV for metabolic acidosis`, dRvot: 0, dSvr: 0.4, good: true, why: 'Acidosis lowers SVR and raises PVR; correcting it helps break the cycle.' },
  { id: 'ketamine', label: 'Ketamine', dose: (w) => `0.5-2 mg/kg IV = ${f1(0.5 * w)}-${f1(2 * w)} mg (or 2-3 mg/kg IM)`, dRvot: -0.5, dSvr: 1, good: true, why: 'Sedates and raises SVR; useful when morphine fails.' },
  { id: 'dobut', label: 'Dobutamine (wrong)', dose: () => 'Not indicated', dRvot: 2, dSvr: -0.5, good: false, why: 'An inotrope makes the infundibulum contract harder: more obstruction, more right-to-left shunting.' },
  { id: 'ntg', label: 'Vasodilator (wrong)', dose: () => 'Not indicated', dRvot: 0, dSvr: -2, good: false, why: 'Lowering SVR invites more desaturated blood into the aorta.' },
];
function TetSpell() {
  const [w, setW] = useState(6);
  const [done, setDone] = useState<string[]>([]);
  const st = done.reduce((a, id) => { const s = TET_STEPS.find((x) => x.id === id); return s ? { rvot: P.clampN(a.rvot + s.dRvot, 0.3, 10), svr: P.clampN(a.svr + s.dSvr, 0.5, 10) } : a; }, { rvot: 7, svr: 1.6 });
  const m = P.tetShunt(st.rvot, st.svr);
  const last = done.length ? TET_STEPS.find((x) => x.id === done[done.length - 1]) : undefined;
  const rvotW = Math.max(3, 26 - st.rvot * 2.4);
  const toVsd = 2 + 12 * m.rlFrac, toPa = 2 + 12 * m.qpRel;
  const tone: Tone = m.sat >= 80 ? 'ok' : m.sat >= 70 ? 'warn' : 'stop';
  return (
    <Frame id="tet-spell" title="Tet spell: tip the balance back" sub="RVOT obstruction and SVR decide where right-ventricular blood goes. Apply treatments and watch the shunt and saturation (teaching model)." src={['pd-nhs-tet', 'pd-merck-tof']}>
      <div className="grid gap-4 md:grid-cols-[1fr_16rem]">
        <div className="min-w-0">
          <svg viewBox="0 0 320 210" className="h-auto w-full" role="img" aria-label={`Tetralogy physiology: saturation ${m.sat}%`}>
            <rect x={40} y={110} width={100} height={70} rx={14} fill="hsl(230 60% 55% / .18)" stroke="hsl(230 60% 55%)" />
            <text x={90} y={150} textAnchor="middle" fontSize={11} fill="currentColor">RV</text>
            <rect x={180} y={110} width={100} height={70} rx={14} fill="hsl(0 70% 55% / .18)" stroke="hsl(0 70% 55%)" />
            <text x={230} y={150} textAnchor="middle" fontSize={11} fill="currentColor">LV</text>
            <rect x={140} y={128} width={40} height={20} fill="hsl(280 50% 55% / .25)" />
            <text x={160} y={162} textAnchor="middle" fontSize={9} fill="currentColor">VSD</text>
            <path d={`M${80 - rvotW / 2} 110 L${80 - rvotW / 2} 62 M${80 + rvotW / 2} 110 L${80 + rvotW / 2} 62`} stroke="currentColor" strokeWidth={2} />
            <text x={80} y={54} textAnchor="middle" fontSize={9} fill="currentColor">RVOT → lungs</text>
            <path d="M80 105 L80 66" stroke="hsl(230 60% 55%)" strokeWidth={toPa} strokeLinecap="round" />
            <path d="M205 110 L192 40" stroke={satColor(m.sat)} strokeWidth={16} strokeLinecap="round" />
            <text x={212} y={36} fontSize={10} fill="currentColor">Aorta {m.sat}%</text>
            <path d="M110 140 Q160 110 195 72" stroke="hsl(230 60% 55%)" strokeWidth={toVsd} fill="none" strokeLinecap="round" />
            <text x={110} y={98} fontSize={9} fill="currentColor">R→L across VSD</text>
            <rect x={250} y={62} width={50} height={Math.max(4, 4 + st.svr * 2)} rx={3} fill="hsl(38 92% 50% / .4)" />
            <text x={275} y={96} textAnchor="middle" fontSize={9} fill="currentColor">SVR {f1(st.svr)}</text>
            <text x={90} y={200} textAnchor="middle" fontSize={9} fill="currentColor">RVOT obstruction {f1(st.rvot)}</text>
          </svg>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="SpO2" value={`${f0(m.sat)}%`} tone={satColor(m.sat)} />
            <Stat label="R→L share" value={`${f0(m.rlFrac * 100)}%`} />
            <Stat label="To lungs" value={`${f0(m.qpRel * 100)}%`} />
          </div>
        </div>
        <div className="space-y-2">
          <Slider label="Weight" value={w} min={2} max={20} step={0.5} unit=" kg" onChange={setW} />
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Treatments">
            {TET_STEPS.map((s) => (
              <button key={s.id} type="button" onClick={() => setDone((d) => [...d, s.id].slice(-20))} className={cn('rounded-full border px-2.5 py-1 text-xs transition hover:border-primary', !s.good && 'border-rose-400/60')}>{s.label}</button>
            ))}
          </div>
          <Button variant="outline" onClick={() => setDone([])}><RotateCcw className="h-4 w-4" /> New spell</Button>
        </div>
      </div>
      <div className="mt-3 space-y-2" aria-live="polite">
        {last ? (
          <Verdict tone={last.good ? tone : 'stop'} title={`${last.label}: ${last.dose(w)}`}>{last.why}</Verdict>
        ) : (
          <Verdict tone="stop" title="Spell in progress: SpO2 about 66%">Crying or a fall in SVR has tightened the infundibulum and opened the right-to-left path. Order of care: calm and knee-chest, oxygen, morphine, fluid, then phenylephrine and a beta-blocker; bicarbonate for acidosis; ketamine, anesthesia and urgent surgery if refractory.</Verdict>
        )}
        {done.length > 0 && <div className="text-xs text-muted-foreground">Given: {done.map((id) => TET_STEPS.find((x) => x.id === id)?.label).join(' → ')}</div>}
        <p className="text-xs text-muted-foreground">Doses follow one NHS protocol and the Merck Manual; local protocols differ. Afterward: oral propranolol 0.25-1 mg/kg every 6 h until repair, and bring repair forward.</p>
      </div>
    </Frame>
  );
}
/*__KD__*/
