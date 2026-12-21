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
/* ═══════════════════════════ 6. kd-algorithm */

const KD_FEATURES = [
  { k: 'oral', l: 'Oral changes', d: 'Erythema and cracking of the lips, strawberry tongue, diffuse oropharyngeal erythema (no discrete ulcers)' },
  { k: 'eyes', l: 'Conjunctival injection', d: 'Bilateral bulbar injection without exudate, usually sparing the limbus' },
  { k: 'rash', l: 'Rash', d: 'Maculopapular, diffuse erythroderma or erythema multiforme-like; not vesicular or bullous' },
  { k: 'ext', l: 'Extremity changes', d: 'Acute: red, swollen hands and feet; subacute (week 2-3): periungual desquamation' },
  { k: 'node', l: 'Cervical lymph node', d: '1.5 cm or more in diameter, usually unilateral' },
] as const;
type FeatKey = (typeof KD_FEATURES)[number]['k'];
const SUPP: { k: keyof P.IncompleteLabs; l: string }[] = [
  { k: 'anemia', l: 'Anemia for age' },
  { k: 'plt450', l: 'Platelets ≥ 450,000/mm³ after day 7' },
  { k: 'alb3', l: 'Albumin ≤ 3.0 g/dL' },
  { k: 'altHigh', l: 'Elevated ALT' },
  { k: 'wbc15', l: 'WBC ≥ 15,000/mm³' },
  { k: 'pyuria', l: 'Urine ≥ 10 WBC/hpf' },
];
const ALT_DX = ['Exudative conjunctivitis', 'Exudative pharyngitis', 'Oral ulcers', 'Vesiculobullous or petechial rash', 'Generalized adenopathy or splenomegaly'];
type KdOut = { node: 'early' | 'complete' | 'notmet' | 'incomplete-low' | 'treat-labs' | 'treat-echo' | 'echo-neg'; tone: Tone; title: string; rule: string; next: string };

