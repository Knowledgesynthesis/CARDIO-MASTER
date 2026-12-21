/* eslint-disable react-refresh/only-export-components */
import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Sorter, type SortItem } from './Kit';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Plot } from '@/components/ui/Plot';
import { Button } from '@/components/ui/Button';
import { Cite } from '@/components/ui/Cite';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as H from '@/lib/clinical/hf';

/* ───────────────────────── shared bits */

const f0 = (v: number) => (Number.isFinite(v) ? Math.round(v).toLocaleString() : '–');
const f1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '–');
const f2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '–');

const RED = 'hsl(0 70% 52%)';
const GREEN = 'hsl(150 60% 40%)';
const AMBER = 'hsl(38 92% 50%)';
const BLUE = 'hsl(215 75% 55%)';
const VIOLET = 'hsl(265 60% 58%)';
const ORANGE = 'hsl(25 90% 52%)';
const TEAL = 'hsl(175 70% 40%)';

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

function Check({ label, on, onChange, hint }: { label: string; on: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} onClick={() => onChange(!on)}
      className={cn('flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-sm transition', on ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>
      <span className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold', on ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/50')}>{on ? '✓' : ''}</span>
      <span>{label}{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</span>
    </button>
  );
}

function Badge({ children, tone }: { children: ReactNode; tone: Tone }) {
  const cls: Record<Tone, string> = {
    ok: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
    warn: 'bg-amber-500/15 text-amber-800 dark:text-amber-200',
    stop: 'bg-rose-500/15 text-rose-800 dark:text-rose-200',
    info: 'bg-sky-500/15 text-sky-800 dark:text-sky-200',
  };
  return <span className={cn('inline-block rounded-md px-1.5 py-0.5 text-xs font-semibold', cls[tone])}>{children}</span>;
}

