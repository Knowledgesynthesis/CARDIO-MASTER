/* eslint-disable react-refresh/only-export-components */
import { useId, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { Frame, Stat } from './Frame';
import { Tree, type TreeNode } from './Kit';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Plot } from '@/components/ui/Plot';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as V from '@/lib/clinical/vte';

/* ───────────────────────── shared bits */
const BLUE = 'hsl(215 75% 55%)';
const RED = 'hsl(0 70% 52%)';
const GREEN = 'hsl(150 60% 40%)';
const AMBER = 'hsl(38 92% 50%)';
const VIOLET = 'hsl(265 60% 58%)';
const GRAY = 'hsl(220 10% 55%)';
const TEAL = 'hsl(175 70% 40%)';

function Chips<K extends string>({ items, onPick, label }: { items: { v: K; l: string }[]; onPick: (v: K) => void; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="text-xs text-muted-foreground">{label}:</span>
      {items.map((p) => (
        <button key={p.v} type="button" onClick={() => onPick(p.v)} className="rounded-full border px-2.5 py-1 text-xs font-medium transition hover:border-primary hover:bg-primary/5">
          {p.l}
        </button>
      ))}
    </div>
  );
}

/** A tappable score item that shows its points. */
function Item({ label, pts, on, onChange }: { label: string; pts: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className={cn('flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition', on ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>
      <span className="min-w-0">{label}</span>
      <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums', on ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>{pts}</span>
    </button>
  );
}

/** Horizontal score line with threshold ticks and the current score. */
function ScoreLine({ min, max, value, marks, color, label }: { min: number; max: number; value: number; marks: { at: number; text: string }[]; color: string; label: string }) {
  const w = 340, pad = 14;
  const sx = (v: number) => pad + ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * (w - 2 * pad);
  const ticks = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <svg viewBox={`0 0 ${w} 58`} className="h-auto w-full" role="img" aria-label={`${label}: ${value}`}>
      <line x1={pad} x2={w - pad} y1={28} y2={28} stroke="currentColor" className="text-muted-foreground" strokeOpacity={0.5} strokeWidth={2} />
      {ticks.map((t) => (
        <g key={`t${t}`} className="text-muted-foreground">
          <line x1={sx(t)} x2={sx(t)} y1={24} y2={32} stroke="currentColor" strokeOpacity={0.5} />
          <text x={sx(t)} y={46} fontSize={9} textAnchor="middle" fill="currentColor">{t}</text>
        </g>
      ))}
      {marks.map((m, i) => (
        <g key={`m${m.at}${m.text}`}>
          <line x1={sx(m.at)} x2={sx(m.at)} y1={i % 2 ? 15 : 8} y2={34} stroke={AMBER} strokeDasharray="3 2" strokeWidth={1.4} />
          <text x={sx(m.at)} y={i % 2 ? 14 : 7} fontSize={8} textAnchor="middle" fill={AMBER}>{m.text}</text>
        </g>
      ))}
      <circle cx={sx(value)} cy={28} r={7} fill={color} />
      <text x={sx(value)} y={31} fontSize={8} fontWeight={700} textAnchor="middle" fill="white">{value}</text>
    </svg>
  );
}

/** A step box in a small pathway diagram. */
function Step({ tone, title, children }: { tone: Tone; title: string; children?: ReactNode }) {
  const cls: Record<Tone, string> = {
    ok: 'border-emerald-500/50 bg-emerald-500/10', warn: 'border-amber-500/50 bg-amber-500/10', stop: 'border-rose-500/50 bg-rose-500/10', info: 'border-sky-500/50 bg-sky-500/10',
  };
  return (
    <div className={cn('min-w-0 flex-1 rounded-xl border p-2 text-xs', cls[tone])}>
      <div className="font-semibold">{title}</div>
      {children && <div className="mt-0.5 opacity-90">{children}</div>}
    </div>
  );
}
const Arrow = () => <div aria-hidden className="self-center text-muted-foreground">→</div>;

/* ═════════════════════════ DVT tools */

/* ───────────── 1. Wells DVT */
const DVT_PRESETS: Record<string, Record<string, boolean>> = {
  postop: { bedridden: true, calf3: true, pitting: true, tender: true },
  cellulitis: { pitting: true, altDx: true },
  cancer: { cancer: true, wholeLeg: true, collaterals: true, calf3: true },
  clear: {},
};
function WellsDvtTool() {
  const [on, setOn] = useState<Record<string, boolean>>(DVT_PRESETS.postop);
  const [age, setAge] = useState(58);
  const r = V.wellsDvt(on);
  const likely = r.two === 'likely';
  const ddCut = V.ageAdjustedCutoff(age);
  return (
    <Frame id="wells-dvt" title="Wells score for DVT" sub="Tap the findings. The total sets the next test: D-dimer first when DVT is unlikely, ultrasound first when likely." src={['vt-wells2003', 'vt-wells1997', 'vt-aafp2019', 'vt-ash2018dx']}>
      <Chips label="Patients" onPick={(k) => setOn(DVT_PRESETS[k])} items={[{ v: 'postop', l: 'Day-10 after knee surgery' }, { v: 'cellulitis', l: 'Red hot leg, fever' }, { v: 'cancer', l: 'Pancreatic cancer, whole-leg swelling' }, { v: 'clear', l: 'Clear' }]} />
      <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {V.WELLS_DVT_ITEMS.map((it) => (
          <Item key={it.key} label={it.label} pts={it.pts > 0 ? `+${it.pts}` : `${it.pts}`} on={!!on[it.key]} onChange={(v) => setOn({ ...on, [it.key]: v })} />
        ))}
      </div>
      <div className="mt-3">
        <ScoreLine label="Wells DVT score" min={-2} max={9} value={r.score} color={likely ? RED : GREEN}
          marks={[{ at: 1, text: '1: moderate' }, { at: 2, text: '2: likely' }, { at: 3, text: '3: high' }]} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Total" value={r.score} />
        <Stat label="Two-level (2003)" value={likely ? 'Likely' : 'Unlikely'} tone={likely ? RED : GREEN} />
        <Stat label="Three-level (1997)" value={`${r.three} · ${r.prev3}%`} />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Three-level prevalence of DVT in Wells 1997: low 3%, moderate 17%, high 75%. Score the more symptomatic leg when both are swollen.</p>
      <div className="mt-3"><Slider label="Age (for the D-dimer cut-off)" value={age} min={18} max={95} unit=" y" onChange={setAge} /></div>
      <div className="mt-2 flex flex-col gap-1.5 sm:flex-row" aria-live="polite">
        {!likely ? (
          <>
            <Step tone="info" title="D-dimer (sensitive assay)">Cut-off 500 ng/mL FEU{age > 50 ? `; age-adjusted ${ddCut} ng/mL is validated for PE and widely used for DVT` : ''}.</Step>
            <Arrow />
            <Step tone="ok" title="Negative: DVT excluded">No ultrasound. Wells 2003: 0.4% VTE at 3 months; 39% avoided ultrasound.</Step>
            <Arrow />
            <Step tone="warn" title="Positive: ultrasound">Proximal compression US or whole-leg US.</Step>
          </>
        ) : (
          <>
            <Step tone="warn" title="Ultrasound first">Proximal 2-point CUS (common femoral + popliteal) or whole-leg duplex.</Step>
            <Arrow />
            <Step tone="stop" title="Positive: treat">Start anticoagulation; no need for D-dimer.</Step>
            <Arrow />
            <Step tone="info" title="Proximal CUS negative">Repeat proximal CUS in 1 week, or check D-dimer: if negative, stop.</Step>
          </>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Whole-leg US also finds isolated calf (distal) DVT; a proximal-only strategy accepts missing them and relies on the 1-week repeat to catch extension.</p>
    </Frame>
  );
}

/* ───────────── 2. D-dimer cut-offs */
function DdimerTool() {
  const [age, setAge] = useState(74);
  const [dd, setDd] = useState(650);
  const [unit, setUnit] = useState<'FEU' | 'DDU'>('FEU');
  const [items, setItems] = useState<'0' | '1'>('0');
  const [cptp, setCptp] = useState<'low' | 'moderate' | 'high'>('low');
  const feu = unit === 'FEU' ? dd : V.dduToFeu(dd);
  const adj = V.ageAdjustedCutoff(age);
  const yT = V.yearsThreshold(items === '0' ? 0 : 1);
  const pT = V.pegedThreshold(cptp);
  const rows: { name: string; cut: number | null; note: string; color: string }[] = [
    { name: 'Fixed', cut: 500, note: 'Classic cut-off for any age', color: GRAY },
    { name: 'Age-adjusted', cut: adj, note: age > 50 ? `age × 10 = ${adj}` : '≤50 y: stays 500', color: BLUE },
    { name: 'YEARS', cut: yT, note: items === '0' ? 'no YEARS item: 1000' : '≥1 item: 500', color: AMBER },
    { name: 'PEGeD', cut: pT, note: pT === null ? 'high C-PTP: image, no D-dimer' : `${cptp} C-PTP: ${pT}`, color: VIOLET },
  ];
  const ages = Array.from({ length: 83 }, (_, i) => 18 + i);
  return (
    <Frame id="ddimer-adjust" title="D-dimer cut-offs: fixed, age-adjusted, YEARS and PEGeD" sub="One D-dimer value, four rules. Each rule applies only after a non-high pretest probability." src={['vt-adjust2014', 'vt-years2017', 'vt-peged2019', 'vt-ash2018dx', 'vt-ash-ddimer']}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Slider label="Age" value={age} min={18} max={100} unit=" y" onChange={setAge} />
        <Slider label={`D-dimer (${unit})`} value={dd} min={0} max={3000} step={10} unit=" ng/mL" onChange={setDd} />
        <Segmented label="Assay units" value={unit} onChange={setUnit} options={[{ v: 'FEU', l: 'FEU (fibrinogen-equivalent)' }, { v: 'DDU', l: 'DDU (D-dimer units)' }]} />
        <Segmented label="YEARS items (DVT signs, haemoptysis, PE most likely)" value={items} onChange={setItems} options={[{ v: '0', l: 'None' }, { v: '1', l: 'One or more' }]} />
        <Segmented label="PEGeD clinical pretest probability" value={cptp} onChange={setCptp} options={[{ v: 'low', l: 'Low' }, { v: 'moderate', l: 'Moderate' }, { v: 'high', l: 'High' }]} />
      </div>
      {unit === 'DDU' && (
        <div className="mt-2"><Verdict tone="warn" title={`≈ ${Math.round(feu)} ng/mL FEU (factor 340/195 ≈ 1.74)`}>FEU is based on fibrinogen (340 kDa), DDU on D-dimer (195 kDa). ASH advises against converting: use the cut-off validated for your assay. The plotted dot uses the approximate FEU value only to compare.</Verdict></div>
      )}
      <div className="mt-3">
        <Plot w={360} h={220} x={[18, 100]} y={[0, 2000]} xTicks={[20, 40, 50, 60, 80, 100]} yTicks={[0, 500, 1000, 1500, 2000]} xLabel="Age (years)" yLabel="ng/mL FEU" title="D-dimer cut-off against age">
          {(sx, sy) => (
            <g>
              <path d={pathOf(ages.map((a) => [a, 500]), sx, sy)} stroke={GRAY} strokeWidth={1.5} fill="none" />
              <path d={pathOf(ages.map((a) => [a, V.ageAdjustedCutoff(a)]), sx, sy)} stroke={BLUE} strokeWidth={2.2} fill="none" />
              <path d={pathOf(ages.map((a) => [a, yT]), sx, sy)} stroke={AMBER} strokeWidth={1.8} strokeDasharray="6 3" fill="none" />
              {pT !== null && <path d={pathOf(ages.map((a) => [a, pT]), sx, sy)} stroke={VIOLET} strokeWidth={1.5} strokeDasharray="2 3" fill="none" />}
              <circle cx={sx(age)} cy={sy(Math.min(2000, feu))} r={5.5} fill={RED} stroke="white" strokeWidth={1.5} />
              <text x={sx(age)} y={sy(Math.min(2000, feu)) - 9} fontSize={9} textAnchor="middle" fill={RED} fontWeight={700}>{Math.round(feu)}</text>
              <g fontSize={8.5}>
                <text x={sx(98)} y={sy(V.ageAdjustedCutoff(98)) - 4} textAnchor="end" fill={BLUE}>age × 10</text>
                <text x={sx(22)} y={sy(yT) - 4} fill={AMBER}>YEARS {yT}</text>
                <text x={sx(22)} y={sy(500) + 11} fill={GRAY}>fixed 500</text>
              </g>
            </g>
          )}
        </Plot>
      </div>
      <div className="overflow-x-auto">
        <table className="mt-2 w-full min-w-[300px] text-sm" aria-live="polite">
          <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Rule</th><th>Cut-off</th><th>Your value</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const neg = r.cut !== null && feu < r.cut;
              return (
                <tr key={r.name} className="border-t">
                  <td className="py-1.5"><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: r.color }} />{r.name}<div className="text-xs text-muted-foreground">{r.note}</div></td>
                  <td className="tabular-nums">{r.cut === null ? '—' : r.cut}</td>
                  <td className={cn('font-semibold', r.cut === null ? 'text-muted-foreground' : neg ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400')}>{r.cut === null ? 'Image' : neg ? 'Below: rule out' : 'At/above: image'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
        <li>ADJUST-PE: in patients ≥75 y the age-adjusted cut-off raised exclusion by D-dimer from 6.4% to 29.7%, with 0.3% failures.</li>
        <li>YEARS: CTPA not needed in 48% vs 34% with Wells + fixed cut-off; 3-month VTE 0.61%.</li>
        <li>PEGeD: imaging in 34.3% vs 51.9%; no VTE in 1325 patients ruled out.</li>
        <li>YEARS and PEGeD were validated for suspected PE; for suspected DVT use the fixed or age-adjusted cut-off after a Wells assessment.</li>
      </ul>
    </Frame>
  );
}

/* ───────────── 3. Duration planner */
const DUR_SRC = ['vt-ash2020tx', 'vt-chest2021', 'vt-isth2016', 'vt-esc2019'];
const DURATION_NODES: Record<string, TreeNode> = {
  cancer: {
    q: 'Is there active cancer?', help: 'Active: not yet curatively treated, recurrent or progressive, or still on treatment (ISTH).',
    options: [
      { label: 'Yes, active cancer', result: { tone: 'warn', title: 'Cancer-associated VTE: treat at least 3-6 months and continue while the cancer is active', body: <>Oral factor Xa inhibitor (apixaban, edoxaban, rivaroxaban) over LMWH (CHEST 2021). Luminal GI or GU tumours bleed more on edoxaban and rivaroxaban: prefer apixaban or LMWH there. Hokusai-Cancer: major bleeding 6.9% edoxaban vs 4.0% dalteparin; Caravaggio: apixaban 3.8% vs 4.0%.</>, src: ['vt-chest2021', 'vt-hokusai2018', 'vt-caravaggio2020'] } },
      { label: 'No', next: 'aps' },
    ],
  },
  aps: {
    q: 'Antiphospholipid syndrome (especially triple-positive)?',
    options: [
      { label: 'Yes', result: { tone: 'stop', title: 'Warfarin (INR 2.0-3.0), indefinitely', body: <>DOACs are not recommended in triple-positive APS (all DOAC labels). TRAPS: rivaroxaban 19% vs warfarin 3% events; stopped early.</>, src: ['vt-traps2018', 'vt-rivaroxaban', 'vt-ash2020tx'] } },
      { label: 'No', next: 'recur' },
    ],
  },
  recur: {
    q: 'Is this a second VTE without a major transient trigger?',
    options: [
      { label: 'Yes, recurrent unprovoked', result: { tone: 'warn', title: 'Indefinite anticoagulation (ASH: strong recommendation)', body: <>Recurrent unprovoked VTE carries a high recurrence risk (&gt;8%/year in the ESC scheme). Review bleeding risk at least yearly.</>, src: ['vt-ash2020tx', 'vt-esc2019'] } },
      { label: 'No, first event', next: 'trigger' },
    ],
  },
  trigger: {
    q: 'What preceded this first VTE?', help: 'ISTH: major transient factors in the 3 months before; minor transient factors in the 2 months before.',
    options: [
      { label: 'Major transient: surgery with GA >30 min, bedbound in hospital ≥3 days, caesarean', result: { tone: 'ok', title: 'Stop after primary treatment of 3 months', body: <>Recurrence after stopping is low (&lt;3%/year; about half that of unprovoked VTE). ASH: primary treatment 3-6 months, then stop.</>, src: DUR_SRC } },
      { label: 'Minor transient: estrogen, pregnancy/puerperium, minor surgery, leg injury, short admission', result: { tone: 'info', title: 'Usually 3 months, then stop; extend if the factor persists', body: <>Intermediate recurrence risk (3-8%/year). Stop the estrogen where possible. A factor that persists (for example, ongoing estrogen therapy) moves the patient toward extended therapy.</>, src: DUR_SRC } },
      { label: 'Persistent non-cancer factor: IBD, active autoimmune disease', next: 'bleed' },
      { label: 'Nothing identified (unprovoked)', next: 'bleed' },
    ],
  },
  bleed: {
    q: 'What is the bleeding risk on anticoagulation?',
    options: [
      { label: 'Low or moderate', result: { tone: 'warn', title: 'Extended (indefinite) anticoagulation, reviewed yearly', body: <>ASH 2020, CHEST 2021 and AHA/ACC 2026 favour continuing past the 3-6 month primary phase. After 6 months a reduced dose is an option: apixaban 2.5 mg twice daily or rivaroxaban 10 mg once daily (labelled for reduction of recurrence). Anticoagulation beats aspirin.</>, src: ['vt-ash2020tx', 'vt-chest2021', 'vt-aha2026', 'vt-apixaban', 'vt-rivaroxaban'] } },
      { label: 'High', result: { tone: 'info', title: 'Stop after 3-6 months; reassess', body: <>The extended-therapy recommendations exclude patients at high bleeding risk. Re-evaluate if bleeding risk falls or VTE recurs.</>, src: ['vt-ash2020tx'] } },
    ],
  },
};
function DurationTool() {
  return <Tree id="anticoag-duration" title="How long to anticoagulate" sub="Walk the decision the guidelines use: cancer, APS, recurrence, the trigger, then bleeding risk." src={DUR_SRC} start="cancer" nodes={DURATION_NODES} />;
}

/* ───────────── 4. DOAC regimens and switching */
type Doac = 'apixaban' | 'rivaroxaban' | 'dabigatran' | 'edoxaban';
interface Seg { from: number; to: number; text: string; color: string }
const REGIMEN: Record<Doac, { segs: Seg[]; ext: string; note: string; src: string }> = {
  apixaban: { segs: [{ from: 0, to: 7, text: '10 mg BID', color: RED }, { from: 7, to: 35, text: '5 mg BID', color: BLUE }], ext: 'After ≥6 months: 2.5 mg BID option', note: 'No parenteral lead-in. No renal dose change for VTE in adults.', src: 'vt-apixaban' },
  rivaroxaban: { segs: [{ from: 0, to: 21, text: '15 mg BID with food', color: RED }, { from: 21, to: 35, text: '20 mg daily with food', color: BLUE }], ext: 'After ≥6 months: 10 mg daily option', note: 'No parenteral lead-in. Avoid if CrCl <15 mL/min.', src: 'vt-rivaroxaban' },
  dabigatran: { segs: [{ from: 0, to: 5, text: 'LMWH/UFH', color: GRAY }, { from: 5, to: 35, text: '150 mg BID', color: BLUE }], ext: 'Same dose if continued', note: 'Needs 5-10 days of parenteral anticoagulation first. No dose given for CrCl ≤30 mL/min.', src: 'vt-dabigatran' },
  edoxaban: { segs: [{ from: 0, to: 5, text: 'LMWH/UFH', color: GRAY }, { from: 5, to: 35, text: '60 mg daily', color: BLUE }], ext: 'Same dose if continued', note: '5-10 days parenteral first. 30 mg daily if CrCl 15-50 mL/min, weight ≤60 kg or certain P-gp inhibitors.', src: 'vt-edoxaban' },
};
const INR_START: Record<Doac, { max: number; incl: boolean }> = {
  apixaban: { max: 2.0, incl: false }, dabigatran: { max: 2.0, incl: false }, rivaroxaban: { max: 3.0, incl: false }, edoxaban: { max: 2.5, incl: true },
};
function DoacTool() {
  const [drug, setDrug] = useState<Doac>('apixaban');
  const [inr, setInr] = useState(2.4);
  const [crcl, setCrcl] = useState(45);
  const [wt, setWt] = useState(72);
  const [view, setView] = useState<'adult' | 'peds'>('adult');
  const reg = REGIMEN[drug];
  const edoxDose = crcl < 15 ? 'not dosed for CrCl <15' : crcl <= 50 || wt <= 60 ? '30 mg daily' : '60 mg daily';
  return (
    <Frame id="doac-switch" title="DOAC regimens, switching and children" sub="Each DOAC on a day axis; slide the INR to see when each can start after warfarin." src={['vt-apixaban', 'vt-rivaroxaban', 'vt-dabigatran', 'vt-edoxaban']}>
      <Segmented label="Patient" value={view} onChange={setView} options={[{ v: 'adult', l: 'Adult' }, { v: 'peds', l: 'Child (labelled DOACs)' }]} />
      {view === 'adult' ? (
        <>
          <div className="mt-3"><Segmented label="Drug" value={drug} onChange={setDrug} options={[{ v: 'apixaban', l: 'Apixaban' }, { v: 'rivaroxaban', l: 'Rivaroxaban' }, { v: 'dabigatran', l: 'Dabigatran' }, { v: 'edoxaban', l: 'Edoxaban' }]} /></div>
          <svg viewBox="0 0 360 96" className="mt-3 h-auto w-full" role="img" aria-label={`${drug} regimen on a day axis`}>
            {[0, 5, 7, 10, 14, 21, 28, 35].map((d) => (
              <g key={`d${d}`} className="text-muted-foreground">
                <line x1={12 + d * 9.4} x2={12 + d * 9.4} y1={14} y2={60} stroke="currentColor" strokeOpacity={0.2} />
                <text x={12 + d * 9.4} y={72} fontSize={8} textAnchor="middle" fill="currentColor">{d === 35 ? '…' : `d${d}`}</text>
              </g>
            ))}
            {reg.segs.map((s) => (
              <g key={`${drug}${s.from}`}>
                <rect x={12 + s.from * 9.4} y={24} width={(s.to - s.from) * 9.4 - 1} height={26} rx={5} fill={s.color} fillOpacity={0.85} />
                <text x={12 + ((s.from + s.to) / 2) * 9.4} y={41} fontSize={9} textAnchor="middle" fill="white" fontWeight={600}>{s.text}</text>
              </g>
            ))}
            <text x={12} y={90} fontSize={9} fill={TEAL} fontWeight={600}>{reg.ext}</text>
          </svg>
          <p className="text-sm">{reg.note}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <Slider label="INR while stopping warfarin" value={inr} min={1} max={4} step={0.1} onChange={setInr} />
              <ul className="mt-1 space-y-1 text-sm" aria-live="polite">
                {(Object.keys(INR_START) as Doac[]).map((d) => {
                  const t = INR_START[d];
                  const go = t.incl ? inr <= t.max : inr < t.max;
                  return <li key={d} className="flex justify-between gap-2"><span className="capitalize">{d} (start when INR {t.incl ? '≤' : '<'} {t.max.toFixed(1)})</span><b className={go ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>{go ? 'Start now' : 'Wait'}</b></li>;
                })}
              </ul>
            </div>
            <div className="text-sm">
              <div className="font-medium">From LMWH or other non-warfarin anticoagulant</div>
              <p className="text-muted-foreground">Apixaban and edoxaban: start at the time of the next scheduled dose. Dabigatran: start 0-2 h before the next dose is due, or when a continuous infusion stops.</p>
              <div className="mt-2 font-medium">DOAC to warfarin</div>
              <p className="text-muted-foreground">DOACs raise the INR, so early INRs mislead. Apixaban label: stop it and start a parenteral anticoagulant plus warfarin when the next dose is due. Rivaroxaban label: no trial data to guide conversion.</p>
            </div>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Slider label="CrCl" value={crcl} min={5} max={120} unit=" mL/min" onChange={setCrcl} />
            <Slider label="Weight" value={wt} min={40} max={160} unit=" kg" onChange={setWt} />
          </div>
          <div className="mt-1 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4" aria-live="polite">
            <Stat label="Apixaban" value={<span className="text-sm">no VTE renal change</span>} />
            <Stat label="Rivaroxaban" value={<span className="text-sm">{crcl < 15 ? 'avoid (<15)' : 'usual dose'}</span>} />
            <Stat label="Dabigatran" value={<span className="text-sm">{crcl <= 30 ? 'no dose ≤30' : '150 mg BID'}</span>} />
            <Stat label="Edoxaban" value={<span className="text-sm">{edoxDose}</span>} />
          </div>
        </>
      ) : (
        <div className="mt-3 space-y-3 text-sm">
          <p>All three paediatric DOACs start after at least 5 days of initial anticoagulation (parenteral for rivaroxaban and dabigatran). Doses are by weight; re-check the band as the child grows.</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[320px] text-sm">
              <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Weight</th><th>Rivaroxaban (birth-&lt;18 y)</th><th>Apixaban (from birth), d1-7 → d8+</th></tr></thead>
              <tbody>
                {[
                  ['2.6-<4 kg', '0.8-0.9 mg TID (suspension)', '0.3 → 0.15 mg BID'],
                  ['4-<6 kg', '1.4-1.6 mg TID', '1 → 0.5 mg BID'],
                  ['6-<9 kg', '1.6-2.4 mg TID', '2 → 1 mg BID'],
                  ['9-<12 kg', '2.8-3 mg TID', '3 → 1.5 mg BID'],
                  ['12-<18 kg', '5 mg BID', '4 → 2 mg BID'],
                  ['18-<25 kg', '5 mg BID', '6 → 3 mg BID'],
                  ['25-<30 kg', '5 mg BID', '8 → 4 mg BID'],
                  ['30-<35 kg', '15 mg daily', '8 → 4 mg BID'],
                  ['35-<50 kg', '15 mg daily', '10 → 5 mg BID'],
                  ['≥50 kg', '20 mg daily', '10 → 5 mg BID'],
                ].map((r) => <tr key={r[0]} className="border-t"><td className="py-1 font-medium">{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td></tr>)}
              </tbody>
            </table>
          </div>
          <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
            <li>Rivaroxaban: give with feeding or food; 1 mg = 1 mL suspension; not for &lt;6 months born before 37 weeks, &lt;10 days of oral feeding, or &lt;2.6 kg. Treat ≥3 months (up to 12); under 2 y with catheter-related VTE ≥1 month (up to 3). Also labelled for thromboprophylaxis after Fontan (≥2 y).</li>
            <li>Apixaban: paediatric VTE approval in the 04/2025 label; sprinkle capsules and tablets for oral suspension; not recommended with eGFR &lt;30 mL/min/1.73 m² at ≥2 y.</li>
            <li>Dabigatran: pellets for 3 months to &lt;12 y, capsules for 8 to &lt;18 y, weight-based twice daily.</li>
          </ul>
        </div>
      )}
    </Frame>
  );
}

/* ═════════════════════════ PE tools */

/* ───────────── 5. Pretest panel: Wells, Geneva, PERC, YEARS side by side */
interface PtState { age: number; hr: number; spo2: number; dvtSigns: boolean; unilateralPain: boolean; hemoptysis: boolean; peMostLikely: boolean; prevVte: boolean; surgery: boolean; cancer: boolean; estrogen: boolean; gestaltLow: boolean; dd: number }
const PT_PRESETS: Record<string, PtState> = {
  young: { age: 32, hr: 88, spo2: 99, dvtSigns: false, unilateralPain: false, hemoptysis: false, peMostLikely: false, prevVte: false, surgery: false, cancer: false, estrogen: false, gestaltLow: true, dd: 300 },
  ocp: { age: 29, hr: 104, spo2: 97, dvtSigns: false, unilateralPain: false, hemoptysis: false, peMostLikely: true, prevVte: false, surgery: false, cancer: false, estrogen: true, gestaltLow: false, dd: 820 },
  elderly: { age: 78, hr: 92, spo2: 94, dvtSigns: false, unilateralPain: false, hemoptysis: false, peMostLikely: false, prevVte: false, surgery: false, cancer: false, estrogen: false, gestaltLow: false, dd: 690 },
  postop: { age: 64, hr: 118, spo2: 91, dvtSigns: true, unilateralPain: true, hemoptysis: false, peMostLikely: true, prevVte: false, surgery: true, cancer: false, estrogen: false, gestaltLow: false, dd: 2400 },
};
function Card4({ title, score, band, tone, children }: { title: string; score: string; band: string; tone: Tone; children: ReactNode }) {
  const bar: Record<Tone, string> = { ok: 'bg-emerald-500', warn: 'bg-amber-500', stop: 'bg-rose-500', info: 'bg-sky-500' };
  return (
    <div className="min-w-0 rounded-xl border bg-card p-3">
      <div className="flex items-baseline justify-between gap-2"><span className="font-semibold">{title}</span><span className="text-lg font-bold tabular-nums">{score}</span></div>
      <div className={cn('mt-1 h-1.5 rounded-full', bar[tone])} />
      <div className="mt-1 text-xs font-medium">{band}</div>
      <div className="mt-1 text-xs text-muted-foreground">{children}</div>
    </div>
  );
}
function PePretestTool() {
  const [s, setS] = useState<PtState>(PT_PRESETS.ocp);
  const set = <K extends keyof PtState>(k: K, v: PtState[K]) => setS({ ...s, [k]: v });
  const w = V.wellsPe({ dvtSigns: s.dvtSigns, peMostLikely: s.peMostLikely, hr: s.hr, immobSurgery: s.surgery, prevVte: s.prevVte, hemoptysis: s.hemoptysis, cancer: s.cancer });
  const gv = V.genevaRevised({ age: s.age, prevVte: s.prevVte, surgeryFracture: s.surgery, cancer: s.cancer, unilateralPain: s.unilateralPain, hemoptysis: s.hemoptysis, hr: s.hr, palpationEdema: s.dvtSigns });
  const pc = V.perc({ age: s.age, hr: s.hr, spo2: s.spo2, hemoptysis: s.hemoptysis, estrogen: s.estrogen, surgeryTrauma4w: s.surgery, prevVte: s.prevVte, legSwelling: s.dvtSigns });
  const yItems = [s.dvtSigns, s.hemoptysis, s.peMostLikely].filter(Boolean).length;
  const yT = V.yearsThreshold(yItems);
  const adj = V.ageAdjustedCutoff(s.age);
  const wellsOut = w.two === 'unlikely' && s.dd < adj;
  const genOut = gv.cat !== 'high' && s.dd < adj;
  const yOut = s.dd < yT;
  return (
    <Frame id="pe-pretest" title="Suspected PE: four rules, one patient" sub="Shared bedside findings feed Wells, revised Geneva, PERC and YEARS at once. Add the D-dimer to see which rule spares the CT." src={['vt-wells2000', 'vt-geneva2006', 'vt-perc2008', 'vt-years2017', 'vt-adjust2014', 'vt-christopher2006']}>
      <Chips label="Patients" onPick={(k) => setS(PT_PRESETS[k])} items={[{ v: 'young', l: '32 y, pleuritic pain, low gestalt' }, { v: 'ocp', l: '29 y on the pill, tachycardic' }, { v: 'elderly', l: '78 y, dyspnoea' }, { v: 'postop', l: 'Day-6 post hip fracture' }]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Slider label="Age" value={s.age} min={18} max={95} unit=" y" onChange={(v) => set('age', v)} />
        <Slider label="Heart rate" value={s.hr} min={50} max={160} unit="/min" onChange={(v) => set('hr', v)} />
        <Slider label="SpO2 (room air)" value={s.spo2} min={80} max={100} unit="%" onChange={(v) => set('spo2', v)} />
      </div>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        <Toggle label="Clinical signs of DVT" hint="Leg swelling and pain on deep-vein palpation" on={s.dvtSigns} onChange={(v) => set('dvtSigns', v)} />
        <Toggle label="Unilateral leg pain" hint="Geneva item" on={s.unilateralPain} onChange={(v) => set('unilateralPain', v)} />
        <Toggle label="Haemoptysis" on={s.hemoptysis} onChange={(v) => set('hemoptysis', v)} />
        <Toggle label="PE is the most likely diagnosis" on={s.peMostLikely} onChange={(v) => set('peMostLikely', v)} />
        <Toggle label="Previous DVT or PE" on={s.prevVte} onChange={(v) => set('prevVte', v)} />
        <Toggle label="Surgery, fracture or immobilization ≤4 weeks" on={s.surgery} onChange={(v) => set('surgery', v)} />
        <Toggle label="Active cancer" on={s.cancer} onChange={(v) => set('cancer', v)} />
        <Toggle label="Estrogen use" hint="PERC item" on={s.estrogen} onChange={(v) => set('estrogen', v)} />
        <Toggle label="Gestalt probability <15%" hint="Required before PERC" on={s.gestaltLow} onChange={(v) => set('gestaltLow', v)} />
      </div>
      <div className="mt-3"><Slider label="D-dimer (FEU)" value={s.dd} min={0} max={3000} step={10} unit=" ng/mL" onChange={(v) => set('dd', v)} hint={`Age-adjusted cut-off ${adj}; YEARS cut-off ${yT}`} /></div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-live="polite">
        <Card4 title="Wells" score={String(w.score)} band={`${w.three} (3-tier) · PE ${w.two} (2-tier)`} tone={w.two === 'likely' ? 'stop' : wellsOut ? 'ok' : 'warn'}>
          {w.two === 'likely' ? 'Score >4: go to CTPA; D-dimer cannot rule out.' : wellsOut ? `Unlikely + D-dimer below ${adj}: PE excluded (Christopher: 0.5% VTE at 3 months).` : `Unlikely but D-dimer ≥${adj}: CTPA.`}
        </Card4>
        <Card4 title="Revised Geneva" score={String(gv.score)} band={`${gv.cat} · PE in ${gv.prev}%`} tone={gv.cat === 'high' ? 'stop' : genOut ? 'ok' : 'warn'}>
          {gv.cat === 'high' ? '≥11: CTPA directly.' : genOut ? `Non-high + D-dimer below ${adj}: excluded (ADJUST-PE strategy).` : `Non-high, D-dimer ≥${adj}: CTPA.`}
        </Card4>
        <Card4 title="PERC" score={s.gestaltLow ? `${pc.fails.length} fail` : 'n/a'} band={!s.gestaltLow ? 'Not applicable: gestalt ≥15%' : pc.negative ? 'PERC-negative' : 'PERC-positive'} tone={!s.gestaltLow ? 'info' : pc.negative ? 'ok' : 'warn'}>
          {!s.gestaltLow ? 'Use PERC only when you already judge PE unlikely (<15%).' : pc.negative ? 'All 8 met: no D-dimer, no imaging (1.0% missed VTE in 20% of patients).' : `Fails: ${pc.fails.join(', ')}. Order a D-dimer.`}
        </Card4>
        <Card4 title="YEARS" score={`${yItems} item${yItems === 1 ? '' : 's'}`} band={`Cut-off ${yT} ng/mL`} tone={yOut ? 'ok' : 'stop'}>
          {yOut ? `D-dimer below ${yT}: PE excluded without CT (0.61% VTE at 3 months).` : `D-dimer ≥${yT}: CTPA.`}
        </Card4>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-medium">Points behind each score</summary>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <ul className="space-y-0.5 text-xs">{w.parts.map(([l, p]) => <li key={`w${l}`} className={cn('flex justify-between', p ? '' : 'text-muted-foreground')}><span>{l}</span><b>{p}</b></li>)}</ul>
          <ul className="space-y-0.5 text-xs">{gv.parts.map(([l, p]) => <li key={`g${l}`} className={cn('flex justify-between', p ? '' : 'text-muted-foreground')}><span>{l}</span><b>{p}</b></li>)}</ul>
        </div>
      </details>
      <p className="mt-2 text-xs text-muted-foreground">CT spared in the validation studies: Christopher (Wells 2-tier) 32%; YEARS 48% vs 34% with Wells + fixed D-dimer; PERC 20% without any test. In pregnancy, the pregnancy-adapted YEARS (leg ultrasound first if DVT symptoms) avoided CTPA in 39%.</p>
    </Frame>
  );
}

/* ───────────── 6. Severity: PESI, sPESI, ESC 2019, AHA/ACC 2026 */
type Hemo = 'stable' | 'transient' | 'persistent' | 'arrest';
interface SevState { age: number; male: boolean; cancer: boolean; hf: boolean; lung: boolean; hr: number; sbp: number; rr: number; temp: number; ams: boolean; spo2: number; ratio: number; trop: boolean; bnp: boolean; lactate: number; hemo: Hemo; symptomatic: boolean; hestiaPos: boolean }
const SEV_PRESETS: Record<string, SevState> = {
  low: { age: 44, male: false, cancer: false, hf: false, lung: false, hr: 92, sbp: 128, rr: 18, temp: 37, ams: false, spo2: 96, ratio: 0.8, trop: false, bnp: false, lactate: 1.1, hemo: 'stable', symptomatic: true, hestiaPos: false },
  inthigh: { age: 67, male: true, cancer: false, hf: false, lung: false, hr: 112, sbp: 108, rr: 24, temp: 37, ams: false, spo2: 92, ratio: 1.3, trop: true, bnp: true, lactate: 1.8, hemo: 'stable', symptomatic: true, hestiaPos: true },
  normoshock: { age: 59, male: false, cancer: true, hf: false, lung: false, hr: 124, sbp: 102, rr: 28, temp: 36.6, ams: false, spo2: 89, ratio: 1.5, trop: true, bnp: true, lactate: 3.4, hemo: 'stable', symptomatic: true, hestiaPos: true },
  massive: { age: 71, male: true, cancer: false, hf: true, lung: false, hr: 134, sbp: 78, rr: 34, temp: 35.8, ams: true, spo2: 84, ratio: 1.7, trop: true, bnp: true, lactate: 5.2, hemo: 'persistent', symptomatic: true, hestiaPos: true },
};
/** Apical four-chamber cartoon: the RV widens with the RV/LV ratio and the septum flattens above 1.0. */
function HeartFigure({ ratio }: { ratio: number }) {
  const r = Math.min(1.8, Math.max(0.6, ratio));
  const lvW = 46, rvW = lvW * r;
  const sept = 180;
  const bow = r > 1 ? Math.min(16, (r - 1) * 26) : 0;
  return (
    <svg viewBox="0 0 360 200" className="h-auto w-full" role="img" aria-label={`Four-chamber view with RV/LV ratio ${r.toFixed(1)}`}>
      <ellipse cx={sept + lvW} cy={110} rx={lvW} ry={70} fill="hsl(0 70% 55% / .18)" stroke={RED} strokeWidth={2} />
      <ellipse cx={sept - rvW} cy={110} rx={rvW} ry={64} fill="hsl(215 75% 55% / .2)" stroke={BLUE} strokeWidth={2} />
      <path d={`M${sept},42 Q${sept + bow * 2},110 ${sept},178`} stroke="currentColor" className="text-foreground" strokeWidth={4} fill="none" />
      <text x={sept + lvW} y={114} fontSize={12} textAnchor="middle" fill={RED} fontWeight={700}>LV</text>
      <text x={sept - rvW} y={114} fontSize={12} textAnchor="middle" fill={BLUE} fontWeight={700}>RV</text>
      <line x1={sept - 2 * rvW} x2={sept} y1={190} y2={190} stroke={BLUE} strokeWidth={2} />
      <line x1={sept} x2={sept + 2 * lvW} y1={190} y2={190} stroke={RED} strokeWidth={2} />
      <text x={8} y={18} fontSize={11} fill="currentColor" className="text-foreground">RV/LV = {r.toFixed(2)}{r >= 1 ? ' · RV dilated, septum bows toward LV' : ''}</text>
    </svg>
  );
}
function PeSeverityTool() {
  const [s, setS] = useState<SevState>(SEV_PRESETS.inthigh);
  const set = <K extends keyof SevState>(k: K, v: SevState[K]) => setS({ ...s, [k]: v });
  const pin: V.PesiInput = { age: s.age, male: s.male, cancer: s.cancer, hf: s.hf, lung: s.lung, hr: s.hr, sbp: s.sbp, rr: s.rr, temp: s.temp, ams: s.ams, spo2: s.spo2 };
  const p = V.pesi(pin);
  const sp = V.spesi(pin);
  const rvDys = s.ratio >= 1.0;
  const unstable = s.hemo === 'persistent' || s.hemo === 'arrest';
  const esc = V.escClass({ unstable, pesiClass: p.cls, spesi: sp.score, rvDys, tropPos: s.trop });
  const hypoperf = s.lactate > 2;
  const aha = V.ahaCategory({ symptomatic: s.symptomatic, elevatedScore: p.score > 85 || sp.score >= 1, rvDys, biomarker: s.trop || s.bnp, transientHypotension: s.hemo === 'transient', hypoperfusion: hypoperf && s.hemo !== 'persistent' && s.hemo !== 'arrest', persistentHypotension: s.hemo === 'persistent', arrestOrRefractory: s.hemo === 'arrest', spo2: s.spo2, rr: s.rr });
  const letter = aha.cat[0];
  const plan: { tone: Tone; title: string; body: string } =
    letter === 'E' ? { tone: 'stop', title: 'Reperfusion now', body: aha.cat.startsWith('E2') ? 'Systemic thrombolysis (alteplase 100 mg over 2 h); consider VA-ECMO, which thrombolysis does not preclude. UFH may be preferred around arrest. PERT.' : 'Systemic thrombolysis, catheter-directed lysis or mechanical thrombectomy are reasonable (class 2a); surgical embolectomy if lysis fails or is contraindicated. Vasopressors/inotropes. PERT.' }
      : letter === 'D' ? { tone: 'stop', title: 'ICU-level care, PERT, consider reperfusion', body: 'Systemic lysis, catheter-directed lysis, mechanical thrombectomy or surgical embolectomy may be considered (class 2b). Vasopressor/inotrope for D2. LMWH (or UFH if a procedure is likely).' }
        : aha.cat.startsWith('C3') ? { tone: 'warn', title: 'Admit to monitored bed; PERT; watch for decompensation', body: 'Anticoagulate (LMWH over UFH). Routine systemic lysis is not advised (PEITHO: fewer decompensations, more major bleeding and stroke); catheter therapy has unclear benefit (class 2b). Rescue reperfusion if the patient deteriorates.' }
          : letter === 'C' ? { tone: 'warn', title: 'Admit; anticoagulate', body: 'LMWH over UFH, then a DOAC. Systemic thrombolysis would harm (class 3). PERT review recommended for categories C-E.' }
            : { tone: 'ok', title: s.hestiaPos ? 'Low risk by score, but a Hestia item is present: admit' : 'Outpatient treatment', body: s.hestiaPos ? 'Hestia: any positive item (for example oxygen need, bleeding risk, CrCl <30, pregnancy) means treatment in hospital.' : 'DOAC at home (A: discharge from the ED; B: early discharge). HOME-PE: Hestia and sPESI triage were equally safe; 37-38% went home.' };
  return (
    <Frame id="pe-severity" title="How sick is this PE?" sub="PESI, sPESI, ESC 2019 risk class and the 2026 AHA/ACC clinical category from one set of inputs, with the management that follows." src={['vt-pesi2005', 'vt-spesi2010', 'vt-esc2019', 'vt-aha2026', 'vt-evt2026', 'vt-chestphys2026', 'vt-hestia2011']}>
      <Chips label="Patients" onPick={(k) => setS(SEV_PRESETS[k])} items={[{ v: 'low', l: 'Low risk' }, { v: 'inthigh', l: 'RV strain + troponin' }, { v: 'normoshock', l: 'Normotensive shock' }, { v: 'massive', l: 'Persistent hypotension' }]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Slider label="Age" value={s.age} min={18} max={95} unit=" y" onChange={(v) => set('age', v)} />
        <Slider label="Heart rate" value={s.hr} min={50} max={170} unit="/min" onChange={(v) => set('hr', v)} />
        <Slider label="Systolic BP" value={s.sbp} min={50} max={180} unit=" mmHg" onChange={(v) => set('sbp', v)} />
        <Slider label="Respiratory rate" value={s.rr} min={8} max={44} unit="/min" onChange={(v) => set('rr', v)} />
        <Slider label="SpO2" value={s.spo2} min={70} max={100} unit="%" onChange={(v) => set('spo2', v)} />
        <Slider label="Temperature" value={s.temp} min={34} max={40} step={0.1} unit=" °C" onChange={(v) => set('temp', v)} />
        <Slider label="RV/LV diameter ratio" value={s.ratio} min={0.6} max={1.8} step={0.05} onChange={(v) => set('ratio', v)} hint="≥1.0 counted as RV dysfunction" />
        <Slider label="Lactate" value={s.lactate} min={0.5} max={8} step={0.1} unit=" mmol/L" onChange={(v) => set('lactate', v)} hint=">2 = hypoperfusion" />
      </div>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
        <Toggle label="Male" on={s.male} onChange={(v) => set('male', v)} />
        <Toggle label="Cancer" on={s.cancer} onChange={(v) => set('cancer', v)} />
        <Toggle label="Chronic heart failure" on={s.hf} onChange={(v) => set('hf', v)} />
        <Toggle label="Chronic lung disease" on={s.lung} onChange={(v) => set('lung', v)} />
        <Toggle label="Altered mental status" on={s.ams} onChange={(v) => set('ams', v)} />
        <Toggle label="Troponin elevated" on={s.trop} onChange={(v) => set('trop', v)} />
        <Toggle label="BNP/NT-proBNP elevated" on={s.bnp} onChange={(v) => set('bnp', v)} />
        <Toggle label="Symptomatic (not incidental)" on={s.symptomatic} onChange={(v) => set('symptomatic', v)} />
        <Toggle label="Any Hestia item present" on={s.hestiaPos} onChange={(v) => set('hestiaPos', v)} />
      </div>
      <div className="mt-2"><Segmented label="Haemodynamics" value={s.hemo} onChange={(v) => set('hemo', v)} options={[{ v: 'stable', l: 'Normotensive' }, { v: 'transient', l: 'Transient hypotension/syncope' }, { v: 'persistent', l: 'Persistent SBP <90' }, { v: 'arrest', l: 'Refractory shock/arrest' }]} /></div>
      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_1fr]">
        <HeartFigure ratio={s.ratio} />
        <div className="grid grid-cols-2 gap-2 self-start" aria-live="polite">
          <Stat label={`PESI class ${['I', 'II', 'III', 'IV', 'V'][p.cls - 1]}`} value={`${p.score} pts`} />
          <Stat label="30-day mortality (PESI)" value={<span className="text-base">{p.mort}</span>} />
          <Stat label="sPESI" value={`${sp.score} (${sp.mort})`} tone={sp.score ? RED : GREEN} />
          <Stat label="ESC 2019" value={<span className="text-base">{esc.cls}</span>} tone={esc.cls === 'low' ? GREEN : esc.cls === 'high' ? RED : AMBER} />
          <div className="col-span-2"><Stat label="AHA/ACC 2026 category" value={`${aha.cat} · ${aha.label}`} tone={letter === 'E' || letter === 'D' ? RED : letter === 'C' ? AMBER : GREEN} /></div>
        </div>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2 text-sm">
        <p><b>ESC:</b> {esc.why}</p>
        <p><b>AHA/ACC:</b> {aha.why}{aha.resp ? ' R modifier: SpO2 <90% or RR >30.' : ''}</p>
      </div>
      <div className="mt-2"><Verdict tone={plan.tone} title={plan.title}>{plan.body}</Verdict></div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer font-medium">PESI points</summary>
        <ul className="mt-1 grid gap-x-4 text-xs sm:grid-cols-2">{p.parts.map(([l, v]) => <li key={l} className={cn('flex justify-between', v ? '' : 'text-muted-foreground')}><span>{l}</span><b>{v}</b></li>)}</ul>
        <p className="mt-1 text-xs text-muted-foreground">Classes: I ≤65, II 66-85, III 86-105, IV 106-125, V &gt;125. The AHA/ACC category definitions here come from guideline summaries because the full text could not be opened; check thresholds against the guideline tables.</p>
      </details>
    </Frame>
  );
}

/* ───────────── 7. Thrombolysis checklist */
const ABS_CI = ['Prior haemorrhagic stroke or stroke of unknown origin', 'Ischaemic stroke within 6 months', 'CNS neoplasm', 'Major trauma, surgery or head injury within 3 weeks', 'Bleeding diathesis', 'Active bleeding'];
const REL_CI = ['TIA within 6 months', 'Oral anticoagulation', 'Pregnancy or first postpartum week', 'Non-compressible puncture site', 'Traumatic resuscitation', 'Refractory hypertension (SBP >180 mmHg)', 'Advanced liver disease', 'Infective endocarditis', 'Active peptic ulcer'];
function LysisTool() {
  const [abs, setAbs] = useState<boolean[]>(ABS_CI.map(() => false));
  const [rel, setRel] = useState<boolean[]>(REL_CI.map(() => false));
  const [ind, setInd] = useState<'high' | 'deteriorating' | 'stableRv'>('high');
  const nA = abs.filter(Boolean).length, nR = rel.filter(Boolean).length;
  const v: { tone: Tone; title: string; body: string } =
    ind === 'stableRv' ? { tone: 'warn', title: 'Systemic lysis is not routine here', body: 'Normotensive with RV strain and troponin (ESC intermediate-high, AHA/ACC C3): PEITHO halved decompensation (2.6% vs 5.6%) but caused more extracranial bleeding (6.3% vs 1.2%) and stroke (2.4% vs 0.2%) with no mortality gain. Anticoagulate, monitor, and reserve reperfusion for deterioration; catheter therapy is an option at expert centres.' }
      : nA > 0 ? { tone: 'stop', title: `${nA} absolute contraindication${nA > 1 ? 's' : ''}: no systemic lysis`, body: 'Choose surgical embolectomy or catheter-directed therapy (mechanical thrombectomy needs no lytic); VA-ECMO for refractory shock or arrest.' }
        : nR > 0 ? { tone: 'warn', title: `${nR} relative contraindication${nR > 1 ? 's' : ''}: weigh bleeding against death from shock`, body: 'In persistent hypotension or arrest the benefit usually outweighs relative risks. Lower-lytic options: catheter-directed lysis or mechanical thrombectomy.' }
          : { tone: 'ok', title: 'No contraindication: give alteplase 100 mg IV over 2 hours', body: 'Then start or restart heparin near the end of the infusion, once the aPTT or thrombin time is ≤2 × normal (label).' };
  return (
    <Frame id="lysis-check" title="Thrombolysis: who, how much, and the alternatives" sub="Tick contraindications; the verdict and the infusion plan update." src={['vt-alteplase', 'vt-lysis-ci', 'vt-esc2019', 'vt-peitho2014', 'vt-hipeitho2026', 'vt-peerless2024']}>
      <Segmented label="Indication" value={ind} onChange={setInd} options={[{ v: 'high', l: 'Persistent hypotension / arrest (ESC high, AHA/ACC E)' }, { v: 'deteriorating', l: 'Deteriorating on anticoagulation (rescue)' }, { v: 'stableRv', l: 'Stable, RV strain + troponin' }]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <fieldset><legend className="mb-1 text-sm font-semibold text-rose-600 dark:text-rose-400">Absolute</legend>
          <div className="space-y-1">{ABS_CI.map((c, i) => <Item key={c} label={c} pts="!" on={abs[i]} onChange={(b) => setAbs(abs.map((x, j) => (j === i ? b : x)))} />)}</div>
        </fieldset>
        <fieldset><legend className="mb-1 text-sm font-semibold text-amber-600 dark:text-amber-400">Relative</legend>
          <div className="space-y-1">{REL_CI.map((c, i) => <Item key={c} label={c} pts="?" on={rel[i]} onChange={(b) => setRel(rel.map((x, j) => (j === i ? b : x)))} />)}</div>
        </fieldset>
      </div>
      <div className="mt-3"><Verdict tone={v.tone} title={v.title}>{v.body}</Verdict></div>
      <svg viewBox="0 0 360 70" className="mt-3 h-auto w-full" role="img" aria-label="Alteplase infusion timeline">
        <rect x={20} y={18} width={240} height={22} rx={5} fill={RED} fillOpacity={0.8} />
        <text x={140} y={33} fontSize={10} textAnchor="middle" fill="white" fontWeight={600}>alteplase 100 mg IV over 2 h</text>
        <rect x={262} y={18} width={80} height={22} rx={5} fill={BLUE} fillOpacity={0.8} />
        <text x={302} y={33} fontSize={9} textAnchor="middle" fill="white">heparin</text>
        <g className="text-muted-foreground" fontSize={9}>
          <text x={20} y={56} fill="currentColor">0 h</text><text x={252} y={56} fill="currentColor">2 h</text>
          <text x={262} y={66} fill="currentColor">when aPTT ≤2× normal</text>
        </g>
      </svg>
      <div className="mt-2 grid gap-2 text-xs sm:grid-cols-3">
        <div className="rounded-xl bg-muted/60 p-2"><b>PEITHO 2014</b> (tenecteplase, intermediate-high): death/decompensation 2.6% vs 5.6%; stroke 2.4% vs 0.2%.</div>
        <div className="rounded-xl bg-muted/60 p-2"><b>HI-PEITHO 2026</b> (ultrasound-facilitated catheter lysis vs anticoagulation; RV/LV ≥1.0, troponin, ≥2 distress signs): 7-day composite 4.0% vs 10.3%; major bleeding 4.1% vs 2.2% (NS); no ICH.</div>
        <div className="rounded-xl bg-muted/60 p-2"><b>PEERLESS 2024</b> (large-bore thrombectomy vs catheter lysis): less deterioration/bailout 1.8% vs 5.4% and ICU use; same death and bleeding.</div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">The alteplase label indication is &ldquo;acute massive PE&rdquo;. Reduced-dose systemic lysis is not established practice; no regimen is given here.</p>
    </Frame>
  );
}

/* ───────────── 8. ECG features of PE */
const ECG_PRESETS: Record<string, V.PeEcgFeatures> = {
  normal: { hr: 75, s1q3t3: false, rbbb: 'none', twiV1V4: false, steAvr: false, rad: false, af: false },
  tachy: { hr: 115, s1q3t3: false, rbbb: 'none', twiV1V4: false, steAvr: false, rad: false, af: false },
  strain: { hr: 112, s1q3t3: true, rbbb: 'incomplete', twiV1V4: true, steAvr: false, rad: false, af: false },
  severe: { hr: 128, s1q3t3: true, rbbb: 'complete', twiV1V4: true, steAvr: true, rad: true, af: false },
};
function EcgPanel({ lead, f }: { lead: V.EcgLead; f: V.PeEcgFeatures }) {
  const dur = 2.5;
  const pts = useMemo(() => V.ecgLead(lead, f, dur, 250), [lead, f]);
  // mm units: 25 mm/s, 10 mm/mV; window -1.3..1.4 mV
  const W = dur * 25, top = 1.4, bot = -1.3, H = (top - bot) * 10;
  const X = (t: number) => t * 25;
  const Y = (mv: number) => (top - mv) * 10;
  const d = pts.map(([t, v], i) => `${i ? 'L' : 'M'}${X(t).toFixed(2)},${Y(Math.max(bot, Math.min(top, v))).toFixed(2)}`).join(' ');
  const gid = `vt-ecg-${useId().replace(/:/g, '')}`;
  return (
    <div className="min-w-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-md" role="img" aria-label={`Lead ${lead}`}>
        <defs>
          <pattern id={`${gid}-m`} width={1} height={1} patternUnits="userSpaceOnUse"><path d="M1,0 L0,0 L0,1" fill="none" stroke="hsl(0 70% 60% / .25)" strokeWidth={0.08} /></pattern>
          <pattern id={`${gid}-M`} width={5} height={5} patternUnits="userSpaceOnUse"><rect width={5} height={5} fill={`url(#${gid}-m)`} /><path d="M5,0 L0,0 L0,5" fill="none" stroke="hsl(0 70% 60% / .5)" strokeWidth={0.18} /></pattern>
        </defs>
        <rect width={W} height={H} fill={`url(#${gid}-M)`} />
        <path d={`M0,${Y(0)} L1,${Y(0)} L1,${Y(1)} L6,${Y(1)} L6,${Y(0)} L7,${Y(0)}`} fill="none" stroke="currentColor" className="text-foreground" strokeWidth={0.35} />
        <path d={d} fill="none" stroke="currentColor" className="text-foreground" strokeWidth={0.5} strokeLinejoin="round" />
        <text x={8} y={4.5} fontSize={4} fill="currentColor" className="text-foreground" fontWeight={700}>{lead}</text>
      </svg>
    </div>
  );
}
function PeEcgTool() {
  const [f, setF] = useState<V.PeEcgFeatures>(ECG_PRESETS.strain);
  const set = <K extends keyof V.PeEcgFeatures>(k: K, v: V.PeEcgFeatures[K]) => setF({ ...f, [k]: v });
  const present = new Set<string>([
    ...(f.hr > 100 && !f.af ? ['tachy'] : []), ...(f.twiV1V4 || f.rbbb !== 'none' ? ['twiV1'] : []), ...(f.steAvr ? ['steAvr'] : []), ...(f.twiV1V4 ? ['twiV1V4'] : []),
    ...(f.s1q3t3 ? ['s1q3t3'] : []), ...(f.af ? ['af'] : []), ...(f.rbbb === 'incomplete' ? ['irbbb'] : []), ...(f.rbbb === 'complete' ? ['crbbb'] : []),
  ]);
  return (
    <Frame id="pe-ecg" title="The ECG in acute PE" sub="Generated leads at 25 mm/s and 10 mm/mV with a 1 mV calibration pulse. Toggle each right-heart strain sign and see how often it occurs." src={['vt-shopp2015', 'vt-qaddoura2017', 'vt-esc2019']}>
      <Chips label="Patterns" onPick={(k) => setF(ECG_PRESETS[k])} items={[{ v: 'normal', l: 'Normal' }, { v: 'tachy', l: 'Sinus tachycardia only' }, { v: 'strain', l: 'RV strain' }, { v: 'severe', l: 'Shock pattern' }]} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Slider label="Heart rate" value={f.hr} min={50} max={160} unit="/min" onChange={(v) => set('hr', v)} />
        <Segmented label="Right bundle branch block" value={f.rbbb} onChange={(v) => set('rbbb', v)} options={[{ v: 'none', l: 'None' }, { v: 'incomplete', l: 'Incomplete' }, { v: 'complete', l: 'Complete' }]} />
      </div>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
        <Toggle label="S1Q3T3" hint="S in I, Q and inverted T in III" on={f.s1q3t3} onChange={(v) => set('s1q3t3', v)} />
        <Toggle label="T inversion V1-V4" on={f.twiV1V4} onChange={(v) => set('twiV1V4', v)} />
        <Toggle label="ST elevation in aVR" on={f.steAvr} onChange={(v) => set('steAvr', v)} />
        <Toggle label="Right axis deviation" on={f.rad} onChange={(v) => set('rad', v)} />
        <Toggle label="Atrial fibrillation" on={f.af} onChange={(v) => set('af', v)} />
      </div>
      <div className="mt-3 overflow-x-auto">
        <div className="grid min-w-[520px] grid-cols-4 gap-1">
          {V.ECG_LEADS.map((l) => <EcgPanel key={l} lead={l} f={f} />)}
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[320px] text-sm" aria-live="polite">
          <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Finding</th><th>In acute PE</th><th>OR collapse/death</th></tr></thead>
          <tbody>
            {V.PE_ECG_STATS.map((r) => (
              <tr key={r.key} className={cn('border-t', present.has(r.key) ? 'font-semibold' : 'text-muted-foreground')}>
                <td className="py-1">{present.has(r.key) ? '● ' : ''}{r.label}</td>
                <td><div className="flex items-center gap-2"><div className="h-2 rounded bg-primary/70" style={{ width: `${r.prev * 1.6}px` }} /><span className="tabular-nums">{r.prev}%</span></div></td>
                <td className="tabular-nums">{r.or === null ? '—' : r.or.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Pooled from 45 studies (8,209 patients). S1Q3T3 appears in only about a quarter of PEs, so its absence never excludes PE; the ECG earns its place by pointing to other diagnoses and by flagging RV strain. Right axis deviation predicted in-hospital death (OR 3.24) in a separate meta-analysis.</p>
    </Frame>
  );
}

export const TOOLS_VTE: Record<string, () => ReactElement> = {
  'wells-dvt': () => <WellsDvtTool />,
  'ddimer-adjust': () => <DdimerTool />,
  'anticoag-duration': () => <DurationTool />,
  'doac-switch': () => <DoacTool />,
  'pe-pretest': () => <PePretestTool />,
  'pe-severity': () => <PeSeverityTool />,
  'lysis-check': () => <LysisTool />,
  'pe-ecg': () => <PeEcgTool />,
};