function KdAlgorithm() {
  const [days, setDays] = useState(6);
  const [infant, setInfant] = useState(false);
  const [feat, setFeat] = useState<Record<FeatKey, boolean>>({ oral: true, eyes: true, rash: false, ext: false, node: false });
  const [crp, setCrp] = useState(8);
  const [esr, setEsr] = useState(60);
  const [labs, setLabs] = useState<P.IncompleteLabs>({ anemia: true, plt450: false, alb3: true, altHigh: false, wbc15: false, pyuria: false });
  const [zMax, setZMax] = useState(1.8);
  const [aneurysm, setAneurysm] = useState(false);
  const [echoOther, setEchoOther] = useState({ lv: false, mr: false, eff: false });
  const [alt, setAlt] = useState<string[]>([]);
  const nFeat = Object.values(feat).filter(Boolean).length;
  const nLab = P.supplementalCount(labs);
  const inflamed = crp >= 3 || esr >= 40;
  const otherCount = [echoOther.lv, echoOther.mr, echoOther.eff, zMax >= 2 && zMax < 2.5].filter(Boolean).length;
  const echoPos = zMax >= 2.5 || aneurysm || otherCount >= 3;
  const echoWhy = zMax >= 2.5 ? `LAD/RCA Z ${f1(zMax)} ≥ 2.5` : aneurysm ? 'an aneurysm is seen' : otherCount >= 3 ? `${otherCount} of the other echo features` : '';
  const treat = 'IVIG 2 g/kg over 10-12 h plus aspirin, ideally within 10 days of fever onset (see kd-treatment).';
  const out: KdOut = (() => {
    if (nFeat >= 4 && days >= 5) return { node: 'complete', tone: 'stop', title: 'Complete (classic) Kawasaki disease', rule: `Fever ${days} days (≥ 5) and ${nFeat} of 5 principal features (≥ 4).`, next: treat };
    if (nFeat >= 4 && days === 4) return { node: 'complete', tone: 'stop', title: 'Kawasaki disease on day 4', rule: `${nFeat} principal features (≥ 4): KD can be diagnosed on day 4 of fever, especially with red, swollen hands and feet.`, next: treat };
    const enters = (days >= 5 && nFeat >= 2) || (infant && days >= 7);
    if (!enters) {
      if (days < 4) return { node: 'early', tone: 'info', title: 'Too early to apply the criteria', rule: `Fever ${days} day${days === 1 ? '' : 's'}: the criteria need 5 days (4 with ≥ 4 features). Day 1 is the first calendar day of fever.`, next: 'Reassess daily while fever persists; features may appear sequentially and fade.' };
      return { node: 'notmet', tone: 'info', title: 'Criteria for KD or incomplete-KD evaluation not met', rule: `Fever ${days} days with ${nFeat} principal feature${nFeat === 1 ? '' : 's'}: incomplete KD is evaluated with fever ≥ 5 days and 2-3 features, or in an infant with fever ≥ 7 days and no other explanation.`, next: 'Reassess daily; count features seen at any time during the illness, including ones that have resolved.' };
    }
    const entry = infant && days >= 7 && nFeat < 2 ? `Infant with ${days} days of unexplained fever` : `Fever ${days} days with ${nFeat} principal features`;
    if (!inflamed) return { node: 'incomplete-low', tone: 'warn', title: 'Incomplete KD not supported yet', rule: `${entry}, but CRP ${f1(crp)} mg/dL (< 3.0) and ESR ${esr} mm/h (< 40).`, next: 'Serial clinical and laboratory reevaluation while fever persists; echocardiogram if typical peeling (under the nail beds) develops. KD is unlikely if ESR, CRP and platelets are normal after day 7.' };
    if (nLab >= 3) return { node: 'treat-labs', tone: 'stop', title: 'Treat as incomplete KD', rule: `${entry}; CRP ${f1(crp)} mg/dL or ESR ${esr} mm/h is raised, and ${nLab} of 6 supplemental labs are met (≥ 3).`, next: `${treat} Get an echocardiogram, but do not wait for it.` };
    if (echoPos) return { node: 'treat-echo', tone: 'stop', title: 'Treat as incomplete KD', rule: `${entry}; inflammation raised; only ${nLab} supplemental labs, but the echo is positive (${echoWhy}).`, next: treat };
    return { node: 'echo-neg', tone: 'warn', title: 'Not enough yet: echo negative, fewer than 3 labs', rule: `${entry}; inflammation raised; ${nLab} supplemental lab${nLab === 1 ? '' : 's'} (< 3) and a negative echo.`, next: 'If fever persists, repeat the echocardiogram and consult a KD expert. A normal echo in the first week does not exclude KD.' };
  })();
  const on = (n: KdOut['node'][]) => n.includes(out.node);
  const box = (x: number, y: number, w: number, lines: string[], act: boolean, hue: number, key: string) => (
    <g key={key}>
      <rect x={x} y={y} width={w} height={10 + lines.length * 11} rx={6} fill={act ? `hsl(${hue} 70% 50% / .22)` : 'transparent'} stroke={act ? `hsl(${hue} 70% 45%)` : 'currentColor'} strokeOpacity={act ? 1 : 0.3} strokeWidth={act ? 2 : 1} />
      {lines.map((t, i) => <text key={t} x={x + w / 2} y={y + 14 + i * 11} textAnchor="middle" fontSize={9} fill="currentColor">{t}</text>)}
    </g>
  );
  const incompletePath = on(['incomplete-low', 'treat-labs', 'treat-echo', 'echo-neg']);
  const presets = [
    { v: 'classic', l: 'Classic, day 6' }, { v: 'infant', l: 'Infant, 8 days' }, { v: 'echo', l: 'Labs 2, echo +' }, { v: 'low', l: 'Low CRP/ESR' },
  ] as const;
  const pick = (v: (typeof presets)[number]['v']) => {
    if (v === 'classic') { setDays(6); setInfant(false); setFeat({ oral: true, eyes: true, rash: true, ext: true, node: false }); setCrp(9); setEsr(70); }
    if (v === 'infant') { setDays(8); setInfant(true); setFeat({ oral: false, eyes: false, rash: true, ext: false, node: false }); setCrp(11); setEsr(65); setLabs({ anemia: true, plt450: true, alb3: true, altHigh: false, wbc15: true, pyuria: false }); setZMax(2.1); setAneurysm(false); }
    if (v === 'echo') { setDays(6); setInfant(false); setFeat({ oral: true, eyes: true, rash: true, ext: false, node: false }); setCrp(6); setEsr(55); setLabs({ anemia: false, plt450: false, alb3: true, altHigh: true, wbc15: false, pyuria: false }); setZMax(2.8); }
    if (v === 'low') { setDays(5); setInfant(false); setFeat({ oral: false, eyes: true, rash: true, ext: false, node: false }); setCrp(1.2); setEsr(22); }
  };
  return (
    <Frame id="kd-algorithm" title="Kawasaki disease: classic criteria and the incomplete-KD algorithm" sub="Count fever days and principal features; if incomplete, add CRP/ESR, supplemental labs and the echo. The path that fires lights up." src={['pd-aha2017kd', 'pd-aha2024kd', 'pd-cps2026kd']}>
      <Chips label="Presets" items={presets.map((p) => ({ v: p.v, l: p.l }))} onPick={pick} />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <Slider label="Days of fever" value={days} min={1} max={14} onChange={(v) => setDays(Math.round(P.clampN(v, 1, 14)))} hint="Day 1 = first calendar day of fever" />
          <Toggle label="Infant (under 12 months)" on={infant} onChange={setInfant} hint="Infants with ≥ 7 days of unexplained fever enter the incomplete algorithm even with 0-1 features" />
          <div>
            <div className="mb-1 text-sm font-semibold">Principal features ({nFeat} of 5)</div>
            <div className="grid gap-1.5">
              {KD_FEATURES.map((f) => <Toggle key={f.k} label={f.l} hint={f.d} on={feat[f.k]} onChange={(v) => setFeat((s) => ({ ...s, [f.k]: v }))} />)}
            </div>
          </div>
          <div className={cn('space-y-2 rounded-xl border p-3 transition', !incompletePath && 'opacity-60')}>
            <div className="text-sm font-semibold">Incomplete-KD work-up</div>
            <Slider label="CRP" value={crp} min={0} max={30} step={0.1} unit=" mg/dL" onChange={setCrp} hint="Gate: ≥ 3.0 mg/dL (30 mg/L)" />
            <Slider label="ESR" value={esr} min={0} max={140} unit=" mm/h" onChange={setEsr} hint="Gate: ≥ 40 mm/h" />
            <div className="text-xs font-semibold text-muted-foreground">Supplemental labs ({nLab} of 6; need 3)</div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {SUPP.map((s) => <Toggle key={s.k} label={s.l} on={labs[s.k]} onChange={(v) => setLabs((l) => ({ ...l, [s.k]: v }))} />)}
            </div>
            <div className="text-xs font-semibold text-muted-foreground">Echocardiogram {echoPos ? '(positive)' : '(negative)'}</div>
            <Slider label="Highest LAD or RCA Z score" value={zMax} min={0} max={12} step={0.1} onChange={setZMax} />
            <div className="grid gap-1.5 sm:grid-cols-2">
              <Toggle label="Aneurysm seen" on={aneurysm} onChange={setAneurysm} />
              <Toggle label="Decreased LV function" on={echoOther.lv} onChange={(v) => setEchoOther((e) => ({ ...e, lv: v }))} />
              <Toggle label="Mitral regurgitation" on={echoOther.mr} onChange={(v) => setEchoOther((e) => ({ ...e, mr: v }))} />
              <Toggle label="Pericardial effusion" on={echoOther.eff} onChange={(v) => setEchoOther((e) => ({ ...e, eff: v }))} />
            </div>
          </div>
        </div>
        <div className="min-w-0 space-y-3">
          <svg viewBox="0 0 320 300" className="h-auto w-full" role="img" aria-label={`Kawasaki algorithm, result: ${out.title}`}>
            <g stroke="currentColor" strokeOpacity={0.35} fill="none">
              <path d="M160 31 L70 52" /><path d="M160 31 L250 52" /><path d="M250 85 L250 104" /><path d="M250 126 L200 146" /><path d="M250 126 L290 146" />
              <path d="M200 179 L120 204" /><path d="M200 179 L230 204" /><path d="M230 237 L190 254" /><path d="M230 237 L280 254" />
            </g>
            {box(60, 4, 200, ['Fever + principal features'], true, 210, 'a')}
            {box(4, 52, 130, ['≥ 4 features, fever ≥ 5 d', '(day 4 possible) → KD'], on(['complete']), 0, 'b')}
            {box(150, 52, 166, ['Fever ≥ 5 d + 2-3 features, or', 'infant with fever ≥ 7 d'], incompletePath, 40, 'c')}
            {box(190, 104, 120, ['CRP ≥ 3 or ESR ≥ 40?'], incompletePath, 40, 'd')}
            {box(130, 146, 130, ['Yes: ≥ 3 supplemental', 'labs?'], on(['treat-labs', 'treat-echo', 'echo-neg']), 40, 'e')}
            {box(266, 146, 52, ['No:', 'serial', 'review'], on(['incomplete-low']), 210, 'f')}
            {box(60, 204, 120, ['Yes → treat', '(echo too)'], on(['treat-labs']), 0, 'g')}
            {box(190, 204, 110, ['No → echo'], on(['treat-echo', 'echo-neg']), 40, 'h')}
            {box(130, 254, 110, ['Echo + → treat'], on(['treat-echo']), 0, 'i')}
            {box(246, 254, 72, ['Echo − →', 'repeat'], on(['echo-neg']), 40, 'j')}
            {(out.node === 'early' || out.node === 'notmet') && <text x={160} y={296} textAnchor="middle" fontSize={9} fill="currentColor" className="text-muted-foreground">No branch fires yet: reassess daily</text>}
          </svg>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Fever days" value={days} />
            <Stat label="Features" value={`${nFeat}/5`} />
            <Stat label="Supp. labs" value={`${nLab}/6`} />
          </div>
          <Verdict tone={out.tone} title={out.title}>
            <div><span className="font-semibold">Rule: </span>{out.rule}</div>
            <div className="mt-1"><span className="font-semibold">Next: </span>{out.next}</div>
          </Verdict>
          <div className="rounded-xl border p-3 text-sm">
            <div className="font-semibold">Features that point away from KD</div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {ALT_DX.map((a) => (
                <button key={a} type="button" aria-pressed={alt.includes(a)} onClick={() => setAlt((s) => (s.includes(a) ? s.filter((x) => x !== a) : [...s, a]))} className={cn('rounded-full border px-2.5 py-1 text-xs', alt.includes(a) && 'border-amber-500 bg-amber-500/15')}>{a}</button>
              ))}
            </div>
            {alt.length > 0 && <p className="mt-2 text-amber-700 dark:text-amber-300" aria-live="polite">{alt.join(', ')}: consider another diagnosis (adenovirus, measles, streptococcal or staphylococcal toxin disease, Stevens-Johnson syndrome, systemic JIA) before labelling this KD.</p>}
          </div>
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 7. coronary-z */

const ARTERIES: P.Artery[] = ['LMCA', 'LAD', 'RCA'];
const KD_HUE: Record<P.KdClass, number> = { none: 140, dilation: 90, small: 45, medium: 20, large: 0 };
const CZ_PRESETS = [
  { v: 'normal', l: 'Normal 4-year-old', h: 102, w: 16, d: { LMCA: 2.6, LAD: 2.0, RCA: 2.2 } },
  { v: 'small', l: 'Small LAD aneurysm', h: 90, w: 13, d: { LMCA: 2.7, LAD: 2.5, RCA: 2.1 } },
  { v: 'medium', l: 'Medium RCA', h: 110, w: 19, d: { LMCA: 3.0, LAD: 2.4, RCA: 5.4 } },
  { v: 'giant', l: 'Giant LAD (infant)', h: 66, w: 7, d: { LMCA: 2.8, LAD: 8.5, RCA: 3.2 } },
] as const;
function CoronaryZ() {
  const [h, setH] = useState(90);
  const [w, setW] = useState(13);
  const [d, setD] = useState<Record<P.Artery, number>>({ LMCA: 2.7, LAD: 2.5, RCA: 2.1 });
  const [show, setShow] = useState<P.Artery>('LAD');
  const bsa = P.bsaHaycock(h, w);
  const bsaM = P.bsaMosteller(h, w);
  const rows = ARTERIES.map((a) => { const z = P.coronaryZ(d[a], bsa, a); return { a, z, cls: P.kdClass(z, d[a]) }; });
  const worst = rows.reduce((m, r) => (P.KD_CLASS_INFO[r.cls].level > P.KD_CLASS_INFO[m.cls].level ? r : m), rows[0]);
  const info = P.KD_CLASS_INFO[worst.cls];
  const tone: Tone = info.level <= 1 ? 'ok' : info.level === 2 ? 'info' : info.level === 3 ? 'warn' : 'stop';
  const bsas = Array.from({ length: 40 }, (_, i) => 0.15 + (i * 1.85) / 39);
  const line = (z: number) => bsas.map((b) => [b, Math.min(12, P.coronaryDiamForZ(z, b, show))] as [number, number]);
  const cur = rows.find((r) => r.a === show)!;
  const BANDS: { z0: number; z1: number; cls: P.KdClass }[] = [
    { z0: -3, z1: 2, cls: 'none' }, { z0: 2, z1: 2.5, cls: 'dilation' }, { z0: 2.5, z1: 5, cls: 'small' }, { z0: 5, z1: 10, cls: 'medium' }, { z0: 10, z1: 30, cls: 'large' },
  ];
  return (
    <Frame id="coronary-z" title="Coronary Z scores and the AHA aneurysm classes" sub="BSA by Haycock (the formula the PHN equation was built on); Z = (diameter / BSA^0.45 − mean) / SD (Lopez 2017). The worst artery sets the risk level." src={['pd-lopez2017', 'pd-haycock1978', 'pd-mosteller1987', 'pd-aha2017kd', 'pd-aha2024kd', 'pd-kim2022z', 'pd-dallaire2011']}>
      <Chips label="Presets" items={CZ_PRESETS.map((p) => ({ v: p.v, l: p.l }))} onPick={(v) => { const p = CZ_PRESETS.find((x) => x.v === v); if (p) { setH(p.h); setW(p.w); setD({ ...p.d }); } }} />
      <div className="mt-3 grid gap-4 lg:grid-cols-[16rem_1fr]">
        <div className="space-y-2">
          <Slider label="Height" value={h} min={45} max={190} unit=" cm" onChange={setH} />
          <Slider label="Weight" value={w} min={2} max={100} step={0.5} unit=" kg" onChange={setW} />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="BSA Haycock" value={`${f2(bsa)} m²`} />
            <Stat label="BSA Mosteller" value={`${f2(bsaM)} m²`} />
          </div>
          {ARTERIES.map((a) => <Slider key={a} label={`${P.PHN_CORONARY[a].name} diameter`} value={d[a]} min={0.5} max={12} step={0.1} unit=" mm" onChange={(v) => setD((s) => ({ ...s, [a]: v }))} />)}
        </div>
        <div className="min-w-0 space-y-2">
          <Segmented label="Chart artery" value={show} onChange={setShow} options={ARTERIES.map((a) => ({ v: a, l: a }))} />
          <Plot w={380} h={250} x={[0.15, 2]} y={[0, 12]} xTicks={[0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]} yTicks={[0, 2, 4, 6, 8, 10, 12]} xLabel="BSA (m², Haycock)" yLabel={`${show} diameter (mm)`} title={`${show} Z-score bands by body surface area`}>
            {(sx, sy) => (
              <g>
                {BANDS.map((b) => {
                  const lo = bsas.map((x) => [x, P.clampN(P.coronaryDiamForZ(b.z0, x, show), 0, 12)] as [number, number]);
                  const hi = bsas.map((x) => [x, P.clampN(P.coronaryDiamForZ(b.z1, x, show), 0, 12)] as [number, number]).reverse();
                  return <path key={b.cls} d={`${pathOf(lo, sx, sy)} L${pathOf(hi, sx, sy).slice(1)} Z`} fill={`hsl(${KD_HUE[b.cls]} 70% 50% / .16)`} stroke="none" />;
                })}
                {[2, 2.5, 5, 10].map((z) => <path key={z} d={pathOf(line(z), sx, sy)} fill="none" stroke={`hsl(${KD_HUE[P.kdClass(z, 0)]} 70% 45%)`} strokeWidth={1.2} />)}
                {[2, 2.5, 5, 10].map((z) => { const pt = line(z)[34]; return <text key={`t${z}`} x={sx(pt[0]) + 2} y={sy(pt[1]) - 2} fontSize={8} fill="currentColor">Z {z}</text>; })}
                <line x1={sx(0.15)} x2={sx(2)} y1={sy(8)} y2={sy(8)} stroke="hsl(0 70% 50%)" strokeDasharray="4 3" />
                <text x={sx(0.2)} y={sy(8) - 3} fontSize={8} fill="hsl(0 70% 50%)">8 mm: giant at any Z</text>
                <circle cx={sx(P.clampN(bsa, 0.15, 2))} cy={sy(P.clampN(d[show], 0, 12))} r={5} fill={`hsl(${KD_HUE[cur.cls]} 70% 45%)`} stroke="white" strokeWidth={1.5} />
              </g>
            )}
          </Plot>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Artery</th><th>mm</th><th>Z (PHN)</th><th>Class</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.a} className={cn('border-t', r.a === worst.a && info.level > 1 && 'font-semibold')}>
                    <td className="py-1">{P.PHN_CORONARY[r.a].name}</td><td>{f1(d[r.a])}</td><td>{f2(r.z)}</td>
                    <td><span className="rounded px-1.5 py-0.5 text-xs" style={{ background: `hsl(${KD_HUE[r.cls]} 70% 50% / .2)` }}>{P.KD_CLASS_INFO[r.cls].label}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Verdict tone={tone} title={`AHA risk level ${info.level}: ${info.label}`}>
            <div><span className="font-semibold">Why: </span>{worst.a} Z {f2(worst.z)}, {f1(d[worst.a])} mm → {info.rule}.</div>
            <div className="mt-1"><span className="font-semibold">Plan: </span>{info.plan}</div>
            <div className="mt-1 text-xs opacity-80">No standard Z system exists: for a 2.5 mm LAD at 13 kg and 90 cm, PHN gives 3.85, Dallaire 2.71, McCrindle 2.57 and Kobayashi 2.22. Use one equation, with its own BSA formula, at every visit.</div>
          </Verdict>
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 8. kd-treatment */

function KdTreatment() {
  const [w, setW] = useState(15);
  const [asaHigh, setAsaHigh] = useState(false);
  const [date, setDate] = useState('2026-12-21');
  const [son, setSon] = useState({ under6mo: false, asian: false, zOver2: false, crpOver13: false });
  const wt = P.clampN(w, 2, 80);
  const iv = P.ivigDose(wt);
  const asa = P.aspirinDose(wt, asaHigh ? 80 : 30, asaHigh ? 100 : 50);
  const low = P.aspirinDose(wt, 3, 5);
  const live = P.addMonths(date, 11);
  const sScore = P.sonScore(son);
  const pred = Math.min(60, 2 * wt);
  const phases = [
    { s: 0, e: 10, l: 'IVIG window: days 1-10', hue: 210, row: 0 },
    { s: 3, e: 12, l: `Aspirin ${asaHigh ? '80-100' : '30-50'} mg/kg/day until afebrile 48-72 h`, hue: 0, row: 1 },
    { s: 12, e: 56, l: 'Low-dose aspirin 3-5 mg/kg/day to 6-8 weeks (longer with aneurysms)', hue: 30, row: 2 },
    { s: 8.5, e: 10, l: 'Fever ≥ 36 h after IVIG = resistance', hue: 280, row: 3 },
  ];
  return (
    <Frame id="kd-treatment" title="Kawasaki treatment by weight" sub="IVIG and aspirin doses, rescue for IVIG resistance, the Son score for primary adjunctive therapy, and the live-vaccine date." src={['pd-aha2017kd', 'pd-aha2024kd', 'pd-cps2026kd']}>
      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <div className="space-y-2">
          <Slider label="Weight" value={w} min={2} max={80} step={0.5} unit=" kg" onChange={setW} />
          <Segmented label="Acute aspirin" value={asaHigh ? 'high' : 'mod'} onChange={(v) => setAsaHigh(v === 'high')} options={[{ v: 'mod', l: 'Moderate 30-50' }, { v: 'high', l: 'High 80-100' }]} />
          <label className="block text-sm">
            <span className="font-medium">IVIG given on</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 w-full rounded-lg border bg-background px-2 py-1.5" aria-label="Date IVIG was given" />
          </label>
          <div className="rounded-xl border p-2 text-sm">
            <div className="mb-1 font-semibold">Son score (North America)</div>
            <div className="grid gap-1.5">
              <Toggle label="Age under 6 months (1)" on={son.under6mo} onChange={(v) => setSon((s) => ({ ...s, under6mo: v }))} />
              <Toggle label="Asian race (1)" on={son.asian} onChange={(v) => setSon((s) => ({ ...s, asian: v }))} />
              <Toggle label="Z > 2 on first echo (2)" on={son.zOver2} onChange={(v) => setSon((s) => ({ ...s, zOver2: v }))} />
              <Toggle label="CRP > 13 mg/dL (1)" on={son.crpOver13} onChange={(v) => setSon((s) => ({ ...s, crpOver13: v }))} />
            </div>
          </div>
        </div>
        <div className="min-w-0 space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="IVIG 2 g/kg" value={`${f1(iv.g)} g`} />
            <Stat label="10% volume" value={`${f0(iv.mL10)} mL`} />
            <Stat label="Mean rate 10-12 h" value={`${f0(iv.mL10 / 12)}-${f0(iv.mL10 / 10)} mL/h`} />
            <Stat label="Live vaccines from" value={live || '–'} />
          </div>
          <Plot w={380} h={150} x={[0, 60]} y={[0, 4]} xTicks={[0, 10, 20, 30, 40, 50, 60]} yTicks={[]} xLabel="Day of illness" title="Kawasaki treatment timeline">
            {(sx, sy) => (
              <g>
                {phases.map((p) => (
                  <g key={p.l}>
                    <rect x={sx(p.s)} y={sy(p.row + 0.9)} width={Math.max(2, sx(p.e) - sx(p.s))} height={sy(p.row) - sy(p.row + 0.9) - 2} rx={4} fill={`hsl(${p.hue} 70% 50% / .3)`} stroke={`hsl(${p.hue} 70% 45%)`} />
                    <text x={Math.min(sx(p.s) + 3, 220)} y={sy(p.row + 0.35)} fontSize={8} fill="currentColor">{p.l}</text>
                  </g>
                ))}
              </g>
            )}
          </Plot>
          <Verdict tone="info" title="Initial treatment">
            <div>IVIG {f1(iv.g)} g ({f0(iv.mL10)} mL of a 10% product) as one infusion over 10-12 h, ideally within 10 days of fever onset; after day 10 if fever or inflammation persists.</div>
            <div className="mt-1">Aspirin {f0(asa.dayLo)}-{f0(asa.dayHi)} mg/day ({f0(asa.doseLo)}-{f0(asa.doseHi)} mg every 6 h) until afebrile 48-72 h, then {f0(low.dayLo)}-{f0(low.dayHi)} mg once daily until 6-8 weeks if the coronaries stay normal. No acute dose is proven superior. Avoid ibuprofen while on aspirin; give inactivated influenza vaccine.</div>
          </Verdict>
          <Verdict tone={sScore >= 3 ? 'stop' : 'ok'} title={`Son score ${sScore} of 5 ${sScore >= 3 ? ': high risk' : ''}`}>
            {sScore >= 3 ? 'A score of 3 or more strongly predicts aneurysm at 8 weeks. Consider primary adjunctive therapy with the first IVIG (corticosteroids or infliximab); also consider it for a baseline LAD/RCA Z ≥ 2.5 or age under 6 months.' : 'Not high risk by the Son score. Adjunctive therapy is still considered for a baseline LAD/RCA Z ≥ 2.5 or age under 6 months. The Kobayashi score was built in Japan and performs worse elsewhere.'}
          </Verdict>
          <Verdict tone="warn" title="IVIG resistance: fever ≥ 36 h after IVIG ends">
            <ul className="list-disc pl-5">
              <li>Second IVIG 2 g/kg = {f1(iv.g)} g (hemolysis more likely in blood groups A, B, AB)</li>
              <li>Prednisolone 2 mg/kg/day IV divided every 8 h = {f1(pred)} mg/day (max 60) for 5 days, then a 15-day taper</li>
              <li>Infliximab 10 mg/kg IV over 2 h = {f0(10 * wt)} mg</li>
              <li>Refractory: cyclosporine 5 mg/kg/day divided every 12 h = {f1(5 * wt)} mg/day, or anakinra</li>
            </ul>
          </Verdict>
          <p className="text-xs text-muted-foreground" aria-live="polite">Live vaccines (MMR, varicella) are deferred 11 months after high-dose IVIG{live ? `: earliest ${live}` : ''}, unless an outbreak calls for earlier dosing (then repeat later). Inactivated vaccines need no delay.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 9. kd-vs-misc */

function KdVsMisc() {
  return (
    <Sorter id="kd-vs-misc" title="Kawasaki disease, MIS-C or a mimic?" sub="Each card is the feature that tips the diagnosis. Sort it, then read why." src={['pd-aha2017kd', 'pd-aha2024kd', 'pd-cdc-misc', 'pd-acr2022', 'pd-cps2026kd']}
      buckets={[
        { id: 'kd', label: 'Kawasaki disease', hue: 0, hint: 'Mucocutaneous, coronary' },
        { id: 'misc', label: 'MIS-C', hue: 280, hint: 'After SARS-CoV-2; shock, GI' },
        { id: 'mimic', label: 'Another diagnosis', hue: 200, hint: 'Infection, drug, JIA' },
      ]}
      items={[
        { text: '2-year-old, day 6 of fever, limbal-sparing conjunctival injection, cracked lips, swollen hands; LAD Z 3.1', bucket: 'kd', why: 'Classic KD: 4 principal features with fever ≥ 5 days in a toddler, and a small LAD aneurysm.' },
        { text: '9-year-old with fever, vomiting, abdominal pain and hypotension; LVEF 40%, lymphocytes 700/mm³; SARS-CoV-2 antibodies positive', bucket: 'misc', why: 'Older age, GI symptoms, shock, LV dysfunction and lymphopenia with evidence of SARS-CoV-2 fit the CDC 2023 MIS-C definition.' },
        { text: '4-year-old with fever, purulent (exudative) conjunctivitis and exudative pharyngitis', bucket: 'mimic', why: 'Exudative conjunctivitis and pharyngitis point away from KD; adenovirus is the classic mimic.' },
        { text: 'Fever, cough, coryza, non-limbal-sparing conjunctivitis and Koplik spots before a rash spreading from the hairline', bucket: 'mimic', why: 'Measles: an unvaccinated child with the 3 Cs and Koplik spots. Discrete intraoral lesions argue against KD.' },
        { text: 'Sandpaper rash with circumoral pallor and positive rapid strep test, no conjunctivitis, fever resolves within 24 h of penicillin', bucket: 'mimic', why: 'Scarlet fever: a toxin-mediated streptococcal disease that answers to antibiotics.' },
        { text: 'Fever, painful mucosal erosions, target lesions with blistering and skin detachment after starting lamotrigine', bucket: 'mimic', why: 'Stevens-Johnson syndrome (drug hypersensitivity): vesiculobullous rash and oral ulcers are not KD features.' },
        { text: '5-month-old with 8 days of fever, rash only, albumin 2.7 g/dL, WBC 18,000/mm³, anemia', bucket: 'kd', why: 'Infants often present with incomplete KD: fever ≥ 7 days, raised inflammation and ≥ 3 supplemental labs means treat.' },
        { text: '12-year-old, troponin and BNP very high, platelets 90,000/mm³, close contact with COVID-19 3 weeks ago, needs vasoactive support', bucket: 'misc', why: 'Thrombocytopenia, myocardial injury and shock in an older child after SARS-CoV-2 exposure: probable MIS-C. KD usually has thrombocytosis later.' },
        { text: '3-year-old, 2 weeks after fever and red eyes, peeling skin starting under the fingernails', bucket: 'kd', why: 'Periungual desquamation in the subacute phase is typical of KD; a late diagnosis still needs an echo.' },
        { text: 'Quotidian fever spikes for 3 weeks, evanescent salmon-colored rash with fever, arthritis, hepatosplenomegaly', bucket: 'mimic', why: 'Systemic JIA: splenomegaly and generalized adenopathy suggest another diagnosis.' },
        { text: 'Fever, petechial rash starting at wrists and ankles after a camping trip with tick bites', bucket: 'mimic', why: 'Rocky Mountain spotted fever: petechial rash and an epidemiologic exposure; treat with doxycycline.' },
        { text: '7-year-old with fever, diarrhea, conjunctivitis and rash; LVEF 33%; SARS-CoV-2 PCR positive', bucket: 'misc', why: 'MIS-C with LVEF below 35%: IVIG plus glucocorticoids, low-dose aspirin and therapeutic anticoagulation (ACR v3).' },
        { text: '18-month-old, fever 5 days, unilateral 2 cm cervical node, strawberry tongue, polymorphous rash, edema of the feet', bucket: 'kd', why: 'Four principal features (node ≥ 1.5 cm, oral, rash, extremities) with 5 days of fever: classic KD.' },
      ]} />
  );
}
/* ═══════════════════════════ 10. peds-ecg-norms */

const ECG_AGES = [
  { l: '3 days', d: 3 }, { l: '3 weeks', d: 21 }, { l: '2 months', d: 61 }, { l: '4 months', d: 122 }, { l: '9 months', d: 274 },
  { l: '2 years', d: 730 }, { l: '4 years', d: 1461 }, { l: '6 years', d: 2192 }, { l: '10 years', d: 3653 }, { l: '14 years', d: 5114 },
];
type Measure = keyof P.EcgNorm;
const MEAS: Record<Measure, { l: string; unit: string; min: number; max: number; why: string }> = {
  hr: { l: 'Heart rate', unit: '/min', min: 40, max: 240, why: 'Rates fall steadily from the newborn period; use the age band, not 60-100.' },
  pr: { l: 'PR interval', unit: ' ms', min: 60, max: 220, why: 'PR lengthens with age and size; a PR of 160 ms is long in a newborn.' },
  qrs: { l: 'QRS duration', unit: ' ms', min: 40, max: 140, why: 'QRS widens with heart size; 90 ms is wide at 1 month and normal at 14 years.' },
  qtc: { l: 'QTc (Bazett)', unit: ' ms', min: 320, max: 520, why: 'QTc limits are similar across childhood (98th centile about 440-460 ms).' },
  axis: { l: 'Frontal QRS axis', unit: '°', min: -90, max: 180, why: 'Right axis is normal in neonates and shifts leftward as the left ventricle takes over.' },
};
function PedsEcgNorms() {
  const [ai, setAi] = useState(0);
  const [sex, setSex] = useState<'m' | 'f'>('m');
  const [rvh, setRvh] = useState(false);
  const [meas, setMeas] = useState<Measure>('qrs');
  const [val, setVal] = useState(90);
  const age = ECG_AGES[Math.round(P.clampN(ai, 0, ECG_AGES.length - 1))];
  const g = P.ecgGroup(age.d / 30.44);
  const norm = P.ECG_NORMS[sex][g];
  const pb = useMemo(() => P.pedsBeat(age.d, sex, rvh), [age.d, sex, rvh]);
  const sp = useMemo(() => E.rhythmEvents({ kind: 'sinus', rate: pb.rate, beat: pb.beat }, 10000, 3), [pb]);
  const M = MEAS[meas];
  const v = P.clampN(val, M.min, M.max);
  const flag = P.normFlag(v, norm[meas]);
  const tV1 = rvh ? 'upright (abnormal after day 7: RVH)' : age.d < 7 ? 'upright: normal in the first week' : g >= 8 ? 'may be flat or upright by adolescence' : 'inverted: normal from day 7 through childhood';
  const amps = P.V_AMPS[g];
  const series = P.ECG_NORMS[sex].map((n) => n[meas]);
  const yLo = Math.min(...series.map((t) => t[0]), v) - 10, yHi = Math.max(...series.map((t) => t[2]), v) + 10;
  return (
    <Frame id="peds-ecg-norms" title="The pediatric ECG by age" sub="Slide from newborn to adolescent: the generated 12-lead morphs from RV to LV dominance, and the normal limits (Rijnbeek 2001, 2nd-98th centile) follow." src={['pd-rijnbeek2001', 'pd-goodacre2002']}>
      <div className="grid gap-3 md:grid-cols-[1fr_auto_auto] md:items-end">
        <Slider label={`Age: ${age.l} (band ${P.ECG_AGE_GROUPS[g]})`} value={ai} min={0} max={ECG_AGES.length - 1} onChange={(x) => setAi(Math.round(P.clampN(x, 0, ECG_AGES.length - 1)))} />
        <Segmented label="Sex" value={sex} onChange={setSex} options={[{ v: 'm', l: 'Boy' }, { v: 'f', l: 'Girl' }]} />
        <Toggle label="Add RV hypertrophy" on={rvh} onChange={setRvh} hint="Tall R V1, right axis, upright T V1" />
      </div>
      <div className="mt-3">
        <TwelveLeadView sp={sp} highlight={['V1', 'V6']} label={`Generated pediatric 12-lead ECG, ${age.l}${rvh ? ' with RV hypertrophy' : ''}`} />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Rate (median)" value={`${pb.rate}/min`} />
        <Stat label="Axis (model)" value={`${f0(pb.axis)}°`} />
        <Stat label="R V1 median (98th)" value={`${f2(amps.rV1[0])} (${f2(amps.rV1[1])}) mV`} />
        <Stat label="T in V1" value={rvh || age.d < 7 ? 'Upright' : g >= 8 ? 'Flat/upright' : 'Inverted'} />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">T in V1 at {age.l}: {tV1}. R V1 and S V1 medians are boys' values; other leads are model output.</p>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">{P.ECG_AGE_GROUPS[g]}, {sex === 'm' ? 'boys' : 'girls'}</th><th>2nd</th><th>Median</th><th>98th</th></tr></thead>
            <tbody>
              {(Object.keys(MEAS) as Measure[]).map((k) => (
                <tr key={k} className={cn('border-t', k === meas && 'bg-primary/5 font-semibold')}>
                  <td className="py-1">{MEAS[k].l}</td>{norm[k].map((x, i) => <td key={`${k}${i}`}>{x}{MEAS[k].unit}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="space-y-2">
          <Segmented label="Check a measurement" value={meas} onChange={(m) => { setMeas(m); setVal(P.ECG_NORMS[sex][g][m][1]); }} options={(Object.keys(MEAS) as Measure[]).map((k) => ({ v: k, l: k === 'qtc' ? 'QTc' : k === 'hr' ? 'HR' : k.toUpperCase() }))} />
          <Slider label={`Measured ${M.l}`} value={v} min={M.min} max={M.max} unit={M.unit} onChange={setVal} />
          <Verdict tone={flag === 'normal' ? 'ok' : 'warn'} title={flag === 'normal' ? `${M.l} ${v}${M.unit}: within normal limits` : `${M.l} ${v}${M.unit}: ${flag === 'high' ? 'above the 98th' : 'below the 2nd'} centile`}>
            Normal at {P.ECG_AGE_GROUPS[g]}: {norm[meas][0]}-{norm[meas][2]}{M.unit} (median {norm[meas][1]}). {M.why}
          </Verdict>
        </div>
      </div>
      <Plot w={420} h={200} x={[-0.5, 8.5]} y={[yLo, yHi]} xTicks={[0, 1, 2, 3, 4, 5, 6, 7, 8]} yTicks={[]} xLabel="Age band (0-1 mo … 12-16 y)" yLabel={`${M.l}${M.unit}`} title={`${M.l} normal range across age bands`}>
        {(sx, sy) => (
          <g>
            <path d={`${pathOf(series.map((t, i) => [i, t[0]] as [number, number]), sx, sy)} L${pathOf(series.map((t, i) => [i, t[2]] as [number, number]).reverse(), sx, sy).slice(1)} Z`} fill="hsl(140 60% 45% / .18)" />
            <path d={pathOf(series.map((t, i) => [i, t[1]] as [number, number]), sx, sy)} fill="none" stroke="hsl(140 60% 40%)" strokeWidth={1.5} />
            {series.map((t, i) => <text key={`l${i}`} x={sx(i)} y={sy(t[2]) - 3} fontSize={8} textAnchor="middle" fill="currentColor" className="text-muted-foreground">{t[2]}</text>)}
            <line x1={sx(g)} x2={sx(g)} y1={sy(yLo)} y2={sy(yHi)} stroke="hsl(38 92% 50%)" strokeDasharray="3 3" />
            <circle cx={sx(g)} cy={sy(v)} r={5} fill={flag === 'normal' ? 'hsl(140 60% 40%)' : 'hsl(0 70% 50%)'} stroke="white" strokeWidth={1.5} />
          </g>
        )}
      </Plot>
    </Frame>
  );
}

/* ═══════════════════════════ 11. murmur-triage */

type Timing = 'ejection' | 'holo' | 'late' | 'diastolic' | 'continuous';
type Site = 'llsb' | 'lusb' | 'rusb' | 'apex' | 'clav';
type Posture = 'softer' | 'louder' | 'gone' | 'none';
interface Murmur { age: number; grade: number; timing: Timing; site: Site; quality: 'vibratory' | 'soft' | 'harsh'; posture: Posture; radiates: boolean; click: boolean; fixedSplit: boolean; symptoms: boolean }
const MUR_PRESETS: { v: string; l: string; m: Murmur }[] = [
  { v: 'still', l: "Still's", m: { age: 4, grade: 2, timing: 'ejection', site: 'llsb', quality: 'vibratory', posture: 'softer', radiates: false, click: false, fixedSplit: false, symptoms: false } },
  { v: 'hum', l: 'Venous hum', m: { age: 5, grade: 2, timing: 'continuous', site: 'clav', quality: 'soft', posture: 'gone', radiates: false, click: false, fixedSplit: false, symptoms: false } },
  { v: 'pps', l: 'PPS (infant)', m: { age: 0.25, grade: 2, timing: 'ejection', site: 'lusb', quality: 'soft', posture: 'none', radiates: true, click: false, fixedSplit: false, symptoms: false } },
  { v: 'vsd', l: 'VSD', m: { age: 0.5, grade: 3, timing: 'holo', site: 'llsb', quality: 'harsh', posture: 'none', radiates: false, click: false, fixedSplit: false, symptoms: false } },
  { v: 'asd', l: 'ASD', m: { age: 5, grade: 2, timing: 'ejection', site: 'lusb', quality: 'soft', posture: 'none', radiates: false, click: false, fixedSplit: true, symptoms: false } },
  { v: 'hcm', l: 'HCM', m: { age: 15, grade: 3, timing: 'ejection', site: 'llsb', quality: 'harsh', posture: 'louder', radiates: false, click: false, fixedSplit: false, symptoms: true } },
  { v: 'pda', l: 'PDA', m: { age: 1, grade: 3, timing: 'continuous', site: 'clav', quality: 'harsh', posture: 'none', radiates: false, click: false, fixedSplit: false, symptoms: false } },
];
function triageMurmur(m: Murmur) {
  const flags: string[] = [];
  if (m.timing === 'diastolic') flags.push('Any diastolic murmur');
  if (m.timing === 'holo') flags.push('Holosystolic');
  if (m.timing === 'late') flags.push('Late systolic (mitral valve prolapse)');
  if (m.timing === 'continuous' && m.posture !== 'gone') flags.push('Continuous murmur that persists lying down');
  if (m.grade >= 3) flags.push(`Grade ${m.grade}/6 (${m.grade >= 4 ? 'with a thrill' : '3 or louder'})`);
  if (m.quality === 'harsh') flags.push('Harsh quality');
  if (m.posture === 'louder') flags.push('Louder on standing or Valsalva');
  if (m.click) flags.push('Ejection or midsystolic click');
  if (m.fixedSplit) flags.push('Fixed split S2');
  if (m.symptoms) flags.push('Symptoms (exertional syncope or chest pain, cyanosis, poor feeding or exercise tolerance)');
  const lesions: string[] = [];
  if (m.fixedSplit) lesions.push('atrial septal defect');
  if (m.timing === 'holo' && m.site === 'llsb') lesions.push('ventricular septal defect');
  if (m.timing === 'holo' && m.site === 'apex') lesions.push('mitral regurgitation');
  if (m.timing === 'continuous' && m.posture !== 'gone') lesions.push('patent ductus arteriosus ("machinery", bounding pulses)');
  if (m.posture === 'louder') lesions.push('hypertrophic cardiomyopathy (or mitral valve prolapse)');
  if (m.click && m.site === 'rusb') lesions.push('aortic stenosis or bicuspid aortic valve');
  if (m.click && m.site === 'lusb') lesions.push('pulmonary stenosis');
  if (m.timing === 'late' || (m.click && m.site === 'apex')) lesions.push('mitral valve prolapse');
  if (m.timing === 'diastolic') lesions.push('aortic or pulmonary regurgitation, or mitral stenosis');
  if (m.radiates && m.quality === 'harsh' && m.timing === 'ejection' && m.site === 'lusb') lesions.push('pulmonary stenosis (radiates to the back)');
  let innocent: string | null = null;
  if (!flags.length) {
    if (m.timing === 'continuous' && m.posture === 'gone') innocent = 'Venous hum: continuous, below or above the clavicle, heard sitting; gone lying down or with neck turning.';
    else if (m.timing === 'ejection' && m.age < 1 && m.site === 'lusb' && m.radiates) innocent = 'Peripheral pulmonary stenosis of infancy: soft ejection murmur at the upper left sternal border radiating to both axillae and the back; resolves by about 3-6 months.';
    else if (m.timing === 'ejection' && m.quality === 'vibratory' && (m.site === 'llsb' || m.site === 'apex')) innocent = "Still's murmur: vibratory, musical, grade 1-2 at the lower left sternal border to apex, classically at 3-6 years; softer on standing.";
    else if (m.timing === 'ejection' && m.site === 'lusb' && m.age >= 5) innocent = 'Pulmonary flow murmur: soft ejection murmur at the upper left sternal border, school age; normal S2 splitting.';
  }
  return { flags, lesions, innocent };
}
const MUR_SHAPE: Record<Timing, [number, number][]> = {
  ejection: [[0.09, 0], [0.22, 1], [0.4, 0]],
  holo: [[0.07, 0], [0.09, 0.85], [0.42, 0.85], [0.44, 0]],
  late: [[0.26, 0], [0.43, 1], [0.44, 0]],
  diastolic: [[0.49, 0], [0.51, 1], [0.8, 0]],
  continuous: [[0.08, 0], [0.45, 1], [0.95, 0.1]],
};
function MurmurTriage() {
  const [m, setM] = useState<Murmur>(MUR_PRESETS[0].m);
  const set = <K extends keyof Murmur>(k: K) => (v: Murmur[K]) => setM((s) => ({ ...s, [k]: v }));
  const t = triageMurmur(m);
  const pathologic = t.flags.length > 0;
  const amp = 0.25 + m.grade * 0.12;
  const W = 340, mid = 60;
  const X = (f: number) => 10 + f * (W - 20);
  const shape = MUR_SHAPE[m.timing];
  const top = shape.map(([x, y]) => `${X(x)},${mid - y * amp * 40}`).join(' ');
  const bot = shape.slice().reverse().map(([x, y]) => `${X(x)},${mid + y * amp * 40}`).join(' ');
  const s2 = m.fixedSplit ? [0.45, 0.49] : [0.45, 0.47];
  return (
    <Frame id="murmur-triage" title="Innocent or pathologic murmur?" sub="Describe the murmur; red flags fire as you go, with the lesions they suggest and the next step." src={['pd-ford2022']}>
      <Chips label="Presets" items={MUR_PRESETS.map((p) => ({ v: p.v, l: p.l }))} onPick={(v) => { const p = MUR_PRESETS.find((x) => x.v === v); if (p) setM(p.m); }} />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <Slider label="Age" value={m.age} min={0} max={17} step={0.25} unit=" y" onChange={set('age')} hint={m.age < 1 ? `${f0(m.age * 12)} months` : undefined} />
          <Slider label="Grade" value={m.grade} min={1} max={6} unit="/6" onChange={(v) => set('grade')(Math.round(P.clampN(v, 1, 6)))} />
          <Segmented label="Timing" value={m.timing} onChange={set('timing')} options={[{ v: 'ejection', l: 'Ejection' }, { v: 'holo', l: 'Holosystolic' }, { v: 'late', l: 'Late systolic' }, { v: 'diastolic', l: 'Diastolic' }, { v: 'continuous', l: 'Continuous' }]} />
          <Segmented label="Loudest at" value={m.site} onChange={set('site')} options={[{ v: 'llsb', l: 'LLSB' }, { v: 'lusb', l: 'LUSB' }, { v: 'rusb', l: 'RUSB' }, { v: 'apex', l: 'Apex' }, { v: 'clav', l: 'Clavicle' }]} />
          <Segmented label="Quality" value={m.quality} onChange={set('quality')} options={[{ v: 'vibratory', l: 'Vibratory' }, { v: 'soft', l: 'Soft/blowing' }, { v: 'harsh', l: 'Harsh' }]} />
          <Segmented label="With posture" value={m.posture} onChange={set('posture')} options={[{ v: 'softer', l: 'Softer standing' }, { v: 'louder', l: 'Louder standing' }, { v: 'gone', l: 'Gone supine' }, { v: 'none', l: 'No change' }]} />
          <div className="grid gap-1.5 sm:grid-cols-2">
            <Toggle label="Radiates to axillae/back" on={m.radiates} onChange={set('radiates')} />
            <Toggle label="Click" on={m.click} onChange={set('click')} />
            <Toggle label="Fixed split S2" on={m.fixedSplit} onChange={set('fixedSplit')} />
            <Toggle label="Symptoms" on={m.symptoms} onChange={set('symptoms')} />
          </div>
        </div>
        <div className="min-w-0 space-y-3">
          <svg viewBox={`0 0 ${W} 120`} className="h-auto w-full" role="img" aria-label={`Phonocardiogram: ${m.timing} murmur grade ${m.grade}`}>
            <line x1={10} x2={W - 10} y1={mid} y2={mid} stroke="currentColor" strokeOpacity={0.25} />
            <polygon points={`${top} ${bot}`} fill={pathologic ? 'hsl(0 70% 50% / .35)' : 'hsl(140 60% 45% / .35)'} stroke={pathologic ? 'hsl(0 70% 45%)' : 'hsl(140 60% 40%)'} />
            {[[0.05, 'S1'], [s2[0], 'A2'], [s2[1], 'P2']].map(([x, l]) => (
              <g key={l as string}>
                <rect x={X(x as number) - 2} y={mid - 28} width={4} height={56} rx={1} fill="currentColor" />
                <text x={X(x as number)} y={mid + 42} fontSize={9} textAnchor="middle" fill="currentColor">{l}</text>
              </g>
            ))}
            {m.click && <g><rect x={X(m.timing === 'late' || m.site === 'apex' ? 0.24 : 0.08) - 1} y={mid - 18} width={2} height={36} fill="hsl(38 92% 50%)" /><text x={X(m.timing === 'late' || m.site === 'apex' ? 0.24 : 0.08)} y={mid - 22} fontSize={8} textAnchor="middle" fill="currentColor">click</text></g>}
            <text x={X(0.25)} y={112} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">systole</text>
            <text x={X(0.72)} y={112} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">diastole</text>
            {m.fixedSplit && <text x={X(0.47)} y={14} fontSize={8} textAnchor="middle" fill="currentColor">fixed split</text>}
          </svg>
          {pathologic ? (
            <Verdict tone="stop" title={`Pathologic features: ${t.flags.length}`}>
              <ul className="list-disc pl-5">{t.flags.map((f) => <li key={f}>{f}</li>)}</ul>
              {t.lesions.length > 0 && <div className="mt-1"><span className="font-semibold">Think of: </span>{t.lesions.join('; ')}.</div>}
              <div className="mt-1"><span className="font-semibold">Next: </span>refer to pediatric cardiology{m.age < 1 ? '; in an infant, refer rather than ordering an echo first' : ''}. ECG and chest X-ray are not routinely needed before referral.</div>
            </Verdict>
          ) : t.innocent ? (
            <Verdict tone="ok" title="Innocent murmur pattern, no red flags">{t.innocent} Reassure; no ECG, X-ray or echo is needed. Innocent murmurs are heard in 20-80% of children.</Verdict>
          ) : (
            <Verdict tone="warn" title="No red flags, but not a typical innocent pattern">Re-examine supine and standing, check femoral pulses and the S2 split. Refer if uncertain{m.age < 1 ? ', and refer any infant whose murmur is not clearly innocent' : ''}.</Verdict>
          )}
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 12. peds-svt */

function PedsSvt() {
  const [infant, setInfant] = useState(true);
  const [w, setW] = useState(5);
  const [rate, setRate] = useState(260);
  const [pWaves, setPWaves] = useState(false);
  const [variableRR, setVariableRR] = useState(false);
  const [abrupt, setAbrupt] = useState(true);
  const [cause, setCause] = useState(false);
  const [wide, setWide] = useState(false);
  const [unstable, setUnstable] = useState(false);
  const [access, setAccess] = useState(true);
  const r = Math.round(P.clampN(rate, 80, 320));
  const wt = P.clampN(w, 2, 80);
  const c = P.svtClues({ infant, rate: r, pWaves, variableRR, abrupt, historyCause: cause });
  const ad = P.adenosineDoses(wt);
  const cv = P.cardioversionJ(wt);
  const pts = useMemo(() => {
    const b = P.pedsBeat(infant ? 120 : 2200).beat;
    if (wide) return E.strip({ kind: 'vt', rate: r }, 'II', 6000, 5);
    if (!pWaves) return E.strip({ kind: 'svt', rate: r, beat: b }, 'II', 6000, 5);
    return E.strip({ kind: 'sinus', rate: r, jitter: variableRR ? 25 : 0, beat: { ...b, qt: E.qtForRR(410, 60000 / r), pr: Math.min(b.pr, 110) } }, 'II', 6000, 5);
  }, [infant, wide, pWaves, variableRR, r]);
  const path: { k: string; text: string; on: boolean }[] = wide
    ? [
        { k: 'w1', text: 'Wide QRS (> 0.09 s): possible ventricular tachycardia', on: true },
        { k: 'w2', text: `Compromised: synchronized cardioversion ${f1(cv.lo)}-${f1(cv.hi)} J (0.5-1 J/kg), then ${f1(cv.next)} J (2 J/kg)`, on: unstable },
        { k: 'w3', text: `Stable: adenosine ${f2(ad.first)} mg only if the rhythm is regular and the QRS monomorphic; expert consultation`, on: !unstable },
      ]
    : c.verdict === 'sinus'
      ? [
          { k: 's1', text: 'Narrow QRS, probable sinus tachycardia', on: true },
          { k: 's2', text: 'Search for and treat the cause (fever, hypovolemia, pain, anemia, hypoxemia); no antiarrhythmic', on: true },
        ]
      : [
          { k: 'v1', text: 'Narrow QRS (≤ 0.09 s), probable SVT', on: true },
          { k: 'v2', text: 'Vagal maneuvers if stable (ice to the face in infants; Valsalva in older children); do not delay drugs or shock', on: !unstable },
          { k: 'v3', text: `Adenosine 0.1 mg/kg = ${f2(ad.first)} mg${ad.firstCapped ? ' (capped at 6 mg)' : ''} rapid IV/IO push with a saline flush`, on: !unstable || access },
          { k: 'v4', text: `Repeat adenosine 0.2 mg/kg = ${f2(ad.second)} mg${ad.secondCapped ? ' (capped at 12 mg)' : ''}`, on: !unstable || access },
          { k: 'v5', text: `Synchronized cardioversion ${f1(cv.lo)}-${f1(cv.hi)} J, then ${f1(cv.next)} J${unstable && !access ? ' now: no access, so do not wait for adenosine' : ''}`, on: unstable },
          { k: 'v6', text: 'Expert consultation before other antiarrhythmics', on: !unstable },
        ];
  const tone: Tone = wide || (c.verdict === 'svt' && unstable) ? 'stop' : c.verdict === 'svt' ? 'warn' : 'info';
  return (
    <Frame id="peds-svt" title="Pediatric tachycardia with a pulse (PALS 2025)" sub="Separate sinus tachycardia from SVT, then follow the algorithm with weight-based adenosine and energy." src={['pd-pals2025-tachy']}>
      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <div className="space-y-2">
          <Segmented label="Patient" value={infant ? 'i' : 'c'} onChange={(v) => setInfant(v === 'i')} options={[{ v: 'i', l: 'Infant' }, { v: 'c', l: 'Child' }]} />
          <Slider label="Weight" value={w} min={2} max={80} step={0.5} unit=" kg" onChange={setW} />
          <Slider label="Heart rate" value={r} min={80} max={320} unit="/min" onChange={setRate} />
          <Toggle label="Normal P waves visible" on={pWaves} onChange={setPWaves} />
          <Toggle label="Beat-to-beat RR variability" on={variableRR} onChange={setVariableRR} />
          <Toggle label="Abrupt onset or rate change" on={abrupt} onChange={setAbrupt} />
          <Toggle label="Compatible cause in the history" on={cause} onChange={setCause} hint="Fever, dehydration, pain, blood loss" />
          <Toggle label="Wide QRS (> 0.09 s)" on={wide} onChange={setWide} />
          <Toggle label="Cardiopulmonary compromise" on={unstable} onChange={setUnstable} hint="Hypotension, altered mental status, shock" />
          <Toggle label="IV/IO access in place" on={access} onChange={setAccess} />
        </div>
        <div className="min-w-0 space-y-3">
          <StripView pts={pts} durationMs={6000} label={`Lead II rhythm strip at ${r}/min`} />
          <Verdict tone={tone} title={wide ? 'Wide-complex tachycardia: treat as possible VT' : c.verdict === 'svt' ? `Probable SVT (${c.svt} SVT features)` : 'Probable sinus tachycardia'}>
            <ul className="list-disc pl-5">{c.reasons.map((x) => <li key={x}>{x}</li>)}</ul>
          </Verdict>
          <ol className="space-y-1.5" aria-live="polite">
            {path.map((s, i) => (
              <li key={s.k} className={cn('flex gap-2 rounded-xl border p-2 text-sm transition', s.on ? 'border-primary/60 bg-primary/5' : 'opacity-50')}>
                <span className="font-semibold tabular-nums">{i + 1}.</span><span>{s.text}</span>
              </li>
            ))}
          </ol>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Adenosine 1st" value={`${f2(ad.first)} mg`} />
            <Stat label="Adenosine 2nd" value={`${f2(ad.second)} mg`} />
            <Stat label="Sync. shock" value={`${f0(cv.lo)}-${f0(cv.hi)} J`} />
          </div>
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 13. peds-bp */

const BP_HUE: Record<P.BpCat, number> = { normal: 140, elevated: 45, stage1: 20, stage2: 0 };
const BP_PLAN: Record<P.BpCat, string> = {
  normal: 'Recheck at the next yearly visit (every visit with obesity, renal disease, coarctation history, diabetes or BP-raising drugs).',
  elevated: 'Lifestyle advice (diet, activity, weight); recheck in 6 months. Still elevated: upper and lower extremity BP. Persisting at 12 months: ABPM and diagnostic evaluation, consider subspecialty referral.',
  stage1: 'Lifestyle advice; recheck in 1-2 weeks, then at 3 months. Stage 1 at 3 visits: ABPM, diagnostic evaluation and treatment.',
  stage2: 'Repeat and refer to subspecialty care within 1 week (with 4-limb BP and ABPM); go to the emergency department now if symptomatic or BP is more than 30 mmHg above the 95th centile (above 180/120 in adolescents).',
};
function PedsBp() {
  const [age, setAgeS] = useState(10);
  const [sex, setSexS] = useState<'m' | 'f'>('m');
  const [sbp, setSbp] = useState(118);
  const [dbp, setDbp] = useState(70);
  const [pc, setPc] = useState(() => { const s = P.bpScreenValue(10, 'm'); return { s90: s[0], s95: s[0] + 4, d90: s[1], d95: s[1] + 3 }; });
  const [symptoms, setSymptoms] = useState(false);
  const placeholders = (a: number, x: 'm' | 'f') => { const s = P.bpScreenValue(a, x); setPc({ s90: s[0], s95: s[0] + 4, d90: s[1], d95: s[1] + 3 }); };
  const a = Math.round(P.clampN(age, 1, 17));
  const teen = a >= 13;
  const res = P.bpCategory({ age: a, sbp, dbp, ...pc });
  const scr = P.bpScreenValue(a, sex);
  const flagged = sbp >= scr[0] || dbp >= scr[1];
  const s95 = Math.max(pc.s95, pc.s90), d95 = Math.max(pc.d95, pc.d90);
  const th = teen
    ? { el: 120, s1: 130, s2: 140, dEl: 80, d1: 80, d2: 90 }
    : { el: Math.min(pc.s90, 120), s1: Math.min(s95, 130), s2: Math.min(s95 + 12, 140), dEl: Math.min(pc.d90, 80), d1: Math.min(d95, 80), d2: Math.min(d95 + 12, 90) };
  const emergency = symptoms || (teen ? sbp > 180 || dbp > 120 : sbp > s95 + 30 || dbp > d95 + 30);
  const tone: Tone = emergency || res.cat === 'stage2' ? 'stop' : res.cat === 'stage1' ? 'warn' : res.cat === 'elevated' ? 'info' : 'ok';
  return (
    <Frame id="peds-bp" title="Pediatric blood pressure (AAP 2017)" sub="Age 1 to under 13: percentiles for age, sex and height (enter the 90th and 95th from AAP Table 4 or 5). Age 13 and over: adult cut-offs. The higher category of SBP and DBP wins." src={['pd-aap2017bp']}>
      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <div className="space-y-2">
          <Slider label="Age" value={a} min={1} max={17} unit=" y" onChange={(v) => { const n = Math.round(P.clampN(v, 1, 17)); setAgeS(n); placeholders(n, sex); }} />
          <Segmented label="Sex" value={sex} onChange={(v) => { setSexS(v); placeholders(a, v); }} options={[{ v: 'm', l: 'Boy' }, { v: 'f', l: 'Girl' }]} />
          <Slider label="Systolic" value={sbp} min={70} max={200} unit=" mmHg" onChange={setSbp} />
          <Slider label="Diastolic" value={dbp} min={30} max={130} unit=" mmHg" onChange={setDbp} />
          {!teen && (
            <div className="space-y-2 rounded-xl border p-2">
              <div className="text-xs text-muted-foreground">Percentiles at the child's height centile, from AAP Table {sex === 'm' ? 4 : 5}. Defaults are placeholders (screening value, +4/+3 mmHg): replace them.</div>
              <Slider label="SBP 90th" value={pc.s90} min={80} max={140} onChange={(v) => setPc((p) => ({ ...p, s90: v }))} />
              <Slider label="SBP 95th" value={pc.s95} min={80} max={145} onChange={(v) => setPc((p) => ({ ...p, s95: v }))} />
              <Slider label="DBP 90th" value={pc.d90} min={40} max={95} onChange={(v) => setPc((p) => ({ ...p, d90: v }))} />
              <Slider label="DBP 95th" value={pc.d95} min={40} max={100} onChange={(v) => setPc((p) => ({ ...p, d95: v }))} />
            </div>
          )}
          <Toggle label="Symptoms (headache, vision change, seizure, chest pain)" on={symptoms} onChange={setSymptoms} />
        </div>
        <div className="min-w-0 space-y-3">
          <Plot w={380} h={250} x={[70, 170]} y={[30, 110]} xTicks={[80, 100, 120, 140, 160]} yTicks={[40, 60, 80, 100]} xLabel="Systolic (mmHg)" yLabel="Diastolic (mmHg)" title="Blood pressure category grid">
            {(sx, sy) => {
              const rect = (s: number, d: number, cat: P.BpCat) => <rect key={cat} x={sx(70)} y={sy(Math.min(110, d))} width={Math.max(0, sx(Math.min(170, s)) - sx(70))} height={Math.max(0, sy(30) - sy(Math.min(110, d)))} fill={`hsl(${BP_HUE[cat]} 70% 50% / .22)`} stroke={`hsl(${BP_HUE[cat]} 70% 45% / .6)`} />;
              return (
                <g>
                  {rect(170, 110, 'stage2')}
                  {rect(th.s2, th.d2, 'stage1')}
                  {rect(th.s1, th.d1, 'elevated')}
                  {rect(th.el, th.dEl, 'normal')}
                  <text x={sx(72)} y={sy(th.dEl) + 12} fontSize={9} fill="currentColor">Normal</text>
                  <text x={sx(Math.min(165, th.s2 + 2))} y={sy(106)} fontSize={9} fill="currentColor">Stage 2</text>
                  <circle cx={sx(P.clampN(sbp, 70, 170))} cy={sy(P.clampN(dbp, 30, 110))} r={6} fill={`hsl(${BP_HUE[res.cat]} 70% 45%)`} stroke="white" strokeWidth={1.5} />
                </g>
              );
            }}
          </Plot>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Elevated from" value={`${th.el}/${th.dEl}`} />
            <Stat label="Stage 1 from" value={`${th.s1}/${th.d1}`} />
            <Stat label="Stage 2 from" value={`${th.s2}/${th.d2}`} />
            <Stat label="Screen flag" value={`${scr[0]}/${scr[1]}`} />
          </div>
          <Verdict tone={tone} title={emergency ? `${P.BP_LABEL[res.cat]}: emergency evaluation now` : P.BP_LABEL[res.cat]}>
            <div><span className="font-semibold">Why: </span>{res.sbp.why}; {res.dbp.why}. The higher category sets the result.</div>
            <div className="mt-1"><span className="font-semibold">Next: </span>{emergency ? 'Symptoms or a reading more than 30 mmHg above the 95th centile (above 180/120 in adolescents) need the emergency department now. ' : ''}{BP_PLAN[res.cat]}</div>
            <div className="mt-1 text-xs opacity-80">Screening table ({a >= 13 ? '13 y and over' : `${a} y, ${sex === 'm' ? 'boys' : 'girls'}`}): {scr[0]}/{scr[1]} mmHg. {flagged ? 'This reading meets the screening value, so check it against the full table.' : 'Below the screening value.'} The screening table flags readings; it does not diagnose. Confirm an abnormal oscillometric reading by auscultation, and diagnose hypertension only after repeated visits.</div>
          </Verdict>
        </div>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════ 14. scd-screen */

const SCD_ITEMS: { k: string; group: 'Personal history' | 'Family history' | 'Physical exam'; l: string; why: string }[] = [
  { k: 'cp', group: 'Personal history', l: 'Chest pain or discomfort with exertion', why: 'Ischemia from an anomalous coronary artery or HCM' },
  { k: 'sync', group: 'Personal history', l: 'Unexplained syncope or near-syncope (not clearly vasovagal), especially with exertion', why: 'Arrhythmia (channelopathy, HCM) or outflow obstruction' },
  { k: 'dysp', group: 'Personal history', l: 'Excessive, unexplained exertional dyspnea, fatigue or palpitations', why: 'Cardiomyopathy, arrhythmia, structural disease' },
  { k: 'mur', group: 'Personal history', l: 'Prior recognition of a heart murmur', why: 'Possible structural lesion (HCM, valve disease)' },
  { k: 'bp', group: 'Personal history', l: 'Elevated systemic blood pressure', why: 'Hypertension; coarctation' },
  { k: 'restr', group: 'Personal history', l: 'Prior restriction from sports', why: 'Previously identified condition' },
  { k: 'test', group: 'Personal history', l: 'Prior cardiac testing ordered by a physician', why: 'Previously suspected condition' },
  { k: 'fdeath', group: 'Family history', l: 'Premature death (sudden and unexpected, or otherwise) before 50 years from heart disease in 1 or more relatives', why: 'Inherited cardiomyopathy or channelopathy' },
  { k: 'fdis', group: 'Family history', l: 'Disability from heart disease in a close relative under 50 years', why: 'Inherited heart disease' },
  { k: 'fgen', group: 'Family history', l: 'HCM or dilated cardiomyopathy, long QT or other channelopathy, Marfan syndrome, or clinically significant arrhythmia in a relative; a known genetic cardiac condition', why: 'Cascade screening for a known inherited condition' },
  { k: 'xmur', group: 'Physical exam', l: 'Heart murmur likely to be organic (auscultate supine and standing or with Valsalva)', why: 'Dynamic LV outflow obstruction (HCM)' },
  { k: 'fem', group: 'Physical exam', l: 'Femoral pulses diminished or delayed', why: 'Coarctation of the aorta' },
  { k: 'marfan', group: 'Physical exam', l: 'Physical stigmata of Marfan syndrome', why: 'Aortic root dilation and dissection risk' },
  { k: 'armbp', group: 'Physical exam', l: 'Brachial artery BP elevated (sitting, preferably both arms)', why: 'Hypertension; coarctation' },
];
function ScdScreen() {
  const [on, setOn] = useState<string[]>(['sync']);
  const pos = SCD_ITEMS.filter((i) => on.includes(i.k));
  const groups = ['Personal history', 'Family history', 'Physical exam'] as const;
  return (
    <Frame id="scd-screen" title="Preparticipation cardiovascular screen: the AHA 14 elements" sub="Tick what the history and exam show. Any positive element prompts cardiovascular evaluation before clearance." src={['pd-maron2015', 'pd-ncaa2016', 'pd-aafp2016screen']}>
      <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-3">
          {groups.map((g) => (
            <div key={g}>
              <div className="mb-1 text-sm font-semibold">{g}</div>
              <div className="grid gap-1.5">
                {SCD_ITEMS.filter((i) => i.group === g).map((i) => {
                  const n = SCD_ITEMS.indexOf(i) + 1;
                  return <Toggle key={i.k} label={`${n}. ${i.l}`} on={on.includes(i.k)} onChange={(v) => setOn((s) => (v ? [...s, i.k] : s.filter((x) => x !== i.k)))} />;
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <Stat label="Positive elements" value={`${pos.length} / 14`} tone={pos.length ? 'hsl(0 70% 50%)' : 'hsl(140 60% 40%)'} />
          {pos.length ? (
            <Verdict tone="stop" title="Further cardiovascular evaluation before clearance">
              <ul className="list-disc pl-5">{pos.map((i) => <li key={i.k}>{i.l.split(' (')[0]}: {i.why}</li>)}</ul>
              <div className="mt-1">Refer to a cardiologist; the work-up (often a 12-lead ECG and echocardiogram) follows the finding.</div>
            </Verdict>
          ) : (
            <Verdict tone="ok" title="Screen negative">No element is positive: no cardiovascular contraindication found by history and exam.</Verdict>
          )}
          <p className="text-xs text-muted-foreground">AHA/ACC 2015 does not recommend universal 12-lead ECG screening of young people. A negative screen lowers but does not remove the risk of sudden cardiac death.</p>
          <Button variant="outline" onClick={() => setOn([])}><RotateCcw className="h-4 w-4" /> Clear</Button>
        </div>
      </div>
    </Frame>
  );
}

export const TOOLS_PEDS: Record<string, () => ReactElement> = {
  'fetal-circulation': () => <FetalCirculation />,
  'cchd-screen': () => <CchdScreen />,
  'cyanotic-sort': () => <CyanoticSort />,
  'shunt-calc': () => <ShuntCalc />,
  'tet-spell': () => <TetSpell />,
  'kd-algorithm': () => <KdAlgorithm />,
  'coronary-z': () => <CoronaryZ />,
  'kd-treatment': () => <KdTreatment />,
  'kd-vs-misc': () => <KdVsMisc />,
  'peds-ecg-norms': () => <PedsEcgNorms />,
  'murmur-triage': () => <MurmurTriage />,
  'peds-svt': () => <PedsSvt />,
  'peds-bp': () => <PedsBp />,
  'scd-screen': () => <ScdScreen />,
};