/** ECG paper (1 mm / 5 mm grid, 25 mm/s, 10 mm/mV) with a 1 mV calibration pulse and one or more leads. */
function EcgLeads({ leads, title }: { leads: { name: string; pts: [number, number][] }[]; title: string }) {
  const mmPerMs = 0.025;
  const mmPerMv = 10;
  const durMs = Math.max(...leads.map((l) => (l.pts.length ? l.pts[l.pts.length - 1][0] : 600)), 600);
  const W = 8 + durMs * mmPerMs + 4;
  const rowH = 24;
  const H2 = rowH * leads.length;
  const minor: ReactElement[] = [];
  for (let x = 0; x <= W; x += 1) minor.push(<line key={`vx${x}`} x1={x} x2={x} y1={0} y2={H2} stroke={x % 5 === 0 ? 'hsl(0 70% 60% / .5)' : 'hsl(0 70% 60% / .25)'} strokeWidth={x % 5 === 0 ? 0.18 : 0.08} />);
  for (let y = 0; y <= H2; y += 1) minor.push(<line key={`hy${y}`} x1={0} x2={W} y1={y} y2={y} stroke={y % 5 === 0 ? 'hsl(0 70% 60% / .5)' : 'hsl(0 70% 60% / .25)'} strokeWidth={y % 5 === 0 ? 0.18 : 0.08} />);
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H2}`} className="h-auto w-full min-w-[280px]" role="img" aria-label={title}>
        <title>{title}</title>
        {minor}
        {leads.map((l, i) => {
          const base = rowH * i + 15;
          const cal = `M0.5,${base} L1.5,${base} L1.5,${base - mmPerMv} L6.5,${base - mmPerMv} L6.5,${base} L7.5,${base}`;
          const d = l.pts.map(([t, mv], k) => `${k ? 'L' : 'M'}${(8 + t * mmPerMs).toFixed(2)},${(base - mv * mmPerMv).toFixed(2)}`).join(' ');
          return (
            <g key={l.name}>
              <path d={cal} fill="none" stroke="currentColor" strokeWidth={0.35} className="text-foreground" />
              <path d={d} fill="none" stroke="currentColor" strokeWidth={0.4} className="text-foreground" />
              <text x={9} y={rowH * i + 4} fontSize={3} fill="currentColor" className="text-muted-foreground">{l.name}</text>
            </g>
          );
        })}
      </svg>
      <div className="text-[11px] text-muted-foreground">25 mm/s, 10 mm/mV; calibration pulse 1 mV. Small box 1 mm = 40 ms.</div>
    </div>
  );
}

/* ───────────────────────── 1. hf-stage: sorter for stages, EF classes and NYHA */

const STAGE_ITEMS: SortItem[] = [
  { text: '52-year-old with hypertension and type 2 diabetes; normal echo and NT-proBNP; no symptoms', bucket: 'A', why: 'Risk factors only, no structural disease or raised biomarkers: stage A (at risk).' },
  { text: 'Breast cancer survivor after anthracyclines; LVEF 47% (was 62%); no symptoms', bucket: 'B', why: 'Asymptomatic reduced function after a cardiotoxin: stage B (pre-HF).' },
  { text: 'Asymptomatic man with severe aortic stenosis and LVH', bucket: 'B', why: 'Structural valve disease and LVH without HF symptoms: stage B.' },
  { text: 'Woman with HFrEF who had edema last year, now NYHA I on GDMT', bucket: 'C', why: 'Prior symptoms keep her in stage C, even when asymptomatic now; stages never go backwards.' },
  { text: 'Three HF admissions in 6 months despite GDMT; dyspnea at rest; cannot tolerate beta-blocker', bucket: 'D', why: 'Recurrent admissions, rest symptoms and GDMT intolerance: stage D, advanced HF; refer to an HF team and palliative care.' },
  { text: 'Healthy 30-year-old whose brother has a pathogenic MYH7 variant; she carries it; normal echo', bucket: 'A', why: 'Genetic carriers at risk for cardiomyopathy are stage A until structural disease appears.' },
  { text: 'Dependent on milrinone infusion at home awaiting transplant', bucket: 'D', why: 'Inotrope dependence and transplant evaluation define stage D.' },
  { text: 'Asymptomatic patient after MI with an apical wall-motion abnormality, LVEF 50%', bucket: 'B', why: 'Wall-motion abnormality without symptoms: stage B.' },
];
const EF_ITEMS: SortItem[] = [
  { text: 'Symptomatic HF, LVEF 32%', bucket: 'rEF', why: 'LVEF ≤ 40%: HFrEF (ACC/AHA 2022).' },
  { text: 'Symptomatic HF, LVEF 46%', bucket: 'mrEF', why: 'LVEF 41-49%: HFmrEF in ACC/AHA 2022; ESC 2026 calls it HFrEF (< 50%).' },
  { text: 'Symptomatic HF, LVEF 58%, E/e′ 16, NT-proBNP 480 pg/mL', bucket: 'pEF', why: 'LVEF ≥ 50% with evidence of raised filling pressure: HFpEF.' },
  { text: 'LVEF 28% two years ago, now 46% on GDMT', bucket: 'impEF', why: 'Previous ≤ 40%, now > 40% with a ≥ 10-point rise: HFimpEF; continue GDMT.' },
  { text: 'Symptomatic HF, LVEF exactly 40%', bucket: 'rEF', why: 'The HFrEF boundary is ≤ 40%, so 40% is HFrEF.' },
  { text: 'Symptomatic HF, LVEF 50%, raised NP and LAVI 38 mL/m²', bucket: 'pEF', why: 'HFpEF starts at 50% in both ACC/AHA and ESC.' },
  { text: 'LVEF 35% a year ago, now 39% on GDMT', bucket: 'rEF', why: 'Still ≤ 40%: HFrEF. HFimpEF needs a follow-up LVEF > 40%.' },
];
const NYHA_ITEMS: SortItem[] = [
  { text: 'Plays tennis; no dyspnea or fatigue with ordinary activity', bucket: 'I', why: 'No limitation of ordinary activity: NYHA I.' },
  { text: 'Short of breath walking up two flights of stairs, fine at rest and on the flat', bucket: 'II', why: 'Ordinary activity causes symptoms, slight limitation: NYHA II.' },
  { text: 'Breathless walking to the bathroom, comfortable sitting', bucket: 'III', why: 'Less than ordinary activity causes symptoms: NYHA III.' },
  { text: 'Dyspnea at rest in a chair; sleeps upright', bucket: 'IV', why: 'Symptoms at rest: NYHA IV.' },
  { text: 'Tires after one block of brisk walking, otherwise active', bucket: 'II', why: 'Slight limitation with ordinary activity: NYHA II.' },
  { text: 'Must stop while dressing to catch breath', bucket: 'III', why: 'Marked limitation with less than ordinary activity: NYHA III.' },
];

function HfStage() {
  const [mode, setMode] = useState<'stage' | 'ef' | 'nyha'>('stage');
  return (
    <div className="space-y-2">
      <Segmented label="Sort by" value={mode} onChange={setMode} options={[{ v: 'stage', l: 'ACC/AHA stage' }, { v: 'ef', l: 'LVEF class' }, { v: 'nyha', l: 'NYHA class' }]} />
      {mode === 'stage' && (
        <Sorter key="stage" id="hf-stage" title="Stage the patient" sub="Stages A-D describe the life course and never go backwards." src={['hf-udhf2026', 'hf-ccjm2023']}
          buckets={[{ id: 'A', label: 'A: at risk', hue: 150, hint: 'Risk factors only' }, { id: 'B', label: 'B: pre-HF', hue: 45, hint: 'Structure, function or biomarker' }, { id: 'C', label: 'C: symptomatic', hue: 20, hint: 'Current or past symptoms' }, { id: 'D', label: 'D: advanced', hue: 0, hint: 'Refractory despite GDMT' }]}
          items={STAGE_ITEMS} />
      )}
      {mode === 'ef' && (
        <Sorter key="ef" id="hf-stage" title="Classify by ejection fraction" sub="ACC/AHA 2022 classes; the feedback notes the ESC 2026 change." src={['hf-ccjm2023', 'hf-udhf2021', 'hf-esc2026']}
          buckets={[{ id: 'rEF', label: 'HFrEF', hue: 0, hint: '≤ 40%' }, { id: 'mrEF', label: 'HFmrEF', hue: 30, hint: '41-49%' }, { id: 'pEF', label: 'HFpEF', hue: 200, hint: '≥ 50%' }, { id: 'impEF', label: 'HFimpEF', hue: 150, hint: 'was ≤ 40%, now > 40%' }]}
          items={EF_ITEMS} />
      )}
      {mode === 'nyha' && (
        <Sorter key="nyha" id="hf-stage" title="Assign the NYHA class" sub="NYHA describes today’s symptoms and can improve or worsen." src={['hf-aha2022']}
          buckets={[{ id: 'I', label: 'NYHA I', hue: 150 }, { id: 'II', label: 'NYHA II', hue: 60 }, { id: 'III', label: 'NYHA III', hue: 30 }, { id: 'IV', label: 'NYHA IV', hue: 0 }]}
          items={NYHA_ITEMS} />
      )}
    </div>
  );
}

/* ───────────────────────── 2. bnp-interpreter */

type NpPreset = 'old' | 'young' | 'obese' | 'arni';
const NP_PRESETS: Record<NpPreset, { l: string; p: H.NpInput }> = {
  old: { l: 'ED, 82 y, NT-proBNP 1400', p: { kind: 'NT', value: 1400, age: 82, setting: 'acute', bmi: 26, egfr: 55, arni: false, af: false } },
  young: { l: 'ED, 44 y, NT-proBNP 620', p: { kind: 'NT', value: 620, age: 44, setting: 'acute', bmi: 24, egfr: 95, arni: false, af: false } },
  obese: { l: 'Clinic, BMI 41, NT-proBNP 95', p: { kind: 'NT', value: 95, age: 63, setting: 'chronic', bmi: 41, egfr: 80, arni: false, af: false } },
  arni: { l: 'On ARNI, BNP 520', p: { kind: 'BNP', value: 520, age: 68, setting: 'chronic', bmi: 28, egfr: 60, arni: true, af: false } },
};

function BnpInterpreter() {
  const [p, setP] = useState<H.NpInput>(NP_PRESETS.old.p);
  const [preset, setPreset] = useState<NpPreset | undefined>('old');
  const set = (k: Partial<H.NpInput>) => { setP({ ...p, ...k }); setPreset(undefined); };
  const r = H.npInterpret(p);
  const max = p.kind === 'NT' ? 4000 : 1200;
  const step = p.kind === 'NT' ? 25 : 5;
  const value = Math.min(p.value, max);
  const label = p.kind === 'NT' ? 'NT-proBNP' : 'BNP';
  const tone: Tone = p.arni && p.kind === 'BNP' ? 'warn' : r.zone === 'out' ? 'ok' : r.zone === 'grey' ? 'warn' : r.zone === 'in' ? 'stop' : 'info';
  const title = p.arni && p.kind === 'BNP' ? 'BNP is not reliable on sacubitril/valsartan' :
    r.zone === 'out' ? `Below the ${p.setting} rule-out cut-off: HF unlikely` :
      r.zone === 'grey' ? 'Grey zone: neither ruled in nor out' :
        r.zone === 'in' ? `Above the age-specific rule-in cut-off (${r.ruleInLabel}): acute HF likely` :
          p.setting === 'acute' ? 'Above the rule-out cut-off: compatible with acute HF' : 'Above the rule-out cut-off: image the heart';
  const next = r.zone === 'out' ? 'Look for another cause of dyspnea; a normal value does not exclude HFpEF in obesity.' :
    r.zone === 'grey' ? 'Echo, chest imaging and the clinical picture decide.' : 'Echocardiography to define phenotype and cause; NP never names the cause.';
  const bands: { from: number; to: number; c: string; l: string }[] = r.ruleIn === null
    ? [{ from: 0, to: r.ruleOut, c: GREEN, l: 'rule-out' }, { from: r.ruleOut, to: max, c: AMBER, l: p.setting === 'acute' ? 'HF possible' : 'image' }]
    : [{ from: 0, to: r.ruleOut, c: GREEN, l: 'rule-out' }, { from: r.ruleOut, to: Math.min(r.ruleIn, max), c: AMBER, l: 'grey zone' }, { from: Math.min(r.ruleIn, max), to: max, c: RED, l: 'rule-in' }];
  return (
    <Frame id="bnp-interpreter" title="Natriuretic peptide interpreter" sub="Enter a BNP or NT-proBNP with the setting and the patient; see the zone, the cut-off used and what moves the number." src={['hf-esc2021', 'hf-icon2018', 'hf-januzzi-acc', 'hf-hfa-np2019', 'hf-pieske2019']}>
      <Chips label="Preset" active={preset} items={Object.entries(NP_PRESETS).map(([v, x]) => ({ v: v as NpPreset, l: x.l }))} onPick={(v) => { setP(NP_PRESETS[v].p); setPreset(v); }} />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Segmented label="Assay" value={p.kind} onChange={(v) => set({ kind: v, value: v === 'NT' ? Math.min(4000, p.value * 4) : Math.min(1200, Math.round(p.value / 4)) })} options={[{ v: 'NT', l: 'NT-proBNP' }, { v: 'BNP', l: 'BNP' }]} />
            <Segmented label="Setting" value={p.setting} onChange={(v) => set({ setting: v })} options={[{ v: 'acute', l: 'Acute (ED)' }, { v: 'chronic', l: 'Chronic (clinic)' }]} />
          </div>
          <Slider label={label} value={value} min={0} max={max} step={step} unit=" pg/mL" onChange={(v) => set({ value: v })} />
          <Slider label="Age" value={p.age} min={18} max={95} unit=" y" onChange={(v) => set({ age: v })} />
          <Slider label="BMI" value={p.bmi} min={16} max={55} unit=" kg/m²" onChange={(v) => set({ bmi: v })} />
          <Slider label="eGFR" value={p.egfr} min={10} max={120} unit=" mL/min/1.73 m²" onChange={(v) => set({ egfr: v })} />
          <div className="grid gap-2 sm:grid-cols-2">
            <Toggle label="On sacubitril/valsartan" on={p.arni} onChange={(v) => set({ arni: v })} />
            <Toggle label="Atrial fibrillation" on={p.af} onChange={(v) => set({ af: v })} />
          </div>
        </div>
        <div className="min-w-0 space-y-3">
          <svg viewBox="0 0 360 96" className="h-auto w-full" role="img" aria-label={`${label} ${value} pg/mL on zone bar`}>
            {bands.map((b) => (
              <g key={b.l}>
                <rect x={10 + (b.from / max) * 340} y={30} width={Math.max(0, ((b.to - b.from) / max) * 340)} height={24} fill={b.c} opacity={0.3} />
                <text x={10 + ((b.from + b.to) / 2 / max) * 340} y={70} textAnchor="middle" fontSize={10} fill="currentColor" className="text-muted-foreground">{b.l}</text>
              </g>
            ))}
            {[r.ruleOut, ...(r.ruleIn !== null ? [r.ruleIn] : [])].filter((t) => t <= max).map((t) => (
              <g key={t}>
                <line x1={10 + (t / max) * 340} x2={10 + (t / max) * 340} y1={26} y2={58} stroke="currentColor" strokeDasharray="2 2" className="text-foreground" />
                <text x={10 + (t / max) * 340} y={88} textAnchor="middle" fontSize={9} fill="currentColor" className="text-foreground">{f0(t)}</text>
              </g>
            ))}
            <path d={`M${10 + (value / max) * 340},26 l-6,-10 h12 z`} fill={BLUE} />
            <text x={Math.min(330, Math.max(30, 10 + (value / max) * 340))} y={12} textAnchor="middle" fontSize={11} fontWeight={700} fill={BLUE}>{f0(value)}</text>
          </svg>
          <Verdict tone={tone} title={title}>
            <div>Cut-offs used: rule-out {f0(r.ruleOut)} pg/mL{r.ruleIn !== null ? `, rule-in ${f0(r.ruleIn)} pg/mL (${r.ruleInLabel})` : ''}{r.obese ? ' (halved for BMI ≥ 30)' : ''}.</div>
            <div className="mt-1">{next}</div>
          </Verdict>
          {r.notes.length > 0 && (
            <ul className="space-y-1 text-sm">
              {r.notes.map((n) => <li key={n} className="rounded-lg bg-muted/60 p-2">{n}</li>)}
            </ul>
          )}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 3. h2fpef: H2FPEF and HFA-PEFF side by side */

function H2fpef() {
  const [h, setH] = useState<H.H2Input>({ bmi: 33, meds2: true, af: false, pasp: 38, age: 69, ee: 11 });
  const [q, setQ] = useState({ septalE: 6, lateralE: 8, avgEe: 11, trv: 2.9, gls: 17, lavi: 33, male: false, lvmi: 98, rwt: 0.44, wall: 11, ntpro: 180 });
  const r = H.h2fpef(h);
  const pf = H.hfaPeff({ ...q, age: h.age, pasp: h.pasp, af: h.af });
  const bandTone: Tone = r.band === 'low' ? 'ok' : r.band === 'intermediate' ? 'warn' : 'stop';
  const pts: [number, number][] = Array.from({ length: 10 }, (_, s) => [s, Math.log10(H.h2fpefOddsVsZero(s))]);
  return (
    <Frame id="h2fpef" title="HFpEF probability: H2FPEF and HFA-PEFF" sub="Unexplained dyspnea with LVEF ≥ 50%: score both and see where they agree." src={['hf-reddy2018', 'hf-pieske2019']}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <h4 className="font-semibold">H2FPEF (Reddy 2018)</h4>
          <Slider label="BMI" value={h.bmi} min={18} max={50} step={0.5} unit=" kg/m²" onChange={(v) => setH({ ...h, bmi: v })} />
          <Slider label="Age" value={h.age} min={30} max={95} unit=" y" onChange={(v) => setH({ ...h, age: v })} />
          <Slider label="Echo PASP" value={h.pasp} min={15} max={70} unit=" mmHg" onChange={(v) => setH({ ...h, pasp: v })} />
          <Slider label="E/e′ (septal)" value={h.ee} min={4} max={25} step={0.5} onChange={(v) => setH({ ...h, ee: v })} />
          <div className="grid gap-2 sm:grid-cols-2">
            <Toggle label="≥ 2 antihypertensives" on={h.meds2} onChange={(v) => setH({ ...h, meds2: v })} />
            <Toggle label="Atrial fibrillation" on={h.af} onChange={(v) => setH({ ...h, af: v })} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <tbody>
                {r.items.map((it) => (
                  <tr key={it.key} className={cn('border-b last:border-0', it.on ? 'font-medium' : 'text-muted-foreground')}>
                    <td className="py-1 pr-2">{it.label}</td>
                    <td className="py-1 pr-2 text-xs">{it.rule}</td>
                    <td className="py-1 text-right tabular-nums">{it.on ? `+${it.pts}` : '0'}</td>
                  </tr>
                ))}
                <tr><td className="pt-1 font-semibold">Total</td><td /><td className="pt-1 text-right text-lg font-bold tabular-nums">{r.total} / 9</td></tr>
              </tbody>
            </table>
          </div>
          <Plot w={360} h={190} x={[0, 9]} y={[0, 3]} xTicks={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]} yTicks={[0, 1, 2, 3]} xLabel="H2FPEF score" yLabel="log10 odds vs score 0" title="Odds of HFpEF double with each point (OR 1.98)">
            {(sx, sy) => (
              <g>
                <rect x={sx(0)} y={sy(3)} width={sx(1.5) - sx(0)} height={sy(0) - sy(3)} fill={GREEN} opacity={0.1} />
                <rect x={sx(1.5)} y={sy(3)} width={sx(5.5) - sx(1.5)} height={sy(0) - sy(3)} fill={AMBER} opacity={0.1} />
                <rect x={sx(5.5)} y={sy(3)} width={sx(9) - sx(5.5)} height={sy(0) - sy(3)} fill={RED} opacity={0.1} />
                <path d={pathOf(pts, sx, sy)} fill="none" stroke={VIOLET} strokeWidth={2} />
                <circle cx={sx(r.total)} cy={sy(Math.log10(H.h2fpefOddsVsZero(r.total)))} r={6} fill={VIOLET} />
                <text x={sx(0.7)} y={sy(2.75)} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">low</text>
                <text x={sx(3.5)} y={sy(2.75)} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">intermediate</text>
                <text x={sx(7.25)} y={sy(2.75)} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">high</text>
              </g>
            )}
          </Plot>
          <Verdict tone={bandTone} title={`H2FPEF ${r.total}: ${r.band} probability`}>
            Odds {f0(H.h2fpefOddsVsZero(r.total))}× those at a score of 0. {r.band === 'low' ? 'Scores 0-1 effectively rule out HFpEF; look elsewhere.' : r.band === 'intermediate' ? 'Scores 2-5 need further testing: diastolic stress echo or invasive exercise hemodynamics.' : 'Scores 6-9 establish HFpEF with reasonable confidence.'}
          </Verdict>
        </div>
        <div className="min-w-0 space-y-3">
          <h4 className="font-semibold">HFA-PEFF step 2 (Pieske 2019)</h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <Slider label="Septal e′" value={q.septalE} min={2} max={14} step={0.5} unit=" cm/s" onChange={(v) => setQ({ ...q, septalE: v })} />
            <Slider label="Lateral e′" value={q.lateralE} min={3} max={18} step={0.5} unit=" cm/s" onChange={(v) => setQ({ ...q, lateralE: v })} />
            <Slider label="Average E/e′" value={q.avgEe} min={4} max={25} step={0.5} onChange={(v) => setQ({ ...q, avgEe: v })} />
            <Slider label="TR velocity" value={q.trv} min={1.5} max={4} step={0.1} unit=" m/s" onChange={(v) => setQ({ ...q, trv: v })} />
            <Slider label="GLS (absolute)" value={q.gls} min={8} max={24} step={0.5} unit=" %" onChange={(v) => setQ({ ...q, gls: v })} />
            <Slider label="LAVI" value={q.lavi} min={15} max={70} unit=" mL/m²" onChange={(v) => setQ({ ...q, lavi: v })} />
            <Slider label="LV mass index" value={q.lvmi} min={50} max={200} unit=" g/m²" onChange={(v) => setQ({ ...q, lvmi: v })} />
            <Slider label="Relative wall thickness" value={q.rwt} min={0.25} max={0.7} step={0.01} onChange={(v) => setQ({ ...q, rwt: v })} />
            <Slider label="LV wall thickness" value={q.wall} min={6} max={20} unit=" mm" onChange={(v) => setQ({ ...q, wall: v })} />
            <Slider label="NT-proBNP" value={q.ntpro} min={20} max={2000} step={10} unit=" pg/mL" onChange={(v) => setQ({ ...q, ntpro: v })} />
          </div>
          <Toggle label="Male (LV mass thresholds)" on={q.male} onChange={(v) => setQ({ ...q, male: v })} />
          <p className="text-xs text-muted-foreground">Age, PASP and AF are shared with the H2FPEF panel.</p>
          <div className="grid gap-2 sm:grid-cols-3" aria-live="polite">
            {pf.domains.map((d) => (
              <div key={d.name} className="rounded-xl border p-2">
                <div className="flex items-center justify-between"><span className="text-sm font-semibold">{d.name}</span><span className="text-lg font-bold tabular-nums">{d.pts}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full" style={{ width: `${(d.pts / 2) * 100}%`, background: d.pts === 2 ? RED : AMBER }} /></div>
                <ul className="mt-1 text-xs text-muted-foreground">{d.why.length ? d.why.map((w) => <li key={w}>{w}</li>) : <li>no criterion met</li>}</ul>
              </div>
            ))}
          </div>
          <Verdict tone={pf.verdict === 'hfpef' ? 'stop' : pf.verdict === 'intermediate' ? 'warn' : 'ok'} title={`HFA-PEFF ${pf.total} / 6: ${pf.verdict === 'hfpef' ? 'HFpEF diagnosed' : pf.verdict === 'intermediate' ? 'intermediate' : 'HFpEF unlikely'}`}>
            {pf.verdict === 'hfpef' ? '≥ 5 points: diagnostic. Next, find the cause (amyloid, HCM, valve, pericardial disease).' : pf.verdict === 'intermediate' ? '2-4 points: go to step 3 (F1): diastolic stress echo or invasive hemodynamics at rest and exercise.' : '≤ 1 point: HFpEF very unlikely; investigate other causes.'}
          </Verdict>
          {(r.band === 'high') !== (pf.verdict === 'hfpef') && (
            <p className="rounded-lg bg-muted/60 p-2 text-sm">The scores disagree: H2FPEF leans on comorbidities (obesity, AF), HFA-PEFF on echo and biomarkers. Disagreement is a reason for exercise testing, not a tie-breaker.</p>
          )}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 4. stevenson-profile */

const PROFILE_INFO: Record<H.Profile, { name: string; tone: Tone; tx: string }> = {
  A: { name: 'A: warm and dry', tone: 'ok', tx: 'Compensated. Optimize oral GDMT and look for precipitants.' },
  B: { name: 'B: warm and wet', tone: 'warn', tx: 'Congested, perfused (most admissions). IV loop diuretic at 1-2.5 × home dose; vasodilator if hypertensive; continue GDMT if BP allows.' },
  C: { name: 'C: cold and wet', tone: 'stop', tx: 'Congested and hypoperfused: highest risk. Diuresis plus support of perfusion (inotrope, vasopressor if hypotensive); stage with SCAI, consider invasive hemodynamics and a shock team.' },
  L: { name: 'L: cold and dry', tone: 'info', tx: 'Low output without congestion. Reassess volume (cautious fluid if underfilled), stop excess diuretic or negative inotropes, consider inotropes and advanced therapies.' },
};

function StevensonProfile() {
  const [on, setOn] = useState<Record<string, boolean>>({ orth: true, jvp: true, edema: true, cool: false });
  const [ci, setCi] = useState(1.9);
  const [pcwp, setPcwp] = useState(24);
  const r = H.stevenson(on);
  const info = PROFILE_INFO[r.profile];
  const wetSigns = H.EXAM_SIGNS.filter((s) => s.axis === 'wet');
  const coldSigns = H.EXAM_SIGNS.filter((s) => s.axis === 'cold');
  const cx = r.wet ? 190 + ((Math.min(r.wet, 6) - 1) / 5) * 110 : 95;
  const cy = r.cold ? 140 + ((Math.min(r.cold, 5) - 1) / 4) * 60 : 70;
  const fr = H.forrester(ci, pcwp);
  return (
    <Frame id="stevenson-profile" title="Warm or cold, wet or dry" sub="Tick the exam findings; the patient moves on Stevenson’s 2 × 2. Then place the invasive numbers on Forrester’s grid." src={['hf-nohria2003', 'hf-forrester1976', 'hf-scai2022']}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <div>
            <div className="mb-1 text-sm font-medium">Congestion ("wet")</div>
            <div className="grid gap-1.5 sm:grid-cols-2">{wetSigns.map((s) => <Check key={s.id} label={s.label} on={!!on[s.id]} onChange={(v) => setOn({ ...on, [s.id]: v })} />)}</div>
          </div>
          <div>
            <div className="mb-1 text-sm font-medium">Hypoperfusion ("cold")</div>
            <div className="grid gap-1.5 sm:grid-cols-2">{coldSigns.map((s) => <Check key={s.id} label={s.label} on={!!on[s.id]} onChange={(v) => setOn({ ...on, [s.id]: v })} />)}</div>
          </div>
          <Button variant="outline" onClick={() => setOn({})}><RotateCcw className="h-4 w-4" /> Clear</Button>
        </div>
        <div className="min-w-0 space-y-3">
          <svg viewBox="0 0 340 250" className="h-auto w-full" role="img" aria-label={`Stevenson profile ${info.name}`}>
            {([['A', 20, 20, GREEN], ['B', 170, 20, AMBER], ['L', 20, 120, BLUE], ['C', 170, 120, RED]] as const).map(([k, x, y, c]) => (
              <g key={k}>
                <rect x={x} y={y} width={150} height={100} fill={c} opacity={r.profile === k ? 0.28 : 0.08} stroke={c} strokeOpacity={0.5} />
                <text x={x + 75} y={y + 55} textAnchor="middle" fontSize={22} fontWeight={700} fill={c}>{k}</text>
              </g>
            ))}
            <text x={95} y={14} textAnchor="middle" fontSize={10} fill="currentColor" className="text-muted-foreground">dry</text>
            <text x={245} y={14} textAnchor="middle" fontSize={10} fill="currentColor" className="text-muted-foreground">wet</text>
            <text x={12} y={70} textAnchor="middle" fontSize={10} fill="currentColor" className="text-muted-foreground" transform="rotate(-90 12 70)">warm</text>
            <text x={12} y={170} textAnchor="middle" fontSize={10} fill="currentColor" className="text-muted-foreground" transform="rotate(-90 12 170)">cold</text>
            <text x={170} y={242} textAnchor="middle" fontSize={10} fill="currentColor" className="text-muted-foreground">{r.wet} congestion sign(s) · {r.cold} hypoperfusion sign(s)</text>
            <circle cx={cx} cy={cy} r={9} fill="currentColor" className="text-foreground" />
          </svg>
          <Verdict tone={info.tone} title={`Profile ${info.name}`}>{info.tx}</Verdict>
          <div className="rounded-xl border p-2">
            <div className="grid gap-2 sm:grid-cols-2">
              <Slider label="Cardiac index" value={ci} min={0.8} max={4.5} step={0.1} unit=" L/min/m²" onChange={setCi} />
              <Slider label="PCWP" value={pcwp} min={4} max={40} unit=" mmHg" onChange={setPcwp} />
            </div>
            <Plot w={360} h={210} x={[0, 40]} y={[0, 4.5]} xTicks={[0, 10, 15, 18, 30, 40]} yTicks={[0, 1, 2, 2.2, 3, 4]} xLabel="PCWP (mmHg)" yLabel="Cardiac index (L/min/m²)" title={`Forrester subset ${fr.subset}`}>
              {(sx, sy) => (
                <g>
                  <line x1={sx(18)} x2={sx(18)} y1={sy(0)} y2={sy(4.5)} stroke={RED} strokeDasharray="4 3" />
                  <line x1={sx(15)} x2={sx(15)} y1={sy(0)} y2={sy(4.5)} stroke={VIOLET} strokeDasharray="1 3" />
                  <line x1={sx(0)} x2={sx(40)} y1={sy(2.2)} y2={sy(2.2)} stroke={RED} strokeDasharray="4 3" />
                  <text x={sx(8)} y={sy(4.1)} fontSize={11} fontWeight={700} textAnchor="middle" fill={GREEN}>I</text>
                  <text x={sx(30)} y={sy(4.1)} fontSize={11} fontWeight={700} textAnchor="middle" fill={AMBER}>II</text>
                  <text x={sx(8)} y={sy(0.5)} fontSize={11} fontWeight={700} textAnchor="middle" fill={BLUE}>III</text>
                  <text x={sx(30)} y={sy(0.5)} fontSize={11} fontWeight={700} textAnchor="middle" fill={RED}>IV</text>
                  <circle cx={sx(pcwp)} cy={sy(ci)} r={6} fill="currentColor" className="text-foreground" />
                </g>
              )}
            </Plot>
            <p className="text-sm" aria-live="polite">Forrester {fr.subset}: {fr.lowFlow ? 'low flow (CI < 2.2)' : 'adequate flow'}, {fr.congested ? 'congested (PCWP > 18)' : 'not congested'}. Dotted violet line: SCAI uses PCWP &gt; 15 mmHg with CI &lt; 2.2 for stage C.</p>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 5. gdmt-builder (showpiece) */

type GPreset = 'new' | 'hyperk' | 'hypo' | 'ckd' | 'opt';
const BASE: H.GdmtPatient = {
  ef: 25, nyha: 2, sbp: 124, hr: 92, k: 4.3, egfr: 68, sinus: true, qrs: 110, lbbb: false, black: false, gdmtMonths: 0, daysPostMI: 999, ischemic: false, survival1y: true, recentWorsening: true,
  raas: { id: 'lisin', step: 1 }, bb: { id: '', step: -1 }, mra: { id: '', step: -1 }, sglt2: { id: '', step: -1 },
};
const G_PRESETS: Record<GPreset, { l: string; p: H.GdmtPatient }> = {
  new: { l: 'New HFrEF after discharge', p: BASE },
  hyperk: { l: 'Hyperkalemia (K 5.6)', p: { ...BASE, k: 5.6, egfr: 48, gdmtMonths: 2, raas: { id: 'arni', step: 1 }, bb: { id: 'meto', step: 2 }, mra: { id: 'spiro', step: 1 }, sglt2: { id: 'dapa', step: 0 } } },
  hypo: { l: 'Low BP (SBP 86)', p: { ...BASE, sbp: 86, hr: 78, gdmtMonths: 2, raas: { id: 'arni', step: 0 }, bb: { id: 'carv', step: 1 }, mra: { id: '', step: -1 }, sglt2: { id: '', step: -1 } } },
  ckd: { l: 'CKD (eGFR 24)', p: { ...BASE, egfr: 24, k: 4.9, gdmtMonths: 1, raas: { id: '', step: -1 }, bb: { id: 'biso', step: 1 } } },
  opt: { l: 'Optimized, LBBB 158 ms', p: { ...BASE, ef: 28, nyha: 2, hr: 74, sbp: 112, qrs: 158, lbbb: true, gdmtMonths: 4, recentWorsening: false, raas: { id: 'arni', step: 2 }, bb: { id: 'carv', step: 3 }, mra: { id: 'spiro', step: 1 }, sglt2: { id: 'empa', step: 0 } } },
};
const PILLAR_NAME: Record<H.Pillar, string> = { raas: 'ARNI / ACEi / ARB', bb: 'Beta-blocker', mra: 'MRA', sglt2: 'SGLT2 inhibitor' };
const PILLAR_HUE: Record<H.Pillar, number> = { raas: 215, bb: 265, mra: 175, sglt2: 25 };

function DrugPicker({ pillar, sel, onChange }: { pillar: H.Pillar; sel: { id: string; step: number }; onChange: (s: { id: string; step: number }) => void }) {
  const drugs = H.GDMT_DRUGS.filter((d) => d.pillar === pillar);
  const drug = H.drugById(sel.id);
  return (
    <div className="rounded-xl border p-2">
      <div className="mb-1 text-sm font-medium">{PILLAR_NAME[pillar]}</div>
      <select aria-label={`${PILLAR_NAME[pillar]} drug`} className="w-full rounded-lg border bg-background px-2 py-1 text-sm" value={sel.id}
        onChange={(e) => { const d = H.drugById(e.target.value); onChange({ id: e.target.value, step: d ? 0 : -1 }); }}>
        <option value="">None</option>
        {drugs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select>
      {drug && (
        <div className="mt-1 flex flex-wrap gap-1" role="radiogroup" aria-label={`${drug.name} current dose`}>
          {drug.steps.map((st, i) => (
            <button key={st} type="button" role="radio" aria-checked={sel.step === i} onClick={() => onChange({ id: drug.id, step: i })}
              className={cn('rounded-md border px-1.5 py-0.5 text-xs', sel.step === i ? 'border-primary bg-primary/15 font-semibold' : 'hover:bg-muted', i === drug.targetIdx && 'underline decoration-dotted')}>{st}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function PillarBar({ plan }: { plan: H.PillarPlan }) {
  const hue = PILLAR_HUE[plan.pillar];
  const steps = plan.drug ? plan.drug.steps : ['not started'];
  const toneMap: Record<H.FlagTone, Tone> = { ok: 'ok', warn: 'warn', stop: 'stop', info: 'info' };
  return (
    <div className="rounded-xl border p-2">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <span className="font-semibold" style={{ color: `hsl(${hue} 60% 50%)` }}>{PILLAR_NAME[plan.pillar]}</span>
        <span className="text-xs text-muted-foreground">{plan.drug ? `${plan.drug.name} ${plan.drug.freq}${plan.drug.note ? ` · ${plan.drug.note}` : ''}` : 'none'}</span>
      </div>
      <div className="mt-1 flex gap-0.5" aria-hidden>
        {steps.map((st, i) => (
          <div key={st} className="relative h-5 flex-1 rounded-sm text-center text-[10px] leading-5"
            style={{ background: plan.drug && i <= plan.step ? `hsl(${hue} 65% 50% / .75)` : `hsl(${hue} 40% 50% / .15)`, color: plan.drug && i <= plan.step ? 'white' : undefined, outline: plan.drug && i === plan.targetIdx ? `2px solid hsl(${hue} 70% 40%)` : undefined }}>
            {st}
          </div>
        ))}
      </div>
      <div className="mt-1 flex items-start gap-2 text-sm"><Badge tone={toneMap[plan.tone]}>{plan.tone === 'ok' ? 'next' : plan.tone === 'info' ? 'consider' : plan.tone === 'warn' ? 'caution' : 'blocked'}</Badge><span>{plan.next}</span></div>
      {plan.flags.length > 0 && <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground">{plan.flags.map((f) => <li key={f}>{f}</li>)}</ul>}
      <div className="mt-1 flex flex-wrap gap-2 text-[11px]">
        {H.PILLAR_TRIAL[plan.pillar].map((t) => (
          <span key={t.trial} className="flex items-center gap-1">
            <svg viewBox="0 0 60 8" className="h-2 w-14" aria-hidden><rect x={0} y={1} width={60} height={6} rx={3} fill="hsl(var(--muted))" /><rect x={0} y={1} width={60 * (1 - t.hr) / 0.5} height={6} rx={3} fill={`hsl(${hue} 65% 50%)`} /></svg>
            {t.trial} HR {t.hr.toFixed(2)} <span className="text-muted-foreground">({t.what})</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function GdmtBuilder() {
  const [p, setP] = useState<H.GdmtPatient>(BASE);
  const [preset, setPreset] = useState<GPreset | undefined>('new');
  const set = (k: Partial<H.GdmtPatient>) => { setP({ ...p, ...k }); setPreset(undefined); };
  const r = useMemo(() => H.gdmtPlan(p), [p]);
  const onBoard = r.plans.filter((x) => x.drug && x.step >= 0).length;
  const atTarget = r.plans.filter((x) => x.drug && x.step >= x.targetIdx).length;
  const clsTone = (c: H.DevClass): Tone => (c === '1' ? 'ok' : c === '2a' ? 'info' : c === '2b' ? 'warn' : c === 'wait' ? 'warn' : 'stop');
  return (
    <Frame id="gdmt-builder" title="GDMT builder for HFrEF" sub="Enter the patient and current doses. Each pillar shows start-to-target steps, the next move, what blocks it (with the number), the trial effect, add-on drugs and device eligibility." src={['hf-esc2021', 'hf-ccjm2023', 'hf-strong', 'hf-lbl-entresto', 'hf-lbl-dapa', 'hf-hrs2023', 'hf-acc-icd']}>
      <Chips label="Preset" active={preset} items={Object.entries(G_PRESETS).map(([v, x]) => ({ v: v as GPreset, l: x.l }))} onPick={(v) => { setP(G_PRESETS[v].p); setPreset(v); }} />
      <div className="mt-3 grid gap-4 xl:grid-cols-[1fr_1.3fr]">
        <div className="min-w-0 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Slider label="LVEF" value={p.ef} min={10} max={60} unit="%" onChange={(v) => set({ ef: v })} />
            <Slider label="NYHA class" value={p.nyha} min={1} max={4} onChange={(v) => set({ nyha: v })} />
            <Slider label="Systolic BP" value={p.sbp} min={70} max={170} unit=" mmHg" onChange={(v) => set({ sbp: v })} />
            <Slider label="Resting heart rate" value={p.hr} min={40} max={130} unit=" bpm" onChange={(v) => set({ hr: v })} />
            <Slider label="Potassium" value={p.k} min={3.0} max={6.5} step={0.1} unit=" mmol/L" onChange={(v) => set({ k: v })} />
            <Slider label="eGFR" value={p.egfr} min={10} max={110} unit=" mL/min/1.73 m²" onChange={(v) => set({ egfr: v })} />
            <Slider label="QRS duration" value={p.qrs} min={80} max={200} step={2} unit=" ms" onChange={(v) => set({ qrs: v })} />
            <Slider label="Months on GDMT" value={p.gdmtMonths} min={0} max={12} onChange={(v) => set({ gdmtMonths: v })} />
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Toggle label="Sinus rhythm" hint="Off = atrial fibrillation" on={p.sinus} onChange={(v) => set({ sinus: v })} />
            <Toggle label="LBBB morphology" on={p.lbbb} onChange={(v) => set({ lbbb: v })} />
            <Toggle label="Ischemic cardiomyopathy" on={p.ischemic} onChange={(v) => set({ ischemic: v, daysPostMI: v ? 60 : 999 })} />
            <Toggle label="Self-identifies as Black" hint="Only for H-ISDN, as A-HeFT enrolled" on={p.black} onChange={(v) => set({ black: v })} />
            <Toggle label="Recent worsening HF event" on={p.recentWorsening} onChange={(v) => set({ recentWorsening: v })} />
            <Toggle label="Expected survival > 1 year" on={p.survival1y} onChange={(v) => set({ survival1y: v })} />
          </div>
          {p.ischemic && <Slider label="Days since MI" value={Math.min(p.daysPostMI, 365)} min={0} max={365} step={5} unit=" d" onChange={(v) => set({ daysPostMI: v })} />}
          <div className="grid gap-2 sm:grid-cols-2">
            <DrugPicker pillar="raas" sel={p.raas} onChange={(s) => set({ raas: s })} />
            <DrugPicker pillar="bb" sel={p.bb} onChange={(s) => set({ bb: s })} />
            <DrugPicker pillar="mra" sel={p.mra} onChange={(s) => set({ mra: s })} />
            <DrugPicker pillar="sglt2" sel={p.sglt2} onChange={(s) => set({ sglt2: s })} />
          </div>
        </div>
        <div className="min-w-0 space-y-2" aria-live="polite">
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Pillars started" value={`${onBoard} / 4`} tone={onBoard === 4 ? GREEN : AMBER} />
            <Stat label="At target dose" value={`${atTarget} / 4`} tone={atTarget === 4 ? GREEN : AMBER} />
            <Stat label="LVEF class" value={p.ef <= 40 ? 'HFrEF' : p.ef < 50 ? 'HFmrEF' : 'HFpEF'} />
          </div>
          {p.ef > 40 && <Verdict tone="info" title="LVEF > 40%: this builder follows HFrEF trials">SGLT2i is the first step for HFmrEF/HFpEF; finerenone (label: LVEF ≥ 40%) and, if obese, GLP-1-based drugs follow. In HFimpEF continue the HFrEF regimen.</Verdict>}
          {r.plans.map((pl) => <PillarBar key={pl.pillar} plan={pl} />)}
          <div className="rounded-xl border p-2">
            <div className="mb-1 font-semibold">Add-on drugs</div>
            <ul className="space-y-1 text-sm">
              {r.addOns.map((a) => (
                <li key={a.name} className="flex items-start gap-2"><Badge tone={a.ok ? 'ok' : 'info'}>{a.ok ? 'eligible' : 'not now'}</Badge><span><b>{a.name}.</b> <span className="text-muted-foreground">{a.why}</span></span></li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border p-2">
            <div className="mb-1 font-semibold">Devices</div>
            <ul className="space-y-1 text-sm">
              {r.devices.map((d) => <li key={d.device} className="flex items-start gap-2"><Badge tone={clsTone(d.cls)}>{d.device} {d.cls === 'none' ? 'no' : d.cls === 'wait' ? 'wait' : `class ${d.cls}`}</Badge><span>{d.text}</span></li>)}
            </ul>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 6. diuretic-calc */

function DiureticCalc() {
  const [drug, setDrug] = useState<H.Loop>('furosemide');
  const [mg, setMg] = useState(80);
  const [naive, setNaive] = useState(false);
  const [mult, setMult] = useState<'1' | '2' | '2.5'>('2');
  const [na, setNa] = useState(42);
  const [uo, setUo] = useState(80);
  const maxMg = drug === 'bumetanide' ? 10 : drug === 'torsemide' ? 200 : 600;
  const stepMg = drug === 'bumetanide' ? 0.5 : drug === 'torsemide' ? 10 : 20;
  const dose = H.adhfDose({ naive, drug, mgPerDay: Math.min(mg, maxMg), mult: Number(mult) });
  const resp = H.diureticResponse(na, uo);
  const doubled = Math.min(dose.ivPerDay * 2, 600);
  const ladder: [number, number][] = [[0, dose.ivPerDay], [1, resp.adequate ? dose.ivPerDay : doubled], [2, resp.adequate ? dose.ivPerDay : doubled]];
  const fe = H.furosemideEq(drug, Math.min(mg, maxMg));
  return (
    <Frame id="diuretic-calc" title="Loop diuretic calculator for acute HF" sub="Convert the home loop dose, choose the IV multiple, then check natriuresis at 2 h and urine output at 6 h." src={['hf-dose', 'hf-advor', 'hf-advor-protocol', 'hf-decongest', 'hf-hfa-diuretic2019']}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Toggle label="Diuretic-naive" hint="No regular loop diuretic at home" on={naive} onChange={setNaive} />
          {!naive && (
            <>
              <Segmented label="Home loop diuretic" value={drug} onChange={(v) => { setDrug(v); setMg(v === 'bumetanide' ? 2 : v === 'torsemide' ? 40 : 80); }} options={[{ v: 'furosemide', l: 'Furosemide' }, { v: 'bumetanide', l: 'Bumetanide' }, { v: 'torsemide', l: 'Torsemide' }]} />
              <Slider label="Total oral dose per day" value={Math.min(mg, maxMg)} min={stepMg} max={maxMg} step={stepMg} unit=" mg" onChange={setMg} hint={`= ${f0(fe)} mg furosemide-equivalent (1 bumetanide = 40 furosemide = 20 torsemide)`} />
              <Segmented label="IV multiple of the home dose" value={mult} onChange={setMult} options={[{ v: '1', l: '1× (DOSE low)' }, { v: '2', l: '2× (ADVOR)' }, { v: '2.5', l: '2.5× (DOSE high)' }]} />
            </>
          )}
          <Slider label="Spot urine sodium at 2 h" value={na} min={10} max={150} unit=" mmol/L" onChange={setNa} hint="Target ≥ 50-70 mmol/L" />
          <Slider label="Urine output over the first 6 h" value={uo} min={0} max={400} step={10} unit=" mL/h" onChange={setUo} hint="Target ≥ 100-150 mL/h" />
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="IV furosemide per day" value={`${f0(dose.ivPerDay)} mg`} tone={BLUE} />
            <Stat label="Per dose (every 12 h)" value={naive ? '20-40 mg' : `${f0(dose.perDose)} mg`} />
          </div>
          <p className="text-sm">{dose.text}.</p>
          <Verdict tone={resp.adequate ? 'ok' : 'warn'} title={resp.adequate ? 'Adequate diuretic response' : 'Insufficient response'}>
            Urine Na {na} mmol/L ({resp.naOk ? 'met' : 'below 50'}); urine output {uo} mL/h ({resp.uoOk ? 'met' : 'below 100'}).{' '}
            {resp.adequate ? 'Repeat the same dose every 12 h until euvolemic, then switch to oral.' : `Double the loop dose (to about ${f0(doubled)} mg/day, ceiling about 400-600 mg/day) and recheck; if still short, add a thiazide (ESC IIa) or acetazolamide 500 mg IV daily for up to 3 days (ADVOR).`}
          </Verdict>
          <Plot w={360} h={170} x={[0, 2]} y={[0, 700]} xTicks={[0, 1, 2]} yTicks={[0, 200, 400, 600]} xLabel="Step: start · after 2-6 h check · day 2" yLabel="IV furosemide mg/day" title="Dose ladder">
            {(sx, sy) => (
              <g>
                <rect x={sx(0)} y={sy(600)} width={sx(2) - sx(0)} height={sy(400) - sy(600)} fill={RED} opacity={0.1} />
                <text x={sx(1)} y={sy(610)} fontSize={9} textAnchor="middle" fill="currentColor" className="text-muted-foreground">usual ceiling 400-600 mg/day</text>
                <path d={pathOf(ladder, sx, sy)} fill="none" stroke={BLUE} strokeWidth={2} />
                {ladder.map(([x, y]) => <circle key={x} cx={sx(x)} cy={sy(Math.min(y, 700))} r={4} fill={BLUE} />)}
              </g>
            )}
          </Plot>
          <ol className="list-decimal space-y-0.5 pl-5 text-sm">
            <li className={cn(!resp.adequate ? 'text-muted-foreground' : 'font-medium')}>Loop at 1-2.5 × home dose (20-40 mg IV if naive)</li>
            <li className={cn(!resp.adequate && 'font-medium')}>Double the loop dose if urine Na or output misses target</li>
            <li>Add a second diuretic: thiazide or acetazolamide</li>
            <li>Persistent resistance: reassess perfusion (cold-wet needs support), consider ultrafiltration (ESC) </li>
          </ol>
          <p className="text-xs text-muted-foreground">Oral furosemide bioavailability is 10-90% (bumetanide and torsemide 80-100%), so many count 40 mg oral as about 20 mg IV; DOSE and ADVOR set IV dose mg-for-mg from the oral home dose.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 7. device-check */

function DeviceCheck() {
  const [i, setI] = useState<H.DeviceInput>({ ef: 30, nyha: 2, qrs: 156, lbbb: true, sinus: true, gdmtMonths: 4, daysPostMI: 999, ischemic: false, survival1y: true });
  const [morph, setMorph] = useState<H.Morph>('LBBB');
  const set = (k: Partial<H.DeviceInput>) => setI({ ...i, ...k });
  const effMorph: H.Morph = i.qrs < 120 ? 'normal' : morph;
  const v = H.devices({ ...i, lbbb: effMorph === 'LBBB' });
  const clsTone = (c: H.DevClass): Tone => (c === '1' ? 'ok' : c === '2a' ? 'info' : c === '2b' ? 'warn' : c === 'wait' ? 'warn' : 'stop');
  const MORPH_TXT: Record<H.Morph, string> = {
    normal: 'QRS < 120 ms: narrow complex; CRT offers no benefit.',
    LBBB: 'LBBB: QRS ≥ 120 ms, broad notched or slurred R in I, aVL, V5, V6; QS or rS in V1; T waves opposite the QRS. The septum and lateral wall contract late: the substrate CRT fixes.',
    RBBB: 'RBBB: rsR′ in V1, wide slurred S in V6 and I. Lateral activation is not delayed, so biventricular pacing helps less.',
    IVCD: 'Nonspecific intraventricular conduction delay: wide QRS that fits neither pattern; treated as non-LBBB.',
  };
  return (
    <Frame id="device-check" title="ICD and CRT eligibility" sub="Set LVEF, symptoms, QRS width and morphology; read the class of recommendation and see the QRS in V1 and V6." src={['hf-hrs2023', 'hf-acc-icd', 'hf-aha2022']}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Slider label="LVEF on GDMT" value={i.ef} min={10} max={60} unit="%" onChange={(x) => set({ ef: x })} />
          <Slider label="NYHA class" value={i.nyha} min={1} max={4} onChange={(x) => set({ nyha: x })} />
          <Slider label="QRS duration" value={i.qrs} min={80} max={200} step={2} unit=" ms" onChange={(x) => set({ qrs: x })} />
          <Segmented label="QRS morphology" value={morph} onChange={setMorph} options={[{ v: 'LBBB', l: 'LBBB' }, { v: 'RBBB', l: 'RBBB' }, { v: 'IVCD', l: 'IVCD' }]} />
          <Slider label="Months of optimized GDMT" value={i.gdmtMonths} min={0} max={12} onChange={(x) => set({ gdmtMonths: x })} />
          <div className="grid gap-2 sm:grid-cols-2">
            <Toggle label="Sinus rhythm" hint="Off = atrial fibrillation" on={i.sinus} onChange={(x) => set({ sinus: x })} />
            <Toggle label="Ischemic etiology" on={i.ischemic} onChange={(x) => set({ ischemic: x, daysPostMI: x ? 30 : 999 })} />
            <Toggle label="Survival > 1 year expected" on={i.survival1y} onChange={(x) => set({ survival1y: x })} />
          </div>
          {i.ischemic && <Slider label="Days since MI" value={Math.min(i.daysPostMI, 365)} min={0} max={365} step={5} unit=" d" onChange={(x) => set({ daysPostMI: x })} />}
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          <EcgLeads title={`${effMorph} pattern, QRS ${i.qrs} ms, leads V1 and V6`} leads={[{ name: 'V1', pts: H.qrsWave(effMorph, 'V1', i.qrs) }, { name: 'V6', pts: H.qrsWave(effMorph, 'V6', i.qrs) }]} />
          <p className="text-sm text-muted-foreground">{MORPH_TXT[effMorph]}</p>
          {v.map((d) => (
            <Verdict key={d.device} tone={clsTone(d.cls)} title={`${d.device}: ${d.cls === 'none' ? 'no recommendation' : d.cls === 'wait' ? 'not yet' : `class ${d.cls}`}`}>{d.text}</Verdict>
          ))}
          <p className="text-xs text-muted-foreground">Class 1 = recommended; 2a = reasonable; 2b = may be considered; 3 = no benefit or harm. When biventricular CRT cannot be achieved, conduction-system pacing (His bundle or left bundle branch area) is a 2a alternative in LBBB ≥ 150 ms.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 8. hf-iron */

function HfIron() {
  const [ferr, setFerr] = useState(140);
  const [tsat, setTsat] = useState(15);
  const [hb, setHb] = useState(11.4);
  const [kg, setKg] = useState(76);
  const def = H.ironDeficient(ferr, tsat);
  const d = H.fcmDose(kg, hb);
  const fdi = H.fdiDose(kg);
  const rows: { hb: string; lo: [number, number]; hi: [number, number]; on: boolean }[] = [
    { hb: '< 10', lo: [1000, 500], hi: [1000, 1000], on: hb < 10 },
    { hb: '10-14', lo: [1000, 0], hi: [1000, 500], on: hb >= 10 && hb <= 14 },
    { hb: '> 14 to < 15', lo: [500, 0], hi: [500, 0], on: hb > 14 && hb < 15 },
  ];
  const heavy = kg >= 70;
  const cell = (v: [number, number]) => `${v[0]} mg · ${v[1] ? `${v[1]} mg` : 'none'}`;
  return (
    <Frame id="hf-iron" title="Iron deficiency in heart failure" sub="Define iron deficiency, then read the IV iron dose from the label table." src={['hf-esc2023', 'hf-lbl-fcm', 'hf-lbl-fdi']}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Slider label="Ferritin" value={ferr} min={5} max={600} step={5} unit=" ng/mL" onChange={setFerr} />
          <Slider label="Transferrin saturation" value={tsat} min={3} max={50} unit=" %" onChange={setTsat} />
          <Slider label="Hemoglobin" value={hb} min={7} max={16} step={0.1} unit=" g/dL" onChange={setHb} />
          <Slider label="Weight" value={kg} min={35} max={140} unit=" kg" onChange={setKg} />
          <Verdict tone={def ? 'warn' : 'ok'} title={def ? 'Iron deficient' : 'Not iron deficient by HF criteria'}>
            {ferr < 100 ? `Ferritin ${ferr} < 100 ng/mL.` : ferr < 300 ? `Ferritin ${ferr} is 100-299 ng/mL, so TSAT decides: ${tsat}% ${tsat < 20 ? '< 20%' : '≥ 20%'}.` : `Ferritin ${ferr} ≥ 300 ng/mL.`}{' '}
            {def ? 'IV iron is class I for symptoms and quality of life in symptomatic HFrEF/HFmrEF, and IIa (ferric carboxymaltose or derisomaltose) to reduce HF hospitalization. Anemia is not required.' : 'No IV iron indication on iron indices.'}
          </Verdict>
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="mb-1 text-left text-xs text-muted-foreground">Ferric carboxymaltose (US label, HF NYHA II/III): Day 1 · Week 6</caption>
              <thead><tr className="text-left"><th className="py-1 pr-2">Hb (g/dL)</th><th className={cn('py-1 pr-2', !heavy && 'text-primary')}>&lt; 70 kg</th><th className={cn('py-1', heavy && 'text-primary')}>≥ 70 kg</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.hb} className="border-t">
                    <td className="py-1 pr-2">{r.hb}</td>
                    <td className={cn('py-1 pr-2', r.on && !heavy && def && 'rounded bg-primary/15 font-semibold')}>{cell(r.lo)}</td>
                    <td className={cn('py-1', r.on && heavy && def && 'rounded bg-primary/15 font-semibold')}>{cell(r.hi)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {hb >= 15 ? (
            <Verdict tone="info" title="Hb ≥ 15 g/dL">The label has no data at this hemoglobin; ferric carboxymaltose is not dosed.</Verdict>
          ) : def ? (
            <div className="grid grid-cols-2 gap-2">
              <Stat label="FCM Day 1 + Week 6" value={`${d.day1 + d.week6} mg`} tone={TEAL} />
              <Stat label="Ferric derisomaltose (single)" value={`${fdi} mg`} tone={ORANGE} />
            </div>
          ) : null}
          <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
            <li>FCM maintenance: 500 mg at weeks 12, 24 and 36 if ferritin &lt; 100 or 100-300 ng/mL with TSAT &lt; 20%.</li>
            <li>FCM boxed warning (2026 label): symptomatic, prolonged hypophosphatemia; check phosphate with repeat doses.</li>
            <li>Ferric derisomaltose: 1000 mg if ≥ 50 kg, 20 mg/kg if &lt; 50 kg, over ≥ 20 min; the US label is for iron deficiency anemia, and ESC supports it in HF (IIa).</li>
            <li>Children (iron deficiency anemia, not HF): FCM 15 mg/kg × 2 doses ≥ 7 days apart if &lt; 50 kg.</li>
          </ul>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 9. scai-stage */

type SPreset = 'a' | 'b' | 'c' | 'd' | 'e';
const S_BASE: H.ScaiInput = { sbp: 104, map: 76, hr: 96, drop30: false, lactate: 1.2, uo: 60, cool: false, mentation: false, supports: 0, worsening: false, cpr: false, ph: 7.38, comaAfterArrest: false };
const S_PRESETS: Record<SPreset, { l: string; p: H.ScaiInput }> = {
  a: { l: 'Large anterior MI, stable', p: S_BASE },
  b: { l: 'Hypotensive, warm', p: { ...S_BASE, sbp: 86, map: 62, hr: 112 } },
  c: { l: 'Normotensive hypoperfusion', p: { ...S_BASE, sbp: 98, map: 70, hr: 108, lactate: 3.2, uo: 20, cool: true, supports: 1 } },
  d: { l: 'Failing two agents', p: { ...S_BASE, sbp: 82, map: 58, hr: 118, lactate: 5.4, uo: 10, cool: true, mentation: true, supports: 2, worsening: true, ph: 7.25 } },
  e: { l: 'Arrest, comatose', p: { ...S_BASE, sbp: 70, map: 50, hr: 130, lactate: 9.1, uo: 0, cool: true, mentation: true, supports: 3, worsening: true, cpr: true, ph: 7.08, comaAfterArrest: true } },
};
const STAGE_COLORS: Record<H.ScaiStage, string> = { A: 'hsl(150 60% 42%)', B: 'hsl(60 70% 45%)', C: 'hsl(38 92% 50%)', D: 'hsl(15 85% 52%)', E: 'hsl(0 72% 45%)' };
const STAGE_NAMES: Record<H.ScaiStage, string> = { A: 'At risk', B: 'Beginning', C: 'Classic', D: 'Deteriorating', E: 'Extremis' };
const STAGE_NEXT: Record<H.ScaiStage, string> = {
  A: 'Monitor closely; treat the cause (reperfuse the MI, treat the decompensation); watch lactate, urine output and mentation.',
  B: 'Restore pressure (cautious volume if underfilled, vasopressor if needed), find and fix the cause; reassess perfusion every hour.',
  C: 'Norepinephrine for MAP, add an inotrope for low output, invasive hemodynamics (strongly recommended), activate the shock team, revascularize the culprit.',
  D: 'Escalate: add or change agents, consider mechanical support by phenotype (Impella CP in STEMI shock had a mortality benefit), consider transfer to a hub.',
  E: 'Circulatory collapse: CPR/ACLS, consider emergency MCS or ECMO only within goals of care; discuss prognosis and palliative care.',
};

function ScaiStage() {
  const [p, setP] = useState<H.ScaiInput>(S_PRESETS.c.p);
  const [preset, setPreset] = useState<SPreset | undefined>('c');
  const set = (k: Partial<H.ScaiInput>) => { setP({ ...p, ...k }); setPreset(undefined); };
  const r = H.scaiStage(p);
  const order: H.ScaiStage[] = ['E', 'D', 'C', 'B', 'A'];
  return (
    <Frame id="scai-stage" title="SCAI SHOCK stage" sub="Enter the bedside and laboratory findings; the patient lights up on the SCAI pyramid with the reason for the stage and hospital mortality from the validation cohort." src={['hf-scai2022', 'hf-jentzer2019']}>
      <Chips label="Preset" active={preset} items={Object.entries(S_PRESETS).map(([v, x]) => ({ v: v as SPreset, l: x.l }))} onPick={(v) => { setP(S_PRESETS[v].p); setPreset(v); }} />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Slider label="Systolic BP" value={p.sbp} min={50} max={160} unit=" mmHg" onChange={(v) => set({ sbp: v })} />
            <Slider label="MAP" value={p.map} min={35} max={110} unit=" mmHg" onChange={(v) => set({ map: v })} />
            <Slider label="Heart rate" value={p.hr} min={40} max={170} unit=" bpm" onChange={(v) => set({ hr: v })} />
            <Slider label="Lactate" value={p.lactate} min={0.5} max={15} step={0.1} unit=" mmol/L" onChange={(v) => set({ lactate: v })} />
            <Slider label="Urine output" value={p.uo} min={0} max={150} step={5} unit=" mL/h" onChange={(v) => set({ uo: v })} />
            <Slider label="Arterial pH" value={p.ph} min={6.8} max={7.5} step={0.01} onChange={(v) => set({ ph: v })} />
            <Slider label="Vasoactive drugs + devices" value={p.supports} min={0} max={4} onChange={(v) => set({ supports: v })} />
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Toggle label="SBP fall > 30 mmHg" on={p.drop30} onChange={(v) => set({ drop30: v })} />
            <Toggle label="Cold, clammy or mottled" on={p.cool} onChange={(v) => set({ cool: v })} />
            <Toggle label="Acute confusion or obtundation" on={p.mentation} onChange={(v) => set({ mentation: v })} />
            <Toggle label="Worsening despite therapy" on={p.worsening} onChange={(v) => set({ worsening: v })} />
            <Toggle label="CPR or circulatory collapse" on={p.cpr} onChange={(v) => set({ cpr: v })} />
            <Toggle label="Comatose after cardiac arrest" hint="GCS < 9: A modifier" on={p.comaAfterArrest} onChange={(v) => set({ comaAfterArrest: v })} />
          </div>
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          <svg viewBox="0 0 360 250" className="h-auto w-full" role="img" aria-label={`SCAI pyramid, stage ${r.stage}`}>
            {order.map((s, k) => {
              const top = 10 + k * 46;
              const half = (w: number) => 30 + w * 70;
              const wTop = half(k);
              const wBot = half(k + 1);
              const pts = `${180 - wTop / 1.05},${top} ${180 + wTop / 1.05},${top} ${180 + wBot / 1.05},${top + 44} ${180 - wBot / 1.05},${top + 44}`;
              const on = r.stage === s;
              return (
                <g key={s}>
                  <polygon points={pts} fill={STAGE_COLORS[s]} opacity={on ? 0.85 : 0.2} stroke={STAGE_COLORS[s]} />
                  <text x={180} y={top + 20} textAnchor="middle" fontSize={13} fontWeight={700} fill={on ? 'white' : 'currentColor'} className={on ? '' : 'text-foreground'}>{s}{on && r.modifier ? ' + A' : ''}</text>
                  <text x={180} y={top + 35} textAnchor="middle" fontSize={10} fill={on ? 'white' : 'currentColor'} className={on ? '' : 'text-muted-foreground'}>{STAGE_NAMES[s]} · {H.SCAI_MORTALITY[s].toFixed(1)}%</text>
                </g>
              );
            })}
          </svg>
          <Verdict tone={r.stage === 'A' ? 'ok' : r.stage === 'B' ? 'info' : r.stage === 'C' ? 'warn' : 'stop'} title={`Stage ${r.stage}${r.modifier ? ' with the A (arrest) modifier' : ''}: ${STAGE_NAMES[r.stage]}`}>
            <ul className="list-disc pl-5">{r.why.map((w) => <li key={w}>{w}</li>)}</ul>
            <div className="mt-1">Hospital mortality in the Mayo CICU cohort: {r.mortality.toFixed(1)}% (unadjusted){r.modifier ? '; arrest raised risk at every stage (adjusted OR 3.99)' : ''}.</div>
            <div className="mt-1"><b>Next:</b> {STAGE_NEXT[r.stage]}</div>
          </Verdict>
          <p className="text-xs text-muted-foreground">Stage changes as the patient responds or worsens; age, phenotype (LV, RV, biventricular) and arrest with anoxic injury modify risk within each stage (SCAI 3-axis model).</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 10. cpo-papi */

type HPreset = 'lv' | 'rv' | 'bi' | 'vaso';
const HEMO_PRESETS: Record<HPreset, { l: string; p: { sbp: number; dbp: number; co: number; rap: number; pcwp: number; pasp: number; padp: number; cm: number; kg: number } }> = {
  lv: { l: 'Anterior MI, LV shock', p: { sbp: 84, dbp: 58, co: 3.2, rap: 9, pcwp: 28, pasp: 48, padp: 30, cm: 175, kg: 82 } },
  rv: { l: 'Inferior MI, RV shock', p: { sbp: 80, dbp: 52, co: 3.0, rap: 18, pcwp: 12, pasp: 26, padp: 16, cm: 165, kg: 70 } },
  bi: { l: 'Biventricular', p: { sbp: 78, dbp: 54, co: 2.6, rap: 19, pcwp: 30, pasp: 44, padp: 32, cm: 178, kg: 90 } },
  vaso: { l: 'Vasodilatory component', p: { sbp: 82, dbp: 44, co: 6.4, rap: 8, pcwp: 14, pasp: 30, padp: 14, cm: 170, kg: 75 } },
};

function CpoPapi() {
  const [p, setP] = useState(HEMO_PRESETS.lv.p);
  const [preset, setPreset] = useState<HPreset | undefined>('lv');
  const set = (k: Partial<typeof p>) => { setP({ ...p, ...k }); setPreset(undefined); };
  const padp = Math.min(p.padp, p.pasp - 1);
  const r = H.hemo({ ...p, padp });
  return (
    <Frame id="cpo-papi" title="Shock hemodynamics: CI, CPO, PAPi, SVR" sub="Enter the pulmonary artery catheter numbers; the calculator derives the indices, the failing ventricle and places the patient on the CI-PCWP grid." src={['hf-fincke2004', 'hf-korabathina2012', 'hf-scai2022']}>
      <Chips label="Preset" active={preset} items={Object.entries(HEMO_PRESETS).map(([v, x]) => ({ v: v as HPreset, l: x.l }))} onPick={(v) => { setP(HEMO_PRESETS[v].p); setPreset(v); }} />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 grid gap-3 sm:grid-cols-2">
          <Slider label="Systolic BP" value={p.sbp} min={50} max={160} unit=" mmHg" onChange={(v) => set({ sbp: Math.max(v, p.dbp + 5) })} />
          <Slider label="Diastolic BP" value={p.dbp} min={25} max={100} unit=" mmHg" onChange={(v) => set({ dbp: Math.min(v, p.sbp - 5) })} />
          <Slider label="Cardiac output" value={p.co} min={1} max={9} step={0.1} unit=" L/min" onChange={(v) => set({ co: v })} />
          <Slider label="Right atrial pressure" value={p.rap} min={1} max={30} unit=" mmHg" onChange={(v) => set({ rap: v })} />
          <Slider label="PCWP" value={p.pcwp} min={3} max={40} unit=" mmHg" onChange={(v) => set({ pcwp: v })} />
          <Slider label="PA systolic" value={p.pasp} min={12} max={80} unit=" mmHg" onChange={(v) => set({ pasp: Math.max(v, p.padp + 1) })} />
          <Slider label="PA diastolic" value={padp} min={4} max={50} unit=" mmHg" onChange={(v) => set({ padp: Math.min(v, p.pasp - 1) })} />
          <Slider label="Height" value={p.cm} min={120} max={210} unit=" cm" onChange={(v) => set({ cm: v })} />
          <Slider label="Weight" value={p.kg} min={30} max={180} unit=" kg" onChange={(v) => set({ kg: v })} />
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Stat label="MAP" value={`${f0(r.map)} mmHg`} />
            <Stat label="Cardiac index" value={`${f2(r.ci)} L/min/m²`} tone={r.ci < 2.2 ? RED : GREEN} />
            <Stat label="CPO = MAP×CO/451" value={`${f2(r.cpo)} W`} tone={r.cpo < 0.6 ? RED : GREEN} />
            <Stat label="PAPi" value={f2(r.papi)} tone={r.papi <= 0.9 ? RED : GREEN} />
            <Stat label="RA/PCWP" value={f2(r.raPcwp)} tone={r.raPcwp > 0.8 ? AMBER : undefined} />
            <Stat label="SVR" value={`${f0(r.svr)} dyn·s·cm⁻⁵`} tone={r.svr < 800 ? AMBER : undefined} />
          </div>
          <Plot w={360} h={220} x={[0, 40]} y={[0, 5]} xTicks={[0, 10, 15, 20, 30, 40]} yTicks={[0, 1, 2, 2.2, 3, 4, 5]} xLabel="PCWP (mmHg)" yLabel="CI (L/min/m²)" title="Patient on the CI-PCWP grid">
            {(sx, sy) => (
              <g>
                <rect x={sx(15)} y={sy(2.2)} width={sx(40) - sx(15)} height={sy(0) - sy(2.2)} fill={RED} opacity={0.12} />
                <line x1={sx(15)} x2={sx(15)} y1={sy(0)} y2={sy(5)} stroke={RED} strokeDasharray="4 3" />
                <line x1={sx(0)} x2={sx(40)} y1={sy(2.2)} y2={sy(2.2)} stroke={RED} strokeDasharray="4 3" />
                <text x={sx(28)} y={sy(0.6)} fontSize={10} textAnchor="middle" fill={RED}>CI &lt; 2.2, PCWP &gt; 15</text>
                <circle cx={sx(Math.min(40, p.pcwp))} cy={sy(Math.min(5, r.ci))} r={7} fill={BLUE} />
              </g>
            )}
          </Plot>
          <Verdict tone={r.ci < 2.2 ? 'stop' : r.svr < 800 ? 'warn' : 'ok'} title={r.phenotype}>
            <ul className="list-disc pl-5">
              <li>CPO {f2(r.cpo)} W = {f0(r.map)} × {f1(p.co)} / 451{r.cpo < 0.6 ? ': low power; CPO was the strongest hemodynamic predictor of death in the SHOCK registry' : ''}.</li>
              <li>PAPi ({p.pasp} − {padp}) / {p.rap} = {f2(r.papi)}{r.papi <= 0.9 ? ': ≤ 0.9, the inferior-MI cut-off for severe RV dysfunction' : ''}.</li>
              <li>RA/PCWP {f2(r.raPcwp)}{r.raPcwp > 0.8 ? ': RAP near or above PCWP points to the RV (severe RV dysfunction averaged 0.81)' : ''}.</li>
              <li>SVR {f0(r.svr)} dyn·s·cm⁻⁵{r.svr < 800 ? ': low; a vasodilatory process adds to or replaces pump failure' : r.svr > 1400 ? ': high; compensatory vasoconstriction of pump failure' : ''}.</li>
            </ul>
          </Verdict>
          <p className="text-xs text-muted-foreground">CPO &lt; 0.6 W and SVR bands (800, 1400) are teaching thresholds; SCAI stage C uses CI &lt; 2.2 L/min/m² and PCWP &gt; 15 mmHg.</p>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 11. pressor-sim */

const RECEPTOR_LABEL: { k: keyof H.Receptors; l: string; c: string }[] = [
  { k: 'a1', l: 'α1 (vasoconstriction)', c: RED },
  { k: 'b1', l: 'β1 (inotropy, chronotropy)', c: BLUE },
  { k: 'b2', l: 'β2 (vasodilation)', c: TEAL },
  { k: 'd', l: 'D1 (renal, splanchnic)', c: VIOLET },
  { k: 'pde3', l: 'PDE3 inhibition (inodilation)', c: ORANGE },
  { k: 'v1', l: 'V1 (vasoconstriction)', c: 'hsl(330 65% 50%)' },
];
const AGENT_NOTE: Record<H.Agent, string> = {
  norepinephrine: 'First-line vasopressor in cardiogenic shock (SOAP II: fewer arrhythmias than dopamine; lower death in the cardiogenic subgroup).',
  epinephrine: 'OptimaCC: same CI as norepinephrine but more refractory shock (37% vs 7%), tachycardia and lactic acidosis. Reserve for refractory states or arrest.',
  dobutamine: 'Inotrope for low output once MAP is adequate; can drop SVR and BP, raise HR and ectopy.',
  milrinone: 'Inodilator, not β-receptor dependent (works on beta-blockers); vasodilates and can drop BP; renally cleared: lower the rate by creatinine clearance.',
  dopamine: 'SOAP II: more arrhythmias (24.1% vs 12.4%) and more deaths in cardiogenic shock than norepinephrine; avoid as first line.',
  vasopressin: 'Pure vasoconstrictor with no inotropy; useful when catecholamines cause tachyarrhythmia or for vasodilatory shock.',
};

function Arrow({ v }: { v: number }) {
  const map: Record<number, string> = { [-2]: '↓↓', [-1]: '↓', 0: '↔', 1: '↑', 2: '↑↑' };
  const color = v > 0 ? RED : v < 0 ? BLUE : undefined;
  return <span className="text-xl font-bold" style={{ color }}>{map[v] ?? '↔'}</span>;
}

function PressorSim() {
  const [agent, setAgent] = useState<H.Agent>('norepinephrine');
  const [dose, setDose] = useState(H.AGENTS.norepinephrine.def);
  const [crcl, setCrcl] = useState(80);
  const info = H.AGENTS[agent];
  const d = Math.min(info.max, Math.max(info.min, dose));
  const rec = H.receptorProfile(agent, d);
  const eff = H.effects(rec);
  const cap = agent === 'milrinone' ? H.milrinoneRenal(crcl) : null;
  const fmt = (x: number) => (info.step < 0.1 ? x.toFixed(3).replace(/0+$/, '').replace(/\.$/, '') : info.step < 1 ? x.toFixed(1) : String(Math.round(x)));
  return (
    <Frame id="pressor-sim" title="Vasopressors and inotropes" sub="Pick a drug and dose: see which receptors it hits and which way heart rate, SVR, cardiac output and myocardial oxygen demand move." src={['hf-lbl-norepi', 'hf-lbl-epi', 'hf-lbl-dobutamine', 'hf-lbl-milrinone', 'hf-lbl-vasopressin', 'hf-soap2', 'hf-optimacc']}>
      <Segmented label="Agent" value={agent} onChange={(v) => { setAgent(v); setDose(H.AGENTS[v].def); }} options={(Object.keys(H.AGENTS) as H.Agent[]).map((a) => ({ v: a, l: H.AGENTS[a].name }))} />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Slider label={`${info.name} dose`} value={d} min={info.min} max={info.max} step={info.step} unit={` ${info.unit}`} onChange={setDose} hint={info.range} />
          {agent === 'milrinone' && (
            <>
              <Slider label="Creatinine clearance" value={crcl} min={5} max={120} step={5} unit=" mL/min" onChange={setCrcl} />
              <Verdict tone={cap !== null && d > cap ? 'stop' : 'info'} title={cap === null ? 'No renal cap above CrCl 50 mL/min' : `Label rate at this CrCl: ${cap} mcg/kg/min`}>
                {cap !== null && d > cap ? `The chosen ${fmt(d)} mcg/kg/min exceeds the renal rate; milrinone accumulates and causes hypotension and arrhythmia.` : 'Label table: CrCl 50 → 0.43, 40 → 0.38, 30 → 0.33, 20 → 0.28, 10 → 0.23, 5 → 0.20 mcg/kg/min.'}
              </Verdict>
            </>
          )}
          <div className="space-y-1.5">
            {RECEPTOR_LABEL.map((x) => (
              <div key={x.k} className="flex items-center gap-2 text-sm">
                <span className="w-44 shrink-0 text-xs sm:text-sm">{x.l}</span>
                <div className="h-3 flex-1 rounded-full bg-muted"><div className="h-3 rounded-full transition-all" style={{ width: `${(rec[x.k] / 3) * 100}%`, background: x.c }} /></div>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Bars are a teaching schematic of relative receptor activity, not measured pharmacology.</p>
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {([['Heart rate', eff.hr], ['SVR', eff.svr], ['Cardiac output', eff.co], ['MVO₂', eff.mvo2]] as const).map(([l, v]) => (
              <div key={l} className="rounded-xl bg-muted/60 p-2 text-center"><div className="text-xs text-muted-foreground">{l}</div><Arrow v={v} /></div>
            ))}
          </div>
          <Verdict tone={agent === 'dopamine' || agent === 'epinephrine' ? 'warn' : 'info'} title={`${info.name}: ${info.range}`}>{AGENT_NOTE[agent]}</Verdict>
          {agent === 'norepinephrine' && <p className="text-xs text-muted-foreground">Extravasation: infiltrate phentolamine 5-10 mg in 10-15 mL saline. The label doses in mcg/min; weight-based dosing is common practice.</p>}
          {agent === 'dopamine' && <p className="text-xs text-muted-foreground">Dose bands (D1 2-5, β1 5-10, α1 &gt; 10 mcg/kg/min) are classic teaching; SOAP II capped dopamine at 20 mcg/kg/min.</p>}
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── 12. mcs-compare */

type Dev = 'iabp' | 'impella' | 'ecmo' | 'tandem';
const DEVICES: Record<Dev, { name: string; how: string; support: number; afterload: string; evidence: string; harms: string; src: string[] }> = {
  iabp: { name: 'Intra-aortic balloon pump', how: 'Balloon in the descending aorta inflates in diastole (raises coronary perfusion) and deflates before systole (lowers afterload). Needs some native function and a stable rhythm.', support: 1, afterload: 'Lowers LV afterload', evidence: 'IABP-SHOCK II (600 AMI-shock patients): 30-day death 39.7% vs 41.3% (RR 0.96), no difference in lactate, catecholamines or renal function.', harms: 'Limb ischemia, bleeding, stroke (rates similar to control in IABP-SHOCK II).', src: ['hf-iabpshock2'] },
  impella: { name: 'Microaxial flow pump (Impella CP)', how: 'Catheter across the aortic valve pulls blood from the LV and ejects it into the ascending aorta: unloads the LV directly.', support: 2, afterload: 'Unloads LV (lowers LV volume and pressure)', evidence: 'DanGer Shock (360 STEMI-shock patients): 180-day death 45.8% vs 58.5% (HR 0.74).', harms: 'Composite of severe bleeding, limb ischemia, hemolysis, device failure or worsening AR 24.0% vs 6.2%; renal replacement therapy 41.9% vs 26.7%.', src: ['hf-danger'] },
  ecmo: { name: 'Venoarterial ECMO', how: 'Drains venous blood (femoral vein), oxygenates it and returns it retrograde into the femoral artery: full cardiopulmonary support for both ventricles and the lungs.', support: 3, afterload: 'Raises LV afterload (retrograde flow); the LV may need venting', evidence: 'ECLS-SHOCK (417 AMI-shock patients analyzed): 30-day death 47.8% vs 49.0% (RR 0.98).', harms: 'Moderate or severe bleeding 23.4% vs 9.6%; peripheral vascular complications 11.0% vs 3.8%.', src: ['hf-eclsshock'] },
  tandem: { name: 'TandemHeart (left atrial to femoral artery)', how: 'Transseptal cannula drains oxygenated left atrial blood; an external pump returns it to the femoral artery, bypassing the LV.', support: 2, afterload: 'Unloads LV preload; raises aortic pressure', evidence: 'No outcome RCT was read for this app; use is limited to experienced centers.', harms: 'Requires transseptal puncture; vascular and bleeding complications.', src: ['hf-scai2022'] },
};

function DeviceSchematic({ dev }: { dev: Dev }) {
  const c = dev === 'iabp' ? BLUE : dev === 'impella' ? VIOLET : dev === 'ecmo' ? RED : ORANGE;
  return (
    <svg viewBox="0 0 320 260" className="h-auto w-full" role="img" aria-label={`${DEVICES[dev].name} schematic`}>
      <g className="text-muted-foreground" fill="none" stroke="currentColor" strokeWidth={2}>
        <path d="M120,70 C80,80 70,150 110,190 C140,215 190,215 210,180 C235,140 220,85 180,72 Z" />
        <path d="M150,70 C150,40 175,25 205,30 C235,35 245,60 245,90 L245,240" />
        <path d="M120,70 L105,30" />
        <line x1={150} y1={135} x2={190} y2={110} strokeDasharray="3 3" />
      </g>
      <g fontSize={10} fill="currentColor" className="text-muted-foreground">
        <text x={95} y={140}>RV</text><text x={175} y={160}>LV</text><text x={168} y={92}>LA</text><text x={250} y={160}>descending aorta</text><text x={60} y={30}>SVC/RA</text>
      </g>
      {dev === 'iabp' && <g><rect x={239} y={110} width={12} height={70} rx={6} fill={c} opacity={0.7} /><line x1={245} y1={180} x2={245} y2={250} stroke={c} strokeWidth={2} /><text x={150} y={250} fontSize={10} fill={c}>balloon: inflates in diastole</text></g>}
      {dev === 'impella' && <g><path d="M180,170 C185,120 175,70 190,40" stroke={c} strokeWidth={5} fill="none" /><circle cx={180} cy={170} r={5} fill={c} /><path d="M190,40 l-8,4 M190,40 l2,9" stroke={c} strokeWidth={2} /><text x={30} y={250} fontSize={10} fill={c}>inlet in LV → outlet in ascending aorta</text></g>}
      {dev === 'ecmo' && <g><path d="M60,240 L60,200 C60,180 100,170 110,190" stroke={BLUE} strokeWidth={3} fill="none" /><rect x={20} y={205} width={44} height={26} rx={5} fill={c} opacity={0.6} /><text x={22} y={222} fontSize={9} fill="white">pump+O₂</text><path d="M64,218 L235,240 L245,230" stroke={c} strokeWidth={3} fill="none" /><text x={80} y={200} fontSize={10} fill={c}>vein → oxygenator → artery (retrograde)</text></g>}
      {dev === 'tandem' && <g><path d="M170,95 C140,120 110,200 60,230" stroke={c} strokeWidth={3} fill="none" /><rect x={20} y={222} width={40} height={22} rx={5} fill={c} opacity={0.6} /><path d="M60,240 L240,245" stroke={c} strokeWidth={3} fill="none" /><text x={70} y={210} fontSize={10} fill={c}>LA (transseptal) → pump → femoral artery</text></g>}
    </svg>
  );
}

function McsCompare() {
  const [dev, setDev] = useState<Dev>('impella');
  const d = DEVICES[dev];
  return (
    <Frame id="mcs-compare" title="Mechanical circulatory support compared" sub="Tap a device: see where it sits, what it does to the LV, and what the randomized trials in infarct-related shock found." src={['hf-iabpshock2', 'hf-danger', 'hf-eclsshock', 'hf-scai2022']}>
      <Segmented label="Device" value={dev} onChange={setDev} options={[{ v: 'iabp', l: 'IABP' }, { v: 'impella', l: 'Impella CP' }, { v: 'ecmo', l: 'VA-ECMO' }, { v: 'tandem', l: 'TandemHeart' }]} />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 rounded-xl border p-2"><DeviceSchematic dev={dev} /></div>
        <div className="min-w-0 space-y-2" aria-live="polite">
          <h4 className="font-semibold">{d.name}</h4>
          <p className="text-sm">{d.how}</p>
          <div className="flex items-center gap-2 text-sm"><span className="text-muted-foreground">Support level</span>{[1, 2, 3].map((k) => <span key={k} className={cn('h-3 w-8 rounded-full', k <= d.support ? 'bg-primary' : 'bg-muted')} />)}<span className="text-xs text-muted-foreground">(relative)</span></div>
          <p className="text-sm"><b>LV effect:</b> {d.afterload}</p>
          <Verdict tone={dev === 'impella' ? 'ok' : dev === 'tandem' ? 'info' : 'warn'} title="Randomized evidence">{d.evidence} <Cite ids={d.src} /></Verdict>
          <p className="text-sm"><b>Harms:</b> {d.harms}</p>
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1 pr-2">Device</th><th className="py-1 pr-2">Support</th><th className="py-1 pr-2">LV effect</th><th className="py-1">Mortality in RCT</th></tr></thead>
          <tbody>
            {(Object.keys(DEVICES) as Dev[]).map((k) => (
              <tr key={k} className={cn('border-t', k === dev && 'bg-primary/5')}>
                <td className="py-1 pr-2 font-medium">{DEVICES[k].name}</td>
                <td className="py-1 pr-2">{'●'.repeat(DEVICES[k].support)}</td>
                <td className="py-1 pr-2">{DEVICES[k].afterload}</td>
                <td className="py-1">{k === 'iabp' ? 'No benefit (RR 0.96)' : k === 'impella' ? 'Lower (HR 0.74), more harms' : k === 'ecmo' ? 'No benefit (RR 0.98)' : 'No RCT read'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Frame>
  );
}

/* ───────────────────────── registry */

export const TOOLS_HF: Record<string, () => ReactElement> = {
  'hf-stage': () => <HfStage />,
  'bnp-interpreter': () => <BnpInterpreter />,
  'h2fpef': () => <H2fpef />,
  'stevenson-profile': () => <StevensonProfile />,
  'gdmt-builder': () => <GdmtBuilder />,
  'diuretic-calc': () => <DiureticCalc />,
  'device-check': () => <DeviceCheck />,
  'hf-iron': () => <HfIron />,
  'scai-stage': () => <ScaiStage />,
  'cpo-papi': () => <CpoPapi />,
  'pressor-sim': () => <PressorSim />,
  'mcs-compare': () => <McsCompare />,
};
