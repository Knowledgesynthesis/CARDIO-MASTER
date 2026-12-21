/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Frame, Stat } from './Frame';
import { Sorter, type SortItem } from './Kit';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Button } from '@/components/ui/Button';
import { Plot } from '@/components/ui/Plot';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as V from '@/lib/clinical/vascular';

/* ───────────────────────── shared bits */
const BLUE = 'hsl(215 75% 55%)';
const RED = 'hsl(0 70% 52%)';
const GREEN = 'hsl(150 60% 40%)';
const AMBER = 'hsl(38 92% 50%)';
const VIOLET = 'hsl(265 60% 58%)';
const TEAL = 'hsl(175 70% 40%)';

function Chips<K extends string>({ items, onPick, label }: { items: { v: K; l: string }[]; onPick: (v: K) => void; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="text-xs text-muted-foreground">{label}:</span>
      {items.map((p) => (
        <button key={p.v} type="button" onClick={() => onPick(p.v)} className="rounded-full border px-2.5 py-1 text-xs font-medium transition hover:border-primary hover:bg-primary/5">{p.l}</button>
      ))}
    </div>
  );
}

function Check({ label, on, onChange, pts }: { label: string; on: boolean; onChange: (v: boolean) => void; pts?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className={cn('flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition', on ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>
      <span className="min-w-0">{label}</span>
      {pts && <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums', on ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>{pts}</span>}
    </button>
  );
}

function usePrefersReducedMotion() {
  const [r] = useState(() => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  return r;
}

/* ═════════════════════════ 1. BP category grid + treatment walker */
const CAT_COL: Record<V.BpCat, string> = { normal: GREEN, elevated: AMBER, stage1: 'hsl(25 90% 52%)', stage2: RED };
type BpPreset = 'young' | 'prevent' | 'diab' | 'stage2' | 'severe';
const BP_PRESETS: Record<BpPreset, { sbp: number; dbp: number; cvd: boolean; dm: boolean; ckd: boolean; risk: number }> = {
  young: { sbp: 134, dbp: 78, cvd: false, dm: false, ckd: false, risk: 2.1 },
  prevent: { sbp: 136, dbp: 84, cvd: false, dm: false, ckd: false, risk: 9.4 },
  diab: { sbp: 132, dbp: 76, cvd: false, dm: true, ckd: true, risk: 6 },
  stage2: { sbp: 152, dbp: 94, cvd: false, dm: false, ckd: false, risk: 6.5 },
  severe: { sbp: 188, dbp: 112, cvd: false, dm: false, ckd: false, risk: 12 },
};
function BpGridTool() {
  const [sbp, setSbp] = useState(136);
  const [dbp, setDbp] = useState(84);
  const [cvd, setCvd] = useState(false);
  const [dm, setDm] = useState(false);
  const [ckd, setCkd] = useState(false);
  const [risk, setRisk] = useState(9.4);
  const cat = V.bpCategory(sbp, dbp);
  const esc = V.escCategory(sbp, dbp);
  const dec = V.treatDecision({ sbp, dbp, cvd, diabetes: dm, ckd, prevent10: risk });
  const severe = V.isSevere(sbp, dbp);
  const pick = (k: BpPreset) => { const p = BP_PRESETS[k]; setSbp(p.sbp); setDbp(p.dbp); setCvd(p.cvd); setDm(p.dm); setCkd(p.ckd); setRisk(p.risk); };
  // grid: x = DBP 60-130, y = SBP 100-200
  const W = 360, H = 260, L = 44, B = 34, T = 10, R = 10;
  const sx = (d: number) => L + ((V.clamp(d, 60, 130) - 60) / 70) * (W - L - R);
  const sy = (s: number) => H - B - ((V.clamp(s, 100, 200) - 100) / 100) * (H - B - T);
  const zones: { x0: number; x1: number; y0: number; y1: number; c: string; l: string }[] = [
    { x0: 60, x1: 130, y0: 140, y1: 200, c: RED, l: 'Stage 2' },
    { x0: 90, x1: 130, y0: 100, y1: 140, c: RED, l: '' },
    { x0: 60, x1: 90, y0: 130, y1: 140, c: 'hsl(25 90% 52%)', l: 'Stage 1' },
    { x0: 80, x1: 90, y0: 100, y1: 130, c: 'hsl(25 90% 52%)', l: '' },
    { x0: 60, x1: 80, y0: 120, y1: 130, c: AMBER, l: 'Elevated' },
    { x0: 60, x1: 80, y0: 100, y1: 120, c: GREEN, l: 'Normal' },
  ];
  return (
    <Frame id="bp-grid" title="Where does this BP fall, and what next?" sub="2025 AHA/ACC categories on a systolic × diastolic grid, then the drug-start rule with PREVENT risk" src={['vs-bp2025-ttk', 'vs-bp2025-review', 'vs-esc2024htn']}>
      <Chips label="Patients" onPick={pick} items={[{ v: 'young', l: 'Stage 1, low risk' }, { v: 'prevent', l: 'Stage 1, PREVENT 9%' }, { v: 'diab', l: 'Diabetes + CKD' }, { v: 'stage2', l: 'Stage 2' }, { v: 'severe', l: '188/112, no symptoms' }]} />
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`BP ${sbp}/${dbp} plotted: ${V.BP_CAT_LABEL[cat]}`}>
            {zones.map((z, i) => (
              <g key={i}>
                <rect x={sx(z.x0)} y={sy(z.y1)} width={sx(z.x1) - sx(z.x0)} height={sy(z.y0) - sy(z.y1)} fill={z.c} fillOpacity={0.18} />
                {z.l && <text x={sx(z.x0) + 4} y={sy(z.y1) + 13} fontSize={11} fill={z.c} fontWeight={600}>{z.l}</text>}
              </g>
            ))}
            <line x1={sx(60)} x2={sx(130)} y1={sy(180)} y2={sy(180)} stroke={RED} strokeDasharray="4 3" />
            <text x={sx(128)} y={sy(180) - 3} fontSize={9} textAnchor="end" fill={RED}>severe &gt;180/120</text>
            <g className="text-muted-foreground" fontSize={10} fill="currentColor">
              {[60, 70, 80, 90, 100, 110, 120, 130].map((d) => <text key={d} x={sx(d)} y={H - B + 13} textAnchor="middle">{d}</text>)}
              {[100, 120, 130, 140, 160, 180, 200].map((s) => <text key={s} x={L - 4} y={sy(s) + 3} textAnchor="end">{s}</text>)}
              <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle">Diastolic (mmHg)</text>
              <text x={12} y={(T + H - B) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(T + H - B) / 2})`}>Systolic (mmHg)</text>
            </g>
            <circle cx={sx(dbp)} cy={sy(sbp)} r={7} fill={CAT_COL[cat]} stroke="hsl(var(--background))" strokeWidth={2} />
          </svg>
          <p className="text-xs text-muted-foreground">The higher category of systolic or diastolic wins. ESC 2024 calls this BP <b>{esc}</b> (non-elevated &lt;120/70, elevated 120-139/70-89, hypertension ≥140/90).</p>
        </div>
        <div className="space-y-2">
          <Slider label="Systolic (average of ≥2 readings on ≥2 occasions)" value={sbp} min={90} max={220} unit=" mmHg" onChange={setSbp} />
          <Slider label="Diastolic" value={dbp} min={50} max={130} unit=" mmHg" onChange={setDbp} />
          <Slider label="PREVENT 10-year total CVD risk" value={risk} min={0} max={30} step={0.1} unit="%" onChange={setRisk} hint="Calculate it in the coronary domain's PREVENT tool" />
          <div className="grid grid-cols-3 gap-1.5">
            <Toggle label="Clinical CVD" on={cvd} onChange={setCvd} />
            <Toggle label="Diabetes" on={dm} onChange={setDm} />
            <Toggle label="CKD" on={ckd} onChange={setCkd} />
          </div>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        {severe ? (
          <Verdict tone="stop" title={`${sbp}/${dbp}: severe hypertension (>180/120)`}>Look for acute target-organ damage (brain, arteries, retina, kidney, heart). None: evaluate and treat as an outpatient by restarting or intensifying oral drugs, with follow-up within days; no IV or "as-needed" doses to drop the number. Damage present: hypertensive emergency (see the emergency tool).</Verdict>
        ) : (
          <Verdict tone={dec.start === 'now' ? 'warn' : dec.start === 'after-lifestyle' ? 'info' : 'ok'} title={`${V.BP_CAT_LABEL[cat]}: ${dec.start === 'now' ? 'start drug therapy' : dec.start === 'after-lifestyle' ? 'lifestyle 3-6 months first' : 'lifestyle only'}`}>
            <p>{dec.why}</p>
            <p className="mt-1"><b>Regimen:</b> {dec.regimen}</p>
            <p className="mt-1"><b>Target:</b> {dec.target}. Check UACR in everyone with hypertension.</p>
          </Verdict>
        )}
      </div>
    </Frame>
  );
}

/* ═════════════════════════ 2. Measurement: spot the error */
function BpMeasureTool() {
  const [on, setOn] = useState<Record<string, boolean>>({ talk: true, legs: true, smallCuff: true });
  const [arm, setArm] = useState(38);
  const [trueSbp, setTrueSbp] = useState(128);
  const bias = V.measurementBias(on);
  const cuffName = V.cuffFor(arm);
  const smallCuffWarn = arm > 34 && !on.smallCuff;
  const seen = [trueSbp + bias.lo, trueSbp + bias.hi];
  const catLo = V.bpCategory(seen[0], 70), catHi = V.bpCategory(seen[1], 70);
  const toggle = (k: string) => setOn((o) => ({ ...o, [k]: !o[k] }));
  // scene
  const Sx = 320, Sy = 190;
  return (
    <Frame id="bp-measure" title="Spot the measurement error" sub="Each error you switch on adds the bias reported in a systematic review of 328 studies; fix them all for a true reading" src={['vs-kallioinen2017', 'vs-muntner2019']}>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <svg viewBox={`0 0 ${Sx} ${Sy}`} className="h-auto w-full" role="img" aria-label="Seated patient having BP measured">
            <rect x={60} y={150} width={140} height={8} fill="currentColor" className="text-muted-foreground" opacity={0.4} />
            {/* chair back */}
            <rect x={56} y={on.back ? 150 : 70} width={8} height={on.back ? 8 : 88} fill="currentColor" className="text-muted-foreground" opacity={0.6} />
            {/* torso */}
            <line x1={on.back ? 105 : 72} y1={70} x2={92} y2={148} stroke={BLUE} strokeWidth={10} strokeLinecap="round" />
            <circle cx={on.back ? 108 : 76} cy={52} r={16} fill={BLUE} opacity={0.85} />
            {on.talk && <text x={on.back ? 128 : 96} y={38} fontSize={12} fill={RED}>“…and then”</text>}
            {/* legs */}
            {on.legs
              ? <path d="M92 150 L150 140 L120 176 M92 150 L150 160 L160 182" stroke={BLUE} strokeWidth={8} fill="none" strokeLinecap="round" />
              : <path d="M92 150 L150 150 L150 182 M96 154 L156 154 L158 182" stroke={BLUE} strokeWidth={8} fill="none" strokeLinecap="round" />}
            {/* arm and table */}
            {!on.armLow && !on.armFree && <rect x={150} y={96} width={110} height={6} fill="currentColor" className="text-muted-foreground" opacity={0.5} />}
            <path d={on.armLow ? 'M88 84 L100 130 L150 140' : on.armFree ? 'M88 84 L140 88 L200 70' : 'M88 84 L140 92 L220 92'} stroke={BLUE} strokeWidth={7} fill="none" strokeLinecap="round" />
            <rect x={on.armLow ? 92 : 112} y={on.armLow ? 98 : 80} width={on.smallCuff ? 16 : 26} height={14} rx={3} fill={on.smallCuff ? RED : GREEN} opacity={0.85} />
            {on.bladder && <text x={110} y={128} fontSize={11} fill={RED}>full bladder</text>}
            {on.caffeine && <text x={230} y={86} fontSize={14}>☕</text>}
            {on.rest && <text x={230} y={120} fontSize={11} fill={RED}>just walked in</text>}
            <text x={250} y={170} fontSize={10} fill="currentColor" className="text-muted-foreground">heart level</text>
            <line x1={70} x2={300} y1={92} y2={92} stroke={TEAL} strokeDasharray="3 3" />
          </svg>
          <Slider label="Mid-upper-arm circumference" value={arm} min={18} max={56} unit=" cm" onChange={setArm} hint={`Correct cuff: ${cuffName}`} />
          {smallCuffWarn && <p className="mt-1 text-xs text-amber-600">This arm needs a large cuff; the standard adult cuff is too small (switch on the error to see its effect).</p>}
        </div>
        <div className="space-y-1.5">
          {V.MEAS_ERRORS.map((e) => <Check key={e.key} label={e.label} on={!!on[e.key]} onChange={() => toggle(e.key)} pts={`+${e.lo}${e.hi !== e.lo ? `-${e.hi}` : ''}`} />)}
          <Slider label="True resting systolic" value={trueSbp} min={100} max={160} unit=" mmHg" onChange={setTrueSbp} />
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="True SBP" value={`${trueSbp}`} />
        <Stat label="Measured SBP" value={bias.hi === 0 ? `${trueSbp}` : `${Math.round(seen[0])}-${Math.round(seen[1])}`} tone={bias.hi ? RED : GREEN} />
        <Stat label="Errors on" value={Object.values(on).filter(Boolean).length} />
      </div>
      <div className="mt-2">
        {bias.hi === 0
          ? <Verdict tone="ok" title="Clean measurement">Seated with back supported, feet flat, arm supported at heart level, correct cuff on bare skin, 3-5 minutes of quiet rest, empty bladder, no talking; average 2 or more readings on 2 or more occasions, and confirm with home or ambulatory BP.</Verdict>
          : <Verdict tone="warn" title={`Reading inflated by ${bias.lo} to ${bias.hi} mmHg`}>
              {V.BP_CAT_LABEL[V.bpCategory(trueSbp, 70)]} becomes {catLo === catHi ? V.BP_CAT_LABEL[catLo] : `${V.BP_CAT_LABEL[catLo]} to ${V.BP_CAT_LABEL[catHi]}`}. Effects are study ranges and do not add exactly in a real patient, but they push the same way: a sloppy reading can start an unneeded drug.
            </Verdict>}
      </div>
      <details className="mt-3 rounded-xl border p-3 text-sm">
        <summary className="cursor-pointer font-medium">Home and ambulatory values that match office values</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-xs">
            <thead><tr className="border-b"><th className="py-1">Office</th><th>Home</th><th>Daytime ABPM</th><th>Nighttime ABPM</th><th>24-h ABPM</th></tr></thead>
            <tbody className="tabular-nums">
              {[['120/80', '120/80', '120/80', '100/65', '115/75'], ['130/80', '130/80', '130/80', '110/65', '125/75'], ['140/90', '135/85', '135/85', '120/70', '130/80'], ['160/100', '145/90', '145/90', '140/85', '145/90']].map((r) => (
                <tr key={r[0]} className="border-b last:border-0">{r.map((c, i) => <td key={i} className="py-1">{c}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">White-coat hypertension: high office, normal out-of-office. Masked hypertension: normal office, high out-of-office (higher risk). Cuffless devices are not recommended for diagnosis or titration.</p>
      </details>
    </Frame>
  );
}

/* ═════════════════════════ 3. Hypertensive emergency: target trajectory + drug choice */
type DrugKey = 'nicardipine' | 'clevidipine' | 'labetalol' | 'esmolol' | 'ntg' | 'nitroprusside' | 'hydralazine' | 'phentolamine';
const DRUGS: Record<DrugKey, { name: string; dose: string; onset: string; bad: Partial<Record<V.Emerg, string>>; ci: string }> = {
  nicardipine: { name: 'Nicardipine', dose: '5 mg/h IV; +2.5 mg/h every 15 min (every 5 min for faster effect); max 15 mg/h', onset: 'Falls within minutes; about half the effect by 45 min', ci: 'Advanced aortic stenosis', bad: { dissection: 'A vasodilator alone causes reflex tachycardia and raises dP/dt: give an IV beta-blocker first.' } },
  clevidipine: { name: 'Clevidipine', dose: '1-2 mg/h IV; double every 90 s at first, then smaller steps every 5-10 min; most respond at 4-6 mg/h; ≤1000 mL (average 21 mg/h) per 24 h', onset: '2-4 min; offset 5-15 min', ci: 'Soy or egg allergy, defective lipid metabolism, severe aortic stenosis', bad: { dissection: 'Vasodilator before beta-blockade: reflex tachycardia. Add it only after HR is controlled.' } },
  labetalol: { name: 'Labetalol', dose: '20 mg IV over 2 min, then 40 or 80 mg every 10 min to 300 mg total; or 2 mg/min infusion', onset: 'Maximum effect within 5 min of each injection', ci: 'Asthma, overt heart failure, heart block >1st degree, cardiogenic shock, severe bradycardia', bad: { edema: 'Beta-blockade depresses contractility in acute pulmonary edema from LV failure: use nitroglycerin or a vasodilator.', pheo: 'Beta-blockade before alpha-blockade can leave alpha-mediated vasoconstriction unopposed: phentolamine first.' } },
  esmolol: { name: 'Esmolol', dose: '500 mcg/kg over 1 min, then 50 mcg/kg/min; hypertension may need 250-300 mcg/kg/min (immediate control: 1 mg/kg then 150 mcg/kg/min)', onset: 'Steady state ~5 min; half-life ~9 min', ci: 'Severe bradycardia, heart block >1st degree, sick sinus, decompensated HF, cardiogenic shock', bad: { edema: 'Decompensated heart failure is a contraindication.', pheo: 'Never beta-blockade before alpha-blockade in catecholamine excess.' } },
  ntg: { name: 'Nitroglycerin', dose: '5 mcg/min IV; +5 mcg/min every 3-5 min; above 20 mcg/min, steps of 10-20', onset: 'Minutes', ci: 'PDE-5 inhibitor or riociguat use', bad: { ich: 'A venodilator that can raise intracranial pressure; not used in ICH.', dissection: 'Not an anti-impulse drug; reflex tachycardia.' } },
  nitroprusside: { name: 'Nitroprusside', dose: '0.3 mcg/kg/min; titrate after ≥5 min; max 10 mcg/kg/min for as short a time as possible; eGFR <30 keep mean <3 mcg/kg/min', onset: '1-2 min; offset 1-10 min', ci: 'Boxed warning: precipitous hypotension and cyanide toxicity; contraindicated in pregnancy (2025)', bad: { preeclampsia: 'Contraindicated in pregnancy (fetal cyanide; 2025 list).', ich: 'Raises intracranial pressure; avoid.', acs: 'Can cause coronary steal; nitroglycerin preferred in ACS.' } },
  hydralazine: { name: 'Hydralazine', dose: 'Label 20-40 mg IV/IM, repeat as needed (obstetric protocols use smaller IV doses)', onset: 'Maximum fall at 10-80 min: unpredictable', ci: 'Coronary artery disease, rheumatic mitral disease', bad: { acs: 'Reflex tachycardia; contraindicated with coronary artery disease.', dissection: 'Reflex tachycardia raises aortic wall stress.' } },
  phentolamine: { name: 'Phentolamine', dose: '5 mg IV (children 1 mg), repeat as needed', onset: '1-2 min', ci: 'MI, coronary insufficiency, angina', bad: { acs: 'Contraindicated with coronary insufficiency.' } },
};
const EMERG_LIST: { v: V.Emerg; l: string; best: DrugKey[]; note: string }[] = [
  { v: 'none', l: 'Encephalopathy, AKI or retinopathy', best: ['nicardipine', 'clevidipine', 'labetalol'], note: 'No compelling condition: fall of no more than 25% in the first hour, 160/100 over the next 2-6 h, then SBP 130-140 over 24-48 h. Too fast risks watershed brain, kidney and heart ischemia because autoregulation has shifted right.' },
  { v: 'dissection', l: 'Acute aortic dissection', best: ['esmolol', 'labetalol'], note: 'Beta-blocker FIRST to HR 60-80, then add a vasodilator to SBP <120 mmHg (2022 ACC/AHA; the 2025 summary says within the first hour, many protocols aim for 20 min). Opiates for pain.' },
  { v: 'acs', l: 'Acute coronary syndrome', best: ['ntg', 'esmolol', 'labetalol'], note: 'SBP <140 in the first hour. Nitroglycerin and a beta-blocker unless HF, shock or bradycardia. Avoid hydralazine.' },
  { v: 'edema', l: 'Acute HF with pulmonary edema', best: ['ntg', 'nitroprusside', 'clevidipine'], note: 'SBP <140 in the first hour with vasodilators plus loop diuretic; avoid beta-blockers in decompensated HF.' },
  { v: 'ich', l: 'Intracerebral hemorrhage', best: ['nicardipine', 'clevidipine', 'labetalol'], note: '2025: SBP 150-220 at presentation → lower to 130-139 and hold ≥7 days; withhold if <130. Smooth titration; avoid big swings.' },
  { v: 'stroke-lysis', l: 'Ischemic stroke, lysis planned', best: ['labetalol', 'nicardipine', 'clevidipine'], note: 'Below 185/110 before thrombolysis, below 180/105 for 24 h after. After successful thrombectomy, SBP <140 is harmful.' },
  { v: 'stroke-nolysis', l: 'Ischemic stroke, no lysis', best: ['labetalol', 'nicardipine'], note: 'Permissive: treat only above 220/120, then about 15% over the first 24 h (2019 AHA/ASA threshold, from memory).' },
  { v: 'preeclampsia', l: 'Severe preeclampsia / eclampsia', best: ['labetalol', 'hydralazine'], note: '≥160/110 confirmed within 15 min → treat within 30-60 min: IV labetalol, IV hydralazine or oral immediate-release nifedipine. Magnesium for seizure prophylaxis. Avoid nitroprusside, ACE inhibitors and ARBs.' },
  { v: 'pheo', l: 'Pheochromocytoma / sympathomimetic', best: ['phentolamine', 'nicardipine', 'clevidipine'], note: 'Alpha-blockade (phentolamine) first; beta-blocker only after alpha-blockade. Cocaine or amphetamine: benzodiazepines first.' },
];
function HtnEmergencyTool() {
  const [kind, setKind] = useState<V.Emerg>('none');
  const [sbp0, setSbp0] = useState(220);
  const [drug, setDrug] = useState<DrugKey>('nicardipine');
  const e = EMERG_LIST.find((x) => x.v === kind) ?? EMERG_LIST[0];
  const ms = V.emergencyTargets(kind, sbp0);
  const d = DRUGS[drug];
  const wrong = d.bad[kind];
  const isBest = e.best.includes(drug);
  const tone: Tone = wrong ? 'stop' : isBest ? 'ok' : 'warn';
  const h1 = ms.find((m) => m.t === 1);
  const drop1 = h1 ? V.pctDrop(sbp0, h1.sbp) : null;
  const yMax = Math.max(sbp0, 200) + 10;
  return (
    <Frame id="htn-emergency" title="Hypertensive emergency: how fast, how far, with what" sub="Pick the target-organ emergency; see the 48-hour SBP path, then choose a drug and dose" src={['vs-aanp', 'vs-bp2025-review', 'vs-acute2024', 'vs-aorta2022']}>
      <div className="grid gap-2 sm:grid-cols-3">
        {EMERG_LIST.map((x) => (
          <button key={x.v} type="button" onClick={() => setKind(x.v)} aria-pressed={kind === x.v}
            className={cn('rounded-xl border px-2.5 py-1.5 text-left text-xs font-medium transition sm:text-sm', kind === x.v ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>{x.l}</button>
        ))}
      </div>
      <div className="mt-3"><Slider label="Presenting systolic" value={sbp0} min={150} max={260} unit=" mmHg" onChange={setSbp0} /></div>
      <div className="mt-2 min-w-0">
        <Plot w={380} h={230} x={[0, 48]} y={[100, yMax]} xLabel="Hours" yLabel="Target SBP (mmHg)" xTicks={[0, 1, 6, 12, 24, 36, 48]} yTicks={[120, 140, 160, 180, 200, 220, 240, 260].filter((v) => v <= yMax)} title={`Target SBP path for ${e.l}`}>
          {(sx, sy) => {
            // soft x scale: stretch the first 6 h visually by using sqrt-like mapping through points
            const pts: [number, number][] = ms.map((m) => [m.t, m.sbp]);
            return (
              <g>
                <path d={pathOf(pts, sx, sy)} stroke={VIOLET} strokeWidth={3} fill="none" />
                {ms.map((m, i) => (
                  <g key={i}>
                    <circle cx={sx(m.t)} cy={sy(m.sbp)} r={4} fill={VIOLET} />
                    {i > 0 && <text x={Math.min(sx(m.t) + 4, 300)} y={sy(m.sbp) - 6 - (i % 2) * 11} fontSize={9.5} fill="currentColor">{m.label}</text>}
                  </g>
                ))}
                {kind === 'none' && <line x1={sx(0)} x2={sx(48)} y1={sy(sbp0 * 0.75)} y2={sy(sbp0 * 0.75)} stroke={RED} strokeDasharray="4 3" opacity={0.7} />}
              </g>
            );
          }}
        </Plot>
        <p className="text-xs text-muted-foreground">{e.note}{drop1 !== null && kind === 'none' ? ` From ${sbp0}, the hour-1 floor is ${Math.round(sbp0 * 0.75)} mmHg (−25%; dashed red).` : ''}</p>
      </div>
      <div className="mt-3">
        <Segmented<DrugKey> label="Drug" value={drug} onChange={setDrug} options={(Object.keys(DRUGS) as DrugKey[]).map((k) => ({ v: k, l: DRUGS[k].name }))} />
        <div className="mt-2">
          <Verdict tone={tone} title={wrong ? `${d.name}: wrong choice here` : isBest ? `${d.name}: a first-line choice for ${e.l.toLowerCase()}` : `${d.name}: usable, not first choice here`}>
            {wrong && <p className="mb-1 font-medium">{wrong}</p>}
            <p><b>Dose:</b> {d.dose}</p>
            <p><b>Onset:</b> {d.onset}</p>
            <p><b>Avoid in:</b> {d.ci}</p>
            {!isBest && <p className="mt-1">Preferred here: {e.best.map((k) => DRUGS[k].name).join(', ')}.</p>}
          </Verdict>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Severe hypertension (&gt;180/120) without new organ damage is not an emergency: no IV pushes or as-needed oral doses to lower the number; restart or intensify home drugs and arrange follow-up.</p>
      </div>
    </Frame>
  );
}

/* ═════════════════════════ 4. Primary aldosteronism screen */
const PA_WHO: { k: string; l: string }[] = [
  { k: 'resistant', l: 'Resistant hypertension (any potassium)' },
  { k: 'hypoK', l: 'Hypokalemia, spontaneous or diuretic-induced' },
  { k: 'osa', l: 'Obstructive sleep apnea' },
  { k: 'adrenal', l: 'Incidental adrenal mass' },
  { k: 'family', l: 'Family history of early hypertension or stroke <40 y' },
  { k: 'stage2', l: 'Stage 2 hypertension' },
];
function AldoScreenTool() {
  const [who, setWho] = useState<Record<string, boolean>>({ resistant: true });
  const [aldo, setAldo] = useState(22);
  const [aUnit, setAUnit] = useState<'ngdl' | 'pmol'>('ngdl');
  const [renin, setRenin] = useState(0.3);
  const [rUnit, setRUnit] = useState<'pra' | 'drc'>('pra');
  const [mra, setMra] = useState(false);
  const [bb, setBb] = useState(false);
  const [lowK, setLowK] = useState(false);
  const aNg = V.aldoToNgdl(aldo, aUnit);
  const pra = V.reninToPra(renin, rUnit);
  const res = V.arr(aNg, pra);
  const class1 = ['resistant', 'hypoK', 'osa', 'adrenal', 'family'].some((k) => who[k]);
  const switchA = (u: 'ngdl' | 'pmol') => { if (u !== aUnit) { setAldo(u === 'pmol' ? Math.round(aldo * V.PMOL_PER_NGDL) : Math.round((aldo / V.PMOL_PER_NGDL) * 10) / 10); setAUnit(u); } };
  const switchR = (u: 'pra' | 'drc') => { if (u !== rUnit) { setRenin(u === 'drc' ? Math.round(renin * 8.2 * 10) / 10 : Math.round((renin / 8.2) * 100) / 100); setRUnit(u); } };
  return (
    <Frame id="aldo-screen" title="Screen for primary aldosteronism" sub="Who to test (2025 AHA/ACC; Endocrine Society 2025) and how to read the aldosterone-to-renin ratio across units" src={['vs-bp2025-cases', 'vs-bp2025-review', 'vs-endo2025', 'vs-endo2025-fig', 'vs-arr-criteria']}>
      <div className="grid gap-1.5 sm:grid-cols-2">{PA_WHO.map((w) => <Check key={w.k} label={w.l} on={!!who[w.k]} onChange={(v) => setWho((o) => ({ ...o, [w.k]: v }))} />)}</div>
      <div className="mt-2">
        <Verdict tone={class1 ? 'warn' : who.stage2 ? 'info' : 'info'} title={class1 ? 'Screen: 2025 AHA/ACC class 1 indication' : who.stage2 ? 'Screening may be considered (stage 2 hypertension)' : 'No specific indication ticked'}>
          The Endocrine Society 2025 guideline suggests screening everyone with hypertension; primary aldosteronism causes about 5-10% of hypertension and up to 20% of resistant hypertension, and most patients have a normal potassium.
        </Verdict>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <Segmented label="Aldosterone unit" value={aUnit} onChange={switchA} options={[{ v: 'ngdl', l: 'ng/dL' }, { v: 'pmol', l: 'pmol/L' }]} />
          <Slider label="Plasma aldosterone" value={aldo} min={0} max={aUnit === 'ngdl' ? 60 : 1660} step={aUnit === 'ngdl' ? 0.5 : 10} unit={aUnit === 'ngdl' ? ' ng/dL' : ' pmol/L'} onChange={setAldo} />
          <Segmented label="Renin assay" value={rUnit} onChange={switchR} options={[{ v: 'pra', l: 'Activity, ng/mL/h' }, { v: 'drc', l: 'Concentration, mU/L' }]} />
          <Slider label="Renin" value={renin} min={0} max={rUnit === 'pra' ? 5 : 40} step={rUnit === 'pra' ? 0.05 : 0.5} unit={rUnit === 'pra' ? ' ng/mL/h' : ' mU/L'} onChange={setRenin} hint={rUnit === 'drc' ? 'Converted at 8.2 mU/L per ng/mL/h (the Endocrine Society pairs PRA ≤1 with DRC ≤8.2); assay-specific' : undefined} />
        </div>
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Aldosterone" value={`${aNg.toFixed(1)}`} />
            <Stat label="PRA equiv." value={pra.toFixed(2)} />
            <Stat label="ARR" value={res.ratio} tone={res.positive ? RED : GREEN} />
          </div>
          <Toggle label="On spironolactone or eplerenone" on={mra} onChange={setMra} />
          <Toggle label="On a beta-blocker or clonidine" on={bb} onChange={setBb} />
          <Toggle label="Potassium low at draw" on={lowK} onChange={setLowK} />
        </div>
      </div>
      <div className="mt-3" aria-live="polite">
        <Verdict tone={res.positive ? 'stop' : 'ok'} title={res.positive ? `ARR ${res.ratio} with aldosterone ${aNg.toFixed(1)} ng/dL and suppressed renin: screen positive` : `ARR ${res.ratio}: screen negative by the common cutoff`}>
          <p>Common rule: ARR ≥30 (ng/dL per ng/mL/h) with aldosterone ≥10 ng/dL and PRA &lt;1 ng/mL/h. Cutoffs range from ≥20 (permissive) to ≥40 with aldosterone ≥20 (conservative); Endocrine Society 2025: aldosterone &gt;10 ng/dL (immunoassay; &gt;7.5 by LC-MS/MS) with PRA ≤1 ng/mL/h or DRC ≤8.2 mU/L, ARR &gt;20 (&gt;16 by LC-MS/MS).{res.floored ? ' Renin below 0.1 was floored at 0.1 to avoid an inflated ratio.' : ''}</p>
          {res.positive && <p className="mt-1">Next: suppression testing (for example seated saline infusion) unless the picture is unequivocal, then CT of the adrenals and adrenal vein sampling if surgery is an option. Unilateral disease: laparoscopic adrenalectomy; bilateral: MRA.</p>}
          {mra && <p className="mt-1">MRA raises renin and can mask PA: AHA/ACC sources advise holding ≥4 weeks before testing; the Endocrine Society 2025 advises not stopping it when that is unsafe; a still-suppressed renin on an MRA keeps the result interpretable.</p>}
          {bb && <p className="mt-1">Beta-blockers and central agonists suppress renin: false positives possible.</p>}
          {lowK && <p className="mt-1">Hypokalemia lowers aldosterone: correct potassium and repeat if negative.</p>}
        </Verdict>
      </div>
    </Frame>
  );
}

/* ═════════════════════════ 5. ADD-RS + D-dimer */
function AddRsTool() {
  const [sel, setSel] = useState<Record<string, boolean>>({ pain0: true, pain1: true });
  const [dd, setDd] = useState(380);
  const [hasDd, setHasDd] = useState(true);
  const score = V.addRs(sel);
  const out = V.advised(score, hasDd ? dd : null);
  const preset = (k: 'low' | 'marfan' | 'classic') => {
    if (k === 'low') { setSel({ pain0: true }); setDd(320); setHasDd(true); }
    if (k === 'marfan') { setSel({ cond0: true, pain0: true, pain2: true }); setDd(900); setHasDd(true); }
    if (k === 'classic') { setSel({ pain0: true, pain2: true, exam0: true, exam2: true }); setDd(2400); setHasDd(true); }
  };
  return (
    <Frame id="add-rs" title="Aortic Dissection Detection Risk Score + D-dimer" sub="One point per category with any feature (0-3), then the ADvISED rule-out" src={['vs-aorta2022', 'vs-advised']}>
      <Chips label="Patients" onPick={preset} items={[{ v: 'low', l: 'Abrupt pain only' }, { v: 'marfan', l: 'Marfan + tearing pain' }, { v: 'classic', l: 'Pulse deficit + AR murmur' }]} />
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {V.ADD_GROUPS.map((g) => {
          const hit = g.items.some((_, i) => sel[`${g.key}${i}`]);
          return (
            <div key={g.key} className={cn('rounded-xl border p-2', hit && 'border-primary')}>
              <div className="mb-1 flex items-center justify-between text-sm font-semibold"><span>{g.label}</span><span className="tabular-nums">{hit ? 1 : 0}</span></div>
              <div className="space-y-1">{g.items.map((it, i) => <Check key={it} label={it} on={!!sel[`${g.key}${i}`]} onChange={(v) => setSel((s) => ({ ...s, [`${g.key}${i}`]: v }))} />)}</div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <Slider label="D-dimer (FEU)" value={dd} min={0} max={3000} step={10} unit=" ng/mL" onChange={setDd} />
        <Toggle label="D-dimer resulted" on={hasDd} onChange={setHasDd} />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Stat label="ADD-RS" value={`${score} / 3`} tone={score >= 2 ? RED : score === 1 ? AMBER : GREEN} />
        <Stat label="Risk band" value={score === 0 ? 'Low' : score === 1 ? 'Moderate' : 'High'} />
      </div>
      <div className="mt-2"><Verdict tone={out.tone} title={out.title}>{out.body} A normal chest radiograph never excludes dissection. ESC 2024 uses the same score in a class I algorithm, with ECG-gated CT from neck to pelvis.</Verdict></div>
    </Frame>
  );
}

/* ═════════════════════════ 6. Dissection classifier on a zone map */
const ZONE_NAMES = ['Ascending (root to innominate)', 'Innominate to left carotid', 'Left carotid to left subclavian', 'Proximal descending (first half of T4)', 'Descending to T6', 'Descending T6 to celiac', 'Celiac', 'SMA', 'Renal arteries', 'Infrarenal aorta', 'Common iliac', 'External iliac'];
function DissectionTool() {
  const [entry, setEntry] = useState(0);
  const [prox, setProx] = useState(0);
  const [dist, setDist] = useState(9);
  const [mal, setMal] = useState(false);
  const [unk, setUnk] = useState(false);
  const c = V.classifyDissection(unk ? -1 : entry, prox, dist);
  const lo = Math.min(prox, dist), hi = Math.max(prox, dist);
  // schematic: candy-cane path with 12 segments
  const segPts: [number, number][] = [[150, 250], [150, 120], [175, 70], [215, 55], [255, 70], [270, 110], [270, 150], [270, 175], [270, 200], [270, 225], [270, 255], [255, 285], [245, 310]];
  const tem = `T: ${c.stanford === 'A' ? 'A' : c.stanford === 'B' ? 'B' : 'non-A non-B'} · E: entry ${unk ? 'unknown (E0)' : entry === 0 ? 'zone 0 (E1 if root)' : `zone ${entry}`} · M: ${mal ? 'malperfusion (M+)' : 'none (M0)'}`;
  const route = c.stanford === 'A'
    ? 'Emergency surgery (ascending ± arch replacement); with malperfusion, immediate ascending repair; transfer stable patients to a high-volume center. Anti-impulse therapy meanwhile.'
    : mal
      ? 'Complicated type B (malperfusion): intervention, endovascular (TEVAR) preferred when anatomy suits.'
      : 'Uncomplicated type B: anti-impulse medical therapy first; consider TEVAR if high-risk features (aorta >40 mm, false lumen >20-22 mm, entry >10 mm, growth >5 mm, refractory pain >12 h or hypertension on >3 drugs).';
  return (
    <Frame id="dissection-classify" title="Classify the dissection" sub="Set the entry tear and extent by aortic zone (SVS/STS 0-11): get Stanford, DeBakey, SVS/STS and TEM labels plus the route" src={['vs-aorta2022', 'vs-esc2024paad']}>
      <div className="grid gap-4 md:grid-cols-2">
        <svg viewBox="0 0 340 330" className="h-auto w-full" role="img" aria-label={`Aorta with dissection from zone ${lo} to ${hi}; Stanford ${c.stanford}`}>
          {segPts.slice(0, 12).map((p, i) => {
            const q = segPts[i + 1];
            const inFlap = i >= lo && i <= hi;
            return (
              <g key={i}>
                <line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={inFlap ? RED : 'hsl(var(--muted-foreground))'} strokeOpacity={inFlap ? 0.85 : 0.35} strokeWidth={20} strokeLinecap="round" />
                <text x={(p[0] + q[0]) / 2 + (i === 0 ? -34 : 16)} y={(p[1] + q[1]) / 2 + 4} fontSize={10} fill="currentColor">{i}</text>
              </g>
            );
          })}
          {!unk && (() => { const p = segPts[entry], q = segPts[entry + 1]; return <circle cx={(p[0] + q[0]) / 2} cy={(p[1] + q[1]) / 2} r={7} fill={AMBER} stroke="hsl(var(--background))" strokeWidth={2} />; })()}
          <text x={10} y={20} fontSize={11} fill="currentColor">● entry tear</text>
          <circle cx={4} cy={16} r={0} />
        </svg>
        <div className="space-y-2">
          <Slider label={`Entry tear zone: ${ZONE_NAMES[entry]}`} value={entry} min={0} max={11} onChange={(v) => setEntry(Math.round(Math.min(11, Math.max(0, v))))} />
          <Toggle label="Entry tear not identified" on={unk} onChange={setUnk} />
          <Slider label={`Proximal extent: zone ${prox}`} value={prox} min={0} max={11} onChange={(v) => setProx(Math.round(Math.min(11, Math.max(0, v))))} />
          <Slider label={`Distal extent: zone ${dist}`} value={dist} min={0} max={11} onChange={(v) => setDist(Math.round(Math.min(11, Math.max(0, v))))} />
          <Toggle label="Malperfusion (branch occlusion, ischemia)" on={mal} onChange={setMal} />
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Stanford" value={c.stanford} tone={c.stanford === 'A' ? RED : BLUE} />
        <Stat label="DeBakey" value={<span className="text-sm">{c.debakey}</span>} />
        <Stat label="SVS/STS" value={c.svs} />
        <Stat label="Extent" value={`${lo}→${hi}`} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{tem}. Stanford A = any ascending involvement, wherever the tear starts; DeBakey I = ascending entry extending beyond, II = ascending only, IIIa = descending entry above the diaphragm, IIIb = below it.</p>
      <div className="mt-2"><Verdict tone={c.stanford === 'A' ? 'stop' : mal ? 'warn' : 'info'} title={c.stanford === 'A' ? 'Type A: surgical emergency' : mal ? 'Complicated type B' : 'Type B'}>{route}</Verdict></div>
    </Frame>
  );
}

/* ═════════════════════════ 7. Aneurysm tracker */
const AORT: { v: V.Aortopathy; l: string }[] = [
  { v: 'tav', l: 'Ascending, tricuspid' }, { v: 'bav', l: 'Ascending, bicuspid' }, { v: 'marfan', l: 'Marfan root' }, { v: 'lds', l: 'Loeys-Dietz (TGFBR1/2)' }, { v: 'turner', l: 'Turner (ASI)' }, { v: 'aaa-m', l: 'AAA, man' }, { v: 'aaa-f', l: 'AAA, woman' },
];
function AneurysmTool() {
  const [kind, setKind] = useState<V.Aortopathy>('bav');
  const [d0, setD0] = useState(4.6);
  const [d1, setD1] = useState(4.9);
  const [d2, setD2] = useState(5.2);
  const [riskF, setRiskF] = useState(false);
  const [bsa, setBsa] = useState(1.4);
  const ms: V.Meas[] = [{ year: 0, cm: d0 }, { year: 1, cm: d1 }, { year: 2, cm: d2 }];
  const rate = V.growthRate(ms);
  const last1 = Math.round((d2 - d1) * 100) / 100;
  const thr = V.repairThreshold(kind);
  const isAAA = kind === 'aaa-m' || kind === 'aaa-f';
  const asi = V.asi(d2, bsa);
  let rule = ''; let tone: Tone = 'ok';
  if (kind === 'turner') {
    if (asi >= 2.5 && riskF) { rule = `ASI ${asi} cm/m² ≥2.5 with a risk factor: replacement reasonable (2a).`; tone = 'stop'; }
    else if (asi >= 2.5) { rule = `ASI ${asi} ≥2.5: surgery may be considered; required before pregnancy.`; tone = 'warn'; }
    else if (asi > 2.3) { rule = `ASI ${asi} >2.3: image at least yearly.`; tone = 'warn'; }
    else { rule = `ASI ${asi}: no risk factors → image every 5 years (children) or 10 years (adults).`; }
  } else if (d2 >= thr) { rule = `${d2} cm ≥ ${thr} cm: repair recommended (class 1).`; tone = 'stop'; }
  else if (isAAA && d2 - d1 >= 0.5) { rule = 'AAA growth ≥0.5 cm in 6 months: repair may be reasonable (2b).'; tone = 'warn'; }
  else if (!isAAA && (last1 >= 0.5 || (d1 - d0 >= 0.3 && d2 - d1 >= 0.3))) { rule = 'Growth ≥0.5 cm in 1 year or ≥0.3 cm/year for 2 consecutive years: surgery indicated (class 1).'; tone = 'stop'; }
  else if (kind === 'bav' && d2 >= 5.0 && riskF) { rule = 'Bicuspid 5.0-5.4 cm with a risk factor (family history of dissection, growth ≥0.3 cm/y, coarctation, root phenotype): surgery reasonable (2a).'; tone = 'warn'; }
  else if (kind === 'tav' && d2 >= 5.0) { rule = 'Tricuspid ≥5.0 cm: surgery reasonable by an experienced aortic team (2a).'; tone = 'warn'; }
  else if (kind === 'marfan' && d2 >= 4.5 && riskF) { rule = 'Marfan root ≥4.5 cm with risk features: surgery reasonable (2a).'; tone = 'warn'; }
  else if (kind === 'lds' && d2 >= 4.0 && riskF) { rule = 'Loeys-Dietz TGFBR2 ≥4.0 cm with high-risk features: surgery reasonable (2a; TGFBR1 2b).'; tone = 'warn'; }
  else rule = 'Below thresholds: surveillance.';
  let interval = '';
  if (isAAA) interval = d2 < 4.0 ? 'Ultrasound every 3 years (3.0-3.9 cm)' : (kind === 'aaa-m' ? d2 < 5.0 : d2 < 4.5) ? 'Ultrasound yearly' : 'Ultrasound every 6 months';
  else if (kind === 'marfan' || kind === 'lds') interval = 'TTE at diagnosis, at 6 months, then yearly if stable';
  else if (kind === 'turner') interval = asi > 2.3 ? 'At least yearly' : 'Every 5-10 years and before pregnancy';
  else interval = 'Repeat at 6-12 months, then every 6-24 months by diameter';
  const yMin = Math.min(d0, d1, d2, thr || 4) - 0.5, yMax = Math.max(d2, thr || 5) + 0.6;
  return (
    <Frame id="aneurysm-tracker" title="Aneurysm tracker" sub="Enter three yearly diameters; see the growth line against the repair threshold for the condition" src={['vs-aorta2022', 'vs-esc2024paad']}>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Condition">
        {AORT.map((a) => <button key={a.v} type="button" role="radio" aria-checked={kind === a.v} onClick={() => setKind(a.v)} className={cn('rounded-full border px-2.5 py-1 text-xs font-medium', kind === a.v ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>{a.l}</button>)}
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Slider label="Year 0" value={d0} min={3} max={7} step={0.1} unit=" cm" onChange={setD0} />
          <Slider label="Year 1" value={d1} min={3} max={7} step={0.1} unit=" cm" onChange={setD1} />
          <Slider label="Year 2 (latest)" value={d2} min={3} max={7} step={0.1} unit=" cm" onChange={setD2} />
          {kind === 'turner' && <Slider label="Body surface area" value={bsa} min={0.8} max={2.2} step={0.05} unit=" m²" onChange={setBsa} />}
          {['bav', 'marfan', 'lds', 'turner'].includes(kind) && <Toggle label={kind === 'turner' ? 'Risk factor: BAV, coarctation, hypertension or dilation' : 'High-risk feature present'} on={riskF} onChange={setRiskF} />}
        </div>
        <div className="min-w-0">
          <Plot w={340} h={210} x={[0, 2]} y={[Math.max(2, yMin), yMax]} xLabel="Year" yLabel="Diameter (cm)" xTicks={[0, 1, 2]} yTicks={[3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7].filter((v) => v >= yMin && v <= yMax)}>
            {(sx, sy) => (
              <g>
                {thr > 0 && <><line x1={sx(0)} x2={sx(2)} y1={sy(thr)} y2={sy(thr)} stroke={RED} strokeDasharray="5 3" /><text x={sx(2) - 2} y={sy(thr) - 4} fontSize={10} textAnchor="end" fill={RED}>repair {thr} cm</text></>}
                <path d={pathOf(ms.map((m) => [m.year, m.cm] as [number, number]), sx, sy)} stroke={BLUE} strokeWidth={3} fill="none" />
                {ms.map((m) => <circle key={m.year} cx={sx(m.year)} cy={sy(m.cm)} r={5} fill={BLUE} />)}
              </g>
            )}
          </Plot>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <Stat label="Mean growth" value={`${rate} cm/y`} tone={rate >= 0.3 ? RED : undefined} />
        <Stat label="Last year" value={`${last1} cm`} />
        <Stat label={kind === 'turner' ? 'ASI' : 'Threshold'} value={kind === 'turner' ? `${asi}` : `${thr} cm`} />
      </div>
      <div className="mt-2"><Verdict tone={tone} title={rule}>Next imaging: {interval}. Measure the root and ascending aorta inner-edge to inner-edge on ECG-gated CT or MRI. Keep BP below 130/80; avoid fluoroquinolones unless no alternative.</Verdict></div>
    </Frame>
  );
}

/* ═════════════════════════ 8. Anti-impulse simulator */
function AntiImpulseTool() {
  const [hr0, setHr0] = useState(112);
  const [sbp0, setSbp0] = useState(186);
  const [bbAt, setBbAt] = useState(-1);
  const [vdAt, setVdAt] = useState(-1);
  const reduced = usePrefersReducedMotion();
  const [t, setT] = useState(0);
  const [run, setRun] = useState(!reduced);
  const raf = useRef<number | null>(null);
  const last = useRef<number>(0);
  useEffect(() => {
    if (!run) return;
    const step = (ts: number) => {
      if (document.hidden) { last.current = ts; raf.current = requestAnimationFrame(step); return; }
      if (ts - last.current > 160) { last.current = ts; setT((x) => (x >= 60 ? 60 : x + 1)); }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => { if (raf.current !== null) cancelAnimationFrame(raf.current); };
  }, [run]);
  const sim = useMemo(() => V.antiImpulse(hr0, sbp0, bbAt, vdAt, 60), [hr0, sbp0, bbAt, vdAt]);
  const now = sim[Math.min(t, 60)];
  const vdFirst = vdAt >= 0 && (bbAt < 0 || vdAt < bbAt);
  const atGoal = sim.find((s) => s.hr <= 80 && s.sbp < 120);
  const reset = () => { setBbAt(-1); setVdAt(-1); setT(0); };
  return (
    <Frame id="anti-impulse" title="Anti-impulse therapy simulator" sub="Teaching model of direction and order of effect (not pharmacokinetics): reach HR 60-80 and SBP <120 without reflex tachycardia" src={['vs-aorta2022', 'vs-esmolol', 'vs-nicardipine']}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Slider label="Starting heart rate" value={hr0} min={60} max={150} unit=" bpm" onChange={(v) => { setHr0(v); setT(0); }} />
        <Slider label="Starting systolic" value={sbp0} min={120} max={240} unit=" mmHg" onChange={(v) => { setSbp0(v); setT(0); }} />
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setBbAt(bbAt >= 0 ? -1 : t)} aria-pressed={bbAt >= 0}>{bbAt >= 0 ? `Esmolol from min ${bbAt}` : 'Start esmolol now'}</Button>
        <Button variant="outline" onClick={() => setVdAt(vdAt >= 0 ? -1 : t)} aria-pressed={vdAt >= 0}>{vdAt >= 0 ? `Nicardipine from min ${vdAt}` : 'Start nicardipine now'}</Button>
        <Button variant="outline" onClick={() => setRun(!run)} aria-label={run ? 'Pause' : 'Play'}>{run ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</Button>
        <Button variant="outline" onClick={reset}><RotateCcw className="h-4 w-4" /> Reset</Button>
      </div>
      <div className="mt-2 min-w-0">
        <Plot w={380} h={220} x={[0, 60]} y={[40, 250]} xLabel="Minutes" yLabel="HR (bpm) / SBP (mmHg)" xTicks={[0, 10, 20, 30, 40, 50, 60]} yTicks={[60, 80, 120, 160, 200, 240]}>
          {(sx, sy) => (
            <g>
              <rect x={sx(0)} y={sy(80)} width={sx(60) - sx(0)} height={sy(60) - sy(80)} fill={GREEN} opacity={0.12} />
              <line x1={sx(0)} x2={sx(60)} y1={sy(120)} y2={sy(120)} stroke={RED} strokeDasharray="4 3" />
              <path d={pathOf(sim.slice(0, t + 1).map((s) => [s.t, s.sbp] as [number, number]), sx, sy)} stroke={RED} strokeWidth={2.5} fill="none" />
              <path d={pathOf(sim.slice(0, t + 1).map((s) => [s.t, s.hr] as [number, number]), sx, sy)} stroke={BLUE} strokeWidth={2.5} fill="none" />
              {bbAt >= 0 && <line x1={sx(bbAt)} x2={sx(bbAt)} y1={sy(40)} y2={sy(250)} stroke={TEAL} strokeDasharray="2 2" />}
              {vdAt >= 0 && <line x1={sx(vdAt)} x2={sx(vdAt)} y1={sy(40)} y2={sy(250)} stroke={AMBER} strokeDasharray="2 2" />}
              <text x={sx(1)} y={sy(122) - 3} fontSize={9} fill={RED}>SBP &lt;120</text>
              <text x={sx(1)} y={sy(70) + 3} fontSize={9} fill={GREEN}>HR 60-80</text>
            </g>
          )}
        </Plot>
      </div>
      <div className="grid grid-cols-3 gap-2" aria-live="polite">
        <Stat label="Minute" value={t} />
        <Stat label="HR" value={now.hr} tone={BLUE} />
        <Stat label="SBP" value={now.sbp} tone={RED} />
      </div>
      <div className="mt-2">
        {vdFirst
          ? <Verdict tone="stop" title="Vasodilator before beta-blockade">Nicardipine alone drops afterload and the baroreflex drives HR up: aortic dP/dt and wall stress rise. Start an IV beta-blocker first; add the vasodilator only if SBP stays high (2022 ACC/AHA).</Verdict>
          : bbAt < 0 ? <Verdict tone="info" title="Start with the beta-blocker">Esmolol 500 mcg/kg over 1 min then 50 mcg/kg/min, or labetalol 20 mg IV; non-dihydropyridine CCB if beta-blockers are contraindicated. Opiates for pain.</Verdict>
          : <Verdict tone={atGoal ? 'ok' : 'warn'} title={atGoal ? `Goals reached by minute ${atGoal.t} in this model` : 'HR controlled; SBP still above 120'}>{atGoal ? 'Keep the lowest BP that preserves urine output, mentation and limb perfusion; arrange surgery (type A) or continue medical therapy (uncomplicated type B).' : 'Add an IV vasodilator (nicardipine or clevidipine) now that the heart rate is controlled.'}</Verdict>}
      </div>
    </Frame>
  );
}

/* ═════════════════════════ 9. ABI calculator with leg diagram */
const BAND_COL: Record<V.AbiBand, string> = { abnormal: RED, borderline: AMBER, normal: GREEN, noncompressible: VIOLET };
type AbiPreset = 'claud' | 'dm' | 'normal' | 'subclav';
const ABI_PRESETS: Record<AbiPreset, number[]> = {
  claud: [138, 132, 104, 96, 70, 84, 60],
  dm: [142, 140, 228, 240, 150, 160, 62],
  normal: [126, 124, 138, 134, 132, 140, 110],
  subclav: [104, 146, 150, 154, 142, 148, 120],
};
function AbiTool() {
  const [v, setV] = useState<number[]>(ABI_PRESETS.claud); // lArm, rArm, rDP, rPT, lDP, lPT, toe
  const set = (i: number) => (x: number) => setV((o) => o.map((y, k) => (k === i ? x : y)));
  const [lArm, rArm, rDP, rPT, lDP, lPT, toe] = v;
  const rABI = V.abi(lArm, rArm, { dp: rDP, pt: rPT });
  const lABI = V.abi(lArm, rArm, { dp: lDP, pt: lPT });
  const rB = V.abiBand(rABI), lB = V.abiBand(lABI);
  const anyNC = rB === 'noncompressible' || lB === 'noncompressible';
  const t = V.tbi(toe, lArm, rArm);
  const armGap = Math.abs(lArm - rArm);
  const next = (b: V.AbiBand) => b === 'abnormal' ? 'PAD confirmed; ABI ≤0.40 suggests severe disease. Treat risk; image only if revascularization is being considered.' : b === 'borderline' ? 'Borderline: exercise treadmill ABI if exertional symptoms.' : b === 'normal' ? 'Normal at rest; exercise ABI if symptoms suggest claudication.' : 'Noncompressible: toe pressure/TBI with waveforms.';
  const Leg = ({ x, val, band, side }: { x: number; val: number; band: V.AbiBand; side: string }) => (
    <g>
      <path d={`M${x} 110 L${x + (side === 'R' ? -6 : 6)} 210 L${x + (side === 'R' ? -4 : 4)} 290 L${x + (side === 'R' ? -22 : 22)} 300`} stroke={BAND_COL[band]} strokeWidth={22} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.8} />
      <text x={x} y={325} textAnchor="middle" fontSize={13} fontWeight={700} fill={BAND_COL[band]}>{val.toFixed(2)}</text>
    </g>
  );
  return (
    <Frame id="abi-calc" title="Ankle-brachial index" sub="Each leg: the higher of its DP and PT pressures ÷ the higher arm pressure; bands from the 2024 ACC/AHA PAD guideline" src={['vs-pad2024', 'vs-esc2024paad']}>
      <Chips label="Patients" onPick={(k: AbiPreset) => setV(ABI_PRESETS[k])} items={[{ v: 'claud', l: 'Left calf claudication' }, { v: 'dm', l: 'Diabetes + CKD' }, { v: 'normal', l: 'Normal' }, { v: 'subclav', l: 'Left subclavian stenosis' }]} />
      <div className="mt-3 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <svg viewBox="0 0 240 340" className="mx-auto h-auto w-full max-w-[260px]" role="img" aria-label={`Right ABI ${rABI} ${rB}, left ABI ${lABI} ${lB}`}>
          <circle cx={120} cy={22} r={16} fill="currentColor" className="text-muted-foreground" opacity={0.4} />
          <rect x={95} y={40} width={50} height={75} rx={10} fill="currentColor" className="text-muted-foreground" opacity={0.3} />
          <line x1={95} y1={50} x2={55} y2={110} stroke="currentColor" className="text-muted-foreground" strokeWidth={10} opacity={0.4} />
          <line x1={145} y1={50} x2={185} y2={110} stroke="currentColor" className="text-muted-foreground" strokeWidth={10} opacity={0.4} />
          <text x={40} y={128} fontSize={11} fill="currentColor">R {rArm}</text>
          <text x={176} y={128} fontSize={11} fill="currentColor">L {lArm}</text>
          <Leg x={105} val={rABI} band={rB} side="R" />
          <Leg x={135} val={lABI} band={lB} side="L" />
          <text x={20} y={300} fontSize={10} fill="currentColor">R</text>
          <text x={212} y={300} fontSize={10} fill="currentColor">L</text>
        </svg>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
          <Slider label="Left brachial" value={lArm} min={60} max={220} unit="" onChange={set(0)} />
          <Slider label="Right brachial" value={rArm} min={60} max={220} unit="" onChange={set(1)} />
          <Slider label="Right DP" value={rDP} min={0} max={260} unit="" onChange={set(2)} />
          <Slider label="Right PT" value={rPT} min={0} max={260} unit="" onChange={set(3)} />
          <Slider label="Left DP" value={lDP} min={0} max={260} unit="" onChange={set(4)} />
          <Slider label="Left PT" value={lPT} min={0} max={260} unit="" onChange={set(5)} />
          <Slider label="Great-toe pressure (worse leg)" value={toe} min={0} max={180} unit="" onChange={set(6)} />
          <div className="self-end text-xs text-muted-foreground">All pressures in mmHg</div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Right ABI" value={rABI.toFixed(2)} tone={BAND_COL[rB]} />
        <Stat label="Left ABI" value={lABI.toFixed(2)} tone={BAND_COL[lB]} />
        <Stat label="TBI" value={t.toFixed(2)} tone={t <= 0.7 ? RED : GREEN} />
      </div>
      <div className="mt-2 space-y-2" aria-live="polite">
        <Verdict tone={rB === 'abnormal' || lB === 'abnormal' ? 'stop' : anyNC ? 'warn' : rB === 'borderline' || lB === 'borderline' ? 'warn' : 'ok'} title={`Right ${rB} (${rABI.toFixed(2)}), left ${lB} (${lABI.toFixed(2)})`}>
          <p>Right: {next(rB)}</p>
          <p>Left: {next(lB)}</p>
          {anyNC && <p className="mt-1">TBI {t.toFixed(2)}: {t <= 0.7 ? 'abnormal (≤0.70), PAD present despite the high ABI.' : 'normal (>0.70).'}</p>}
        </Verdict>
        {armGap >= 15 && <Verdict tone="info" title={`Arm pressures differ by ${armGap} mmHg`}>A gap of 15 mmHg or more suggests subclavian stenosis on the lower side; that is why the ABI uses the higher arm pressure.</Verdict>}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Bands: ≤0.90 abnormal · 0.91-0.99 borderline · 1.00-1.40 normal · &gt;1.40 noncompressible. Screening ABI is reasonable (2a) at age ≥65, age 50-64 with risk factors or family history, age &lt;50 with diabetes plus one risk factor, or known atherosclerosis elsewhere.</p>
    </Frame>
  );
}

/* ═════════════════════════ 10. Fontaine / Rutherford / ALI sorter */
const CHRONIC_ROWS: { f: string; r: string; d: string }[] = [
  { f: 'I', r: '0', d: 'Asymptomatic' },
  { f: 'IIa', r: '1', d: 'Mild claudication' },
  { f: 'IIb', r: '2-3', d: 'Moderate to severe claudication' },
  { f: 'III', r: '4', d: 'Ischemic rest pain (CLTI)' },
  { f: 'IV', r: '5', d: 'Minor tissue loss: nonhealing ulcer, focal gangrene (CLTI)' },
  { f: 'IV', r: '6', d: 'Major tissue loss above transmetatarsal level (CLTI)' },
];
const ALI_ITEMS: SortItem[] = [
  { text: 'Cool foot, no sensory loss, no weakness, arterial Doppler signal audible', bucket: 'I', why: 'Viable, not immediately threatened: anticoagulate and plan urgent imaging and revascularization.' },
  { text: 'Numb toes only, no weakness, arterial signal often inaudible, venous signal audible', bucket: 'IIa', why: 'Marginally threatened: salvageable with prompt revascularization.' },
  { text: 'Sensory loss beyond the toes with rest pain, mild-moderate weakness, arterial signal gone, venous present', bucket: 'IIb', why: 'Immediately threatened: immediate revascularization.' },
  { text: 'Insensate, paralysed, rigid calf, no arterial or venous Doppler signal', bucket: 'III', why: 'Irreversible: amputation, not revascularization (reperfusion risks multiorgan failure).' },
  { text: 'Sudden painful pale leg 6 hours ago in AF; toes numb, ankle moves normally, no arterial signal', bucket: 'IIa', why: 'Sensory loss limited to toes without weakness: IIa. Heparin now, then prompt revascularization.' },
  { text: 'Foot drop and numb foot after 10 hours; venous signal still present', bucket: 'IIb', why: 'Motor deficit with retained venous flow: IIb, immediate revascularization.' },
];
function RutherfordTool() {
  const [mode, setMode] = useState<'chronic' | 'ali'>('chronic');
  const [row, setRow] = useState(2);
  return (
    <div className="space-y-2">
      <Segmented label="Classification" value={mode} onChange={setMode} options={[{ v: 'chronic', l: 'Chronic: Fontaine ↔ Rutherford' }, { v: 'ali', l: 'Acute limb ischemia: Rutherford I-III' }]} />
      {mode === 'chronic' ? (
        <Frame id="rutherford-fontaine" title="Convert Fontaine and Rutherford" sub="Tap a presentation to see both grades and the clinical subset" src={['vs-gvg2019', 'vs-pad2024']}>
          <div className="space-y-1.5">
            {CHRONIC_ROWS.map((c, i) => (
              <button key={i} type="button" onClick={() => setRow(i)} aria-pressed={row === i}
                className={cn('flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm', row === i ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>
                <span className="w-14 shrink-0 font-mono text-xs">F {c.f}</span><span className="w-14 shrink-0 font-mono text-xs">R {c.r}</span><span className="min-w-0">{c.d}</span>
              </button>
            ))}
          </div>
          <div className="mt-2">
            <Verdict tone={row >= 3 ? 'stop' : row >= 1 ? 'warn' : 'info'} title={`Fontaine ${CHRONIC_ROWS[row].f} = Rutherford ${CHRONIC_ROWS[row].r}`}>
              {row === 0 && 'Asymptomatic PAD: still high MACE risk; statin, antiplatelet reasonable, BP and smoking.'}
              {(row === 1 || row === 2) && 'Chronic symptomatic PAD: supervised exercise first, cilostazol if no heart failure, full risk reduction; revascularize only for lifestyle-limiting symptoms after an inadequate response.'}
              {row >= 3 && 'CLTI (symptoms >2 weeks): urgent vascular referral, toe pressure/TBI, WIfI staging, revascularization planning and wound care. Fontaine lumps ulcer and gangrene together; Rutherford splits minor (5) from major (6) tissue loss.'}
            </Verdict>
          </div>
        </Frame>
      ) : (
        <Sorter id="rutherford-fontaine" title="Grade the acute limb" sub="Rutherford ALI categories by sensory loss, weakness and Doppler signals. Heparin on diagnosis in every category unless contraindicated." src={['vs-pad2024']}
          buckets={[{ id: 'I', label: 'I viable', hue: 150 }, { id: 'IIa', label: 'IIa marginally threatened', hue: 45 }, { id: 'IIb', label: 'IIb immediately threatened', hue: 20 }, { id: 'III', label: 'III irreversible', hue: 0 }]}
          items={ALI_ITEMS} />
      )}
    </div>
  );
}

/* ═════════════════════════ 11. WIfI */
const W_TXT = ['No ulcer or gangrene (rest pain only)', 'Small shallow ulcer; no exposed bone except distal phalanx', 'Deeper ulcer with exposed bone/joint/tendon, or gangrene limited to digits', 'Extensive deep ulcer or gangrene of forefoot/midfoot, or full-thickness heel'];
const F_TXT = ['No infection', 'Mild: skin and subcutis, erythema 0.5-2 cm', 'Moderate: erythema >2 cm or deeper (abscess, osteomyelitis, fasciitis), no SIRS', 'Severe: local infection with ≥2 SIRS signs'];
function WifiTool() {
  const [w, setW] = useState(1);
  const [f, setF] = useState(1);
  const [useToe, setUseToe] = useState(true);
  const [abiV, setAbiV] = useState(0.55);
  const [toe, setToe] = useState(34);
  const i = V.wifiIschemia(abiV, toe, useToe);
  const st = V.wifiStage(w, i, f);
  const amp = V.WIFI_AMP[st];
  const stCol = [GREEN, GREEN, AMBER, 'hsl(25 90% 52%)', RED][st];
  return (
    <Frame id="wifi-stage" title="WIfI: wound, ischemia, foot infection" sub="SVS threatened-limb staging endorsed by the Global Vascular Guidelines; stage predicts 1-year major amputation" src={['vs-gvg2019', 'vs-pad2024']}>
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <div className="mb-1 text-sm font-semibold">Wound (W{w})</div>
          {W_TXT.map((t, k) => <button key={k} type="button" onClick={() => setW(k)} aria-pressed={w === k} className={cn('mb-1 w-full rounded-lg border px-2 py-1 text-left text-xs', w === k ? 'border-primary bg-primary/10' : 'hover:bg-muted')}><b>{k}</b> {t}</button>)}
        </div>
        <div>
          <div className="mb-1 text-sm font-semibold">Ischemia (I{i})</div>
          <Toggle label="Use toe pressure (preferred; required if ABI >1.3 or diabetes)" on={useToe} onChange={setUseToe} />
          <div className="mt-2">{useToe
            ? <Slider label="Toe pressure or TcPO2" value={toe} min={0} max={100} unit=" mmHg" onChange={setToe} hint="≥60 I0 · 40-59 I1 · 30-39 I2 · <30 I3" />
            : <Slider label="ABI" value={abiV} min={0} max={1.3} step={0.01} onChange={setAbiV} hint="≥0.80 I0 · 0.60-0.79 I1 · 0.40-0.59 I2 · ≤0.39 I3" />}</div>
        </div>
        <div>
          <div className="mb-1 text-sm font-semibold">Foot infection (fI{f})</div>
          {F_TXT.map((t, k) => <button key={k} type="button" onClick={() => setF(k)} aria-pressed={f === k} className={cn('mb-1 w-full rounded-lg border px-2 py-1 text-left text-xs', f === k ? 'border-primary bg-primary/10' : 'hover:bg-muted')}><b>{k}</b> {t}</button>)}
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="mx-auto text-center text-xs" aria-label={`WIfI grid for wound grade ${w}`}>
          <thead><tr><th className="px-2 py-1 text-left">W{w}</th>{[0, 1, 2, 3].map((x) => <th key={x} className="px-2">fI{x}</th>)}</tr></thead>
          <tbody>{[0, 1, 2, 3].map((ii) => (
            <tr key={ii}><th className="px-2 py-1 text-left">I{ii}</th>{[0, 1, 2, 3].map((ff) => {
              const s = V.wifiStage(w, ii, ff);
              return <td key={ff} className={cn('h-7 w-10 rounded font-bold', ii === i && ff === f && 'ring-2 ring-primary')} style={{ background: `${[GREEN, GREEN, AMBER, 'hsl(25 90% 52%)', RED][s]}`, color: 'white', opacity: ii === i && ff === f ? 1 : 0.55 }}>{s}</td>;
            })}</tr>
          ))}</tbody>
        </table>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="WIfI" value={`W${w} I${i} fI${f}`} />
        <Stat label="Clinical stage" value={st} tone={stCol} />
        <Stat label="1-y major amputation" value={`${amp}%`} tone={stCol} />
      </div>
      <div className="mt-2"><Verdict tone={st >= 4 ? 'stop' : st === 3 ? 'warn' : 'ok'} title={`Stage ${st}: ${['', 'very low', 'low', 'moderate', 'high'][st]} amputation risk`}>Amputation rates are the weighted means of 2982 limbs in 10 studies. Higher ischemia grades predict benefit from revascularization; infection grade 3 needs urgent drainage and antibiotics first. Stage 5 (not shown) is an unsalvageable foot.</Verdict></div>
    </Frame>
  );
}

/* ═════════════════════════ 12. PAD therapy builder */
function PadTherapyTool() {
  const [symp, setSymp] = useState(true);
  const [revasc, setRevasc] = useState(false);
  const [endo, setEndo] = useState(false);
  const [bleed, setBleed] = useState(false);
  const [af, setAf] = useState(false);
  const [hf, setHf] = useState(false);
  const [dm, setDm] = useState(true);
  const [smoker, setSmoker] = useState(true);
  const [ldl, setLdl] = useState(92);
  const [statin, setStatin] = useState(true);
  const rows: { k: string; v: string; tone?: Tone }[] = [];
  if (af) rows.push({ k: 'Antithrombotic', v: 'Full-dose anticoagulation for AF; after revascularization adding single antiplatelet therapy is reasonable if bleeding risk is not high. No rivaroxaban 2.5 mg on top.' });
  else if ((symp || revasc) && !bleed) rows.push({ k: 'Antithrombotic', v: `Rivaroxaban 2.5 mg twice daily + aspirin 81 mg (class 1, A). ${revasc ? 'VOYAGER PAD after revascularization: composite 17.3% vs 19.9% at 3 y (HR 0.85); ISTH major bleeding 5.94% vs 4.06%.' : 'COMPASS PAD: MACE 5% vs 7% (HR 0.72), MALE incl. major amputation 1% vs 2% (HR 0.54); major bleeding 3% vs 2%.'}${endo ? ' Or DAPT with a P2Y12 inhibitor for 1-6 months after endovascular therapy (2a).' : ''}`, tone: 'ok' });
  else if (symp || revasc) rows.push({ k: 'Antithrombotic', v: 'High bleeding risk: single antiplatelet, clopidogrel 75 mg (class 1, B-R) or aspirin 75-325 mg (class 1).', tone: 'warn' });
  else rows.push({ k: 'Antithrombotic', v: 'Asymptomatic PAD: single antiplatelet therapy is reasonable (2a). Full-dose anticoagulation without another indication is harmful.' });
  rows.push({ k: 'Lipids', v: !statin ? 'Start a high-intensity statin (atorvastatin 40-80 mg or rosuvastatin 20-40 mg), aiming for ≥50% LDL-C reduction.' : ldl >= 70 ? `LDL-C ${ldl} mg/dL on maximal statin: add ezetimibe or a PCSK9 inhibitor (2a).` : 'Continue high-intensity statin; LDL-C is below 70 mg/dL.', tone: !statin || ldl >= 70 ? 'warn' : 'ok' });
  rows.push({ k: 'Exercise', v: symp ? 'Supervised exercise therapy: ≥30-45 min per session, ≥3 sessions per week, ≥12 weeks, walking to moderate-maximal claudication then resting (class 1, A); structured home program if SET unavailable.' : 'Regular walking; screen for exertional symptoms you may be missing (many patients self-limit).' });
  if (symp) rows.push({ k: 'Claudication drug', v: hf ? 'Cilostazol is CONTRAINDICATED in heart failure of any severity (boxed warning). Do not prescribe.' : 'Cilostazol 100 mg twice daily, 30 min before or 2 h after breakfast and dinner (50 mg twice daily with strong or moderate CYP3A4 or CYP2C19 inhibitors); benefit from 2-4 weeks. Pentoxifylline: no benefit.', tone: hf ? 'stop' : 'ok' });
  if (dm) rows.push({ k: 'Diabetes', v: 'Coordinate care; GLP-1 receptor agonist or SGLT2 inhibitor for cardiovascular risk. STRIDE: semaglutide 1.0 mg weekly increased maximum walking distance (treatment ratio 1.13 at 52 weeks) in PAD with type 2 diabetes. Daily foot inspection and podiatry.' });
  if (smoker) rows.push({ k: 'Smoking', v: 'Advise cessation at every visit with counseling plus pharmacotherapy (varenicline, bupropion or nicotine replacement); avoid secondhand smoke.', tone: 'warn' });
  rows.push({ k: 'BP and vaccines', v: 'BP goal below 130/80 mmHg (ACE inhibitor or ARB reasonable); yearly influenza vaccine.' });
  return (
    <Frame id="pad-therapy" title="Build the PAD regimen" sub="Toggle the patient; get the 2024 ACC/AHA regimen with the trial numbers behind it" src={['vs-pad2024', 'vs-compass-pad', 'vs-voyager', 'vs-cilostazol', 'vs-stride']}>
      <div className="grid gap-1.5 sm:grid-cols-2">
        <Toggle label="Symptomatic PAD" on={symp} onChange={setSymp} />
        <Toggle label="Recent revascularization" on={revasc} onChange={setRevasc} />
        {revasc && <Toggle label="Endovascular (not surgical)" on={endo} onChange={setEndo} />}
        <Toggle label="High bleeding risk" on={bleed} onChange={setBleed} />
        <Toggle label="Atrial fibrillation on anticoagulant" on={af} onChange={setAf} />
        <Toggle label="Heart failure (any EF)" on={hf} onChange={setHf} />
        <Toggle label="Type 2 diabetes" on={dm} onChange={setDm} />
        <Toggle label="Current smoker" on={smoker} onChange={setSmoker} />
        <Toggle label="On maximally tolerated statin" on={statin} onChange={setStatin} />
      </div>
      <div className="mt-2"><Slider label="LDL-C" value={ldl} min={30} max={200} unit=" mg/dL" onChange={setLdl} /></div>
      <ol className="mt-3 space-y-2" aria-live="polite">
        {rows.map((r) => (
          <li key={r.k} className={cn('rounded-xl border p-2.5 text-sm', r.tone === 'stop' && 'border-rose-500/50 bg-rose-500/10', r.tone === 'warn' && 'border-amber-500/50 bg-amber-500/10', r.tone === 'ok' && 'border-emerald-500/40 bg-emerald-500/5')}>
            <b>{r.k}.</b> {r.v}
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-muted-foreground">Revascularize claudication only after an inadequate response to this regimen including structured exercise; CLTI needs revascularization planning. Surveillance after revascularization: ABI and duplex at 1-3 months, 6 and 12 months, then yearly.</p>
    </Frame>
  );
}

export const TOOLS_VASCULAR: Record<string, () => ReactElement> = {
  'bp-grid': () => <BpGridTool />,
  'bp-measure': () => <BpMeasureTool />,
  'htn-emergency': () => <HtnEmergencyTool />,
  'aldo-screen': () => <AldoScreenTool />,
  'add-rs': () => <AddRsTool />,
  'dissection-classify': () => <DissectionTool />,
  'aneurysm-tracker': () => <AneurysmTool />,
  'anti-impulse': () => <AntiImpulseTool />,
  'abi-calc': () => <AbiTool />,
  'rutherford-fontaine': () => <RutherfordTool />,
  'wifi-stage': () => <WifiTool />,
  'pad-therapy': () => <PadTherapyTool />,
};
