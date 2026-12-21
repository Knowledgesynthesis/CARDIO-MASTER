/* eslint-disable react-refresh/only-export-components */
import { useState, type ReactElement, type ReactNode } from 'react';
import { Frame, Stat } from './Frame';
import { Sorter, Tree, type TreeNode } from './Kit';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Plot } from '@/components/ui/Plot';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as C from '@/lib/clinical/coronary';

/* ───────────────────────── shared bits */

const GREEN = 'hsl(150 60% 40%)';
const AMBER = 'hsl(38 92% 50%)';
const RED = 'hsl(0 72% 52%)';
const BLUE = 'hsl(215 75% 55%)';
const VIOLET = 'hsl(265 60% 58%)';
const TEAL = 'hsl(175 70% 40%)';

const f0 = (v: number) => (Number.isFinite(v) ? Math.round(v).toLocaleString() : '–');
const f1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '–');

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

function PointRow({ label, pts, detail }: { label: string; pts: number; detail?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b py-1 text-sm last:border-0">
      <span className="min-w-0"><span className="font-medium">{label}</span>{detail && <span className="ml-1 text-xs text-muted-foreground">{detail}</span>}</span>
      <span className="shrink-0 tabular-nums font-semibold">{pts}</span>
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-xs text-muted-foreground">{children}</p>;
}

/* ═══════════════════════════════ 1. troponin-algo */

type TropPreset = 'late' | 'delta' | 'observe' | 'high' | 'early';
const TROP_PRESETS: Record<TropPreset, { l: string; assay: C.AssayId; mode: C.AlgoMode; c0: number; c1: number; onset: number }> = {
  late: { l: 'Late, very low', assay: 'elecsys', mode: '1h', c0: 3, c1: 3, onset: 6 },
  delta: { l: 'Small but moving', assay: 'architect', mode: '1h', c0: 9, c1: 17, onset: 2 },
  observe: { l: 'Stable, raised (CKD)', assay: 'elecsys', mode: '1h', c0: 40, c1: 41, onset: 4 },
  high: { l: 'High on arrival', assay: 'atellica', mode: '1h', c0: 180, c1: 260, onset: 5 },
  early: { l: 'Early presenter', assay: 'elecsys', mode: '1h', c0: 3, c1: 9, onset: 1 },
};
const ZONE_TONE: Record<C.Zone, Tone> = { 'rule-out': 'ok', observe: 'warn', 'rule-in': 'stop' };
const ZONE_NEXT: Record<C.Zone, string> = {
  'rule-out': 'MI ruled out (NPV ≥ 99%). Consider other causes, then risk-stratify (HEART, EDACS) for outpatient testing or discharge.',
  observe: 'Observe: repeat hs-cTn at 3 h (ESC) or 3-6 h (ACC pathway), consider echo, and weigh the clinical picture. Stable raised values suggest chronic injury.',
  'rule-in': 'Rule-in (PPV ≥ 70%): treat as NSTEMI unless another cause explains the rise; start antithrombotics and plan invasive assessment.',
};

function TroponinAlgo() {
  const [assay, setAssay] = useState<C.AssayId>('elecsys');
  const [mode, setMode] = useState<C.AlgoMode>('1h');
  const [c0, setC0] = useState(9);
  const [c1, setC1] = useState(16);
  const [onset, setOnset] = useState(2);
  const [preset, setPreset] = useState<TropPreset | undefined>();
  const a = C.assayById(assay);
  const cut = mode === '1h' ? a.c1h : a.c2h;
  const res = C.escAlgorithm(a, mode, c0, c1, onset);
  const t2 = mode === '1h' ? 1 : 2;
  const yMax = Math.max(cut.high * 1.35, c0 * 1.15, c1 * 1.15, 20);
  const yStep = yMax > 200 ? 50 : yMax > 80 ? 20 : yMax > 40 ? 10 : 5;
  const yTop = Math.ceil(yMax / yStep) * yStep;
  const pick = (k: TropPreset) => { const p = TROP_PRESETS[k]; setPreset(k); setAssay(p.assay); setMode(p.mode); setC0(p.c0); setC1(p.c1); setOnset(p.onset); };
  // curve: MI onset at t=0, presentation at `onset` h; peak chosen so the 0 h sample sits on the curve when possible
  const peak = 400;
  const curve: [number, number][] = Array.from({ length: 97 }, (_, i) => [i * 0.5, C.troponinCurve(i * 0.5, peak)]);
  const curveTop = Math.ceil(Math.max(...curve.map((p) => p[1])) / 100) * 100;
  return (
    <Frame id="troponin-algo" title="hs-troponin 0/1 h and 0/2 h algorithm" sub="Pick the assay, enter two values, read the ESC zone and why" src={['co-esc2023', 'co-esc-cutoffs', 'co-restan2025', 'co-ecdp2022']}>
      <Chips label="Patients" items={(Object.keys(TROP_PRESETS) as TropPreset[]).map((k) => ({ v: k, l: TROP_PRESETS[k].l }))} onPick={pick} active={preset} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Segmented label="Assay" value={assay} onChange={(v) => { setAssay(v); setPreset(undefined); }} options={C.ASSAYS.map((x) => ({ v: x.id, l: x.name.replace('hs-', '') }))} />
        <Segmented label="Algorithm" value={mode} onChange={(v) => { setMode(v); setPreset(undefined); }} options={[{ v: '1h', l: '0/1 h (best)' }, { v: '2h', l: '0/2 h' }]} />
        <Slider label="0 h value" value={c0} min={0} max={300} unit=" ng/L" onChange={(v) => { setC0(v); setPreset(undefined); }} />
        <Slider label={`${t2} h value`} value={c1} min={0} max={300} unit=" ng/L" onChange={(v) => { setC1(v); setPreset(undefined); }} />
        <Slider label="Chest pain onset before the 0 h sample" value={onset} min={0.5} max={24} step={0.5} unit=" h" onChange={(v) => { setOnset(v); setPreset(undefined); }} />
        <div className="grid grid-cols-3 gap-2 self-end">
          <Stat label="Change" value={`${f1(res.delta)}`} tone={res.delta >= cut.delta ? RED : undefined} />
          <Stat label="Rule-in Δ" value={`≥ ${cut.delta}`} />
          <Stat label="High" value={`≥ ${cut.high}`} />
        </div>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Plot w={360} h={230} x={[-0.3, t2 + 0.3]} y={[0, yTop]} xTicks={[0, t2]} yTicks={Array.from({ length: Math.floor(yTop / yStep) + 1 }, (_, i) => i * yStep)} xLabel="Hours from first sample" yLabel={`${a.analyte} (ng/L)`} title={`ESC ${mode === '1h' ? '0/1' : '0/2'} h zones for ${a.name}`}>
          {(sx, sy) => (
            <g>
              <rect x={sx(-0.3)} y={sy(cut.low)} width={sx(t2 + 0.3) - sx(-0.3)} height={sy(0) - sy(cut.low)} fill="hsl(150 60% 45% / .14)" />
              <rect x={sx(-0.3)} y={sy(cut.high)} width={sx(t2 + 0.3) - sx(-0.3)} height={sy(cut.low) - sy(cut.high)} fill="hsl(38 92% 50% / .12)" />
              <rect x={sx(-0.3)} y={sy(yTop)} width={sx(t2 + 0.3) - sx(-0.3)} height={sy(cut.high) - sy(yTop)} fill="hsl(0 72% 52% / .10)" />
              <line x1={sx(-0.3)} x2={sx(t2 + 0.3)} y1={sy(cut.veryLow)} y2={sy(cut.veryLow)} stroke={GREEN} strokeDasharray="3 3" />
              <text x={sx(t2 + 0.28)} y={sy(cut.veryLow) - 3} fontSize={9} textAnchor="end" fill={GREEN}>very low {cut.veryLow}</text>
              <text x={sx(t2 + 0.28)} y={sy(cut.low) - 3} fontSize={9} textAnchor="end" fill={GREEN}>low {cut.low}</text>
              <text x={sx(t2 + 0.28)} y={sy(cut.high) - 3} fontSize={9} textAnchor="end" fill={RED}>high {cut.high}</text>
              <line x1={sx(0)} x2={sx(t2)} y1={sy(Math.min(c0, yTop))} y2={sy(Math.min(c1, yTop))} stroke={res.zone === 'rule-in' ? RED : res.zone === 'observe' ? AMBER : GREEN} strokeWidth={2.5} />
              <circle cx={sx(0)} cy={sy(Math.min(c0, yTop))} r={5} fill={BLUE} />
              <circle cx={sx(t2)} cy={sy(Math.min(c1, yTop))} r={5} fill={BLUE} />
              <text x={sx(0) + 8} y={sy(Math.min(c0, yTop)) - 6} fontSize={10} fill="currentColor">{f0(c0)}</text>
              <text x={sx(t2) - 8} y={sy(Math.min(c1, yTop)) - 6} fontSize={10} textAnchor="end" fill="currentColor">{f0(c1)}</text>
            </g>
          )}
        </Plot>
        <Plot w={360} h={230} x={[0, 48]} y={[0, curveTop]} xTicks={[0, 6, 12, 24, 36, 48]} yTicks={[0, curveTop / 2, curveTop]} xLabel="Hours since MI onset (schematic)" yLabel="hs-cTn (ng/L)" title="Schematic troponin rise after MI onset with the sampling times">
          {(sx, sy) => {
            const tA = Math.min(onset, 47);
            const tB = Math.min(onset + t2, 48);
            return (
              <g>
                <path d={pathOf(curve, sx, sy)} fill="none" stroke={VIOLET} strokeWidth={2} />
                <line x1={sx(tA)} x2={sx(tA)} y1={sy(0)} y2={sy(curveTop)} stroke={BLUE} strokeDasharray="4 3" />
                <line x1={sx(tB)} x2={sx(tB)} y1={sy(0)} y2={sy(curveTop)} stroke={BLUE} strokeDasharray="2 3" />
                <circle cx={sx(tA)} cy={sy(C.troponinCurve(tA, peak))} r={4} fill={BLUE} />
                <circle cx={sx(tB)} cy={sy(C.troponinCurve(tB, peak))} r={4} fill={BLUE} />
                <line x1={sx(3)} x2={sx(3)} y1={sy(0)} y2={sy(curveTop * 0.92)} stroke={AMBER} strokeWidth={1} />
                <text x={sx(3) + 3} y={sy(curveTop * 0.92)} fontSize={9} fill={AMBER}>3 h</text>
                <text x={sx(tA) + 3} y={sy(curveTop * 0.08)} fontSize={9} fill={BLUE}>0 h sample</text>
              </g>
            );
          }}
        </Plot>
      </div>
      <div className="mt-3">
        <Verdict tone={ZONE_TONE[res.zone]} title={res.zone === 'rule-out' ? 'Rule-out' : res.zone === 'rule-in' ? 'Rule-in' : 'Observe'}>
          <span className="block"><b>Why:</b> {res.rule}.</span>
          <span className="block"><b>Next:</b> {ZONE_NEXT[res.zone]}</span>
          {onset <= 3 && c0 < cut.veryLow && <span className="block"><b>Early presenter:</b> pain began {f1(onset)} h ago, so the single very-low value cannot rule out; the decision needs the {t2} h sample.</span>}
          {res.zone === 'rule-in' && Math.max(c0, c1) < cut.high && <span className="block"><b>Note:</b> both values sit below the high cut-off; the change alone rules in.</span>}
        </Verdict>
      </div>
      <Note>Cut-offs are assay-specific (ESC 2023 supplementary table) and apply only to the named assay. The algorithm assumes suspected NSTEMI without ST elevation; it never overrides the ECG, the history or a non-coronary diagnosis. Kidney disease raises baseline values (more observe-zone patients) while the change still works. The right-hand curve is a teaching shape, not patient data.</Note>
    </Frame>
  );
}

/* ═══════════════════════════════ 2. heart-score */

const HEART_ITEMS: { k: keyof C.HeartInput; label: string; opts: [string, string, string] }[] = [
  { k: 'history', label: 'History', opts: ['Slightly suspicious', 'Moderately suspicious', 'Highly suspicious'] },
  { k: 'ecg', label: 'ECG', opts: ['Normal', 'Nonspecific repolarization, BBB, LVH, digoxin', 'Significant ST deviation'] },
  { k: 'risk', label: 'Risk factors', opts: ['None', '1-2', '≥ 3 or known atherosclerosis'] },
  { k: 'troponin', label: 'Troponin', opts: ['≤ normal limit', '1-2 x normal limit', '> 2 x normal limit'] },
];

function HeartScore() {
  const [h, setH] = useState<C.HeartInput>({ history: 1, ecg: 0, age: 1, risk: 1, troponin: 0 });
  const [age, setAge] = useState(52);
  const [trop0, setTrop0] = useState(true);
  const [trop3, setTrop3] = useState(true);
  const input = { ...h, age: C.heartAgePoints(age) };
  const total = C.heartTotal(input);
  const b = C.heartBand(total);
  const tone: Tone = b.band === 'low' ? 'ok' : b.band === 'moderate' ? 'warn' : 'stop';
  const pathwayDischarge = total <= 3 && trop0 && trop3;
  return (
    <Frame id="heart-score" title="HEART score and HEART Pathway" sub="Each item 0-2 points; see the band, the event rate and the pathway decision" src={['co-six2008', 'co-backus2013', 'co-mahler2015']}>
      <div className="grid gap-3 sm:grid-cols-2">
        {HEART_ITEMS.map((it) => (
          <Segmented key={it.k} label={`${it.label} (${input[it.k]})`} value={String(h[it.k])} onChange={(v) => setH({ ...h, [it.k]: Number(v) })}
            options={it.opts.map((o, i) => ({ v: String(i), l: `${i}: ${o}` }))} />
        ))}
        <Slider label={`Age (${C.heartAgePoints(age)} point${C.heartAgePoints(age) === 1 ? '' : 's'})`} value={age} min={18} max={95} unit=" y" onChange={setAge} hint="< 45 y: 0; 45-64 y: 1; ≥ 65 y: 2" />
      </div>
      <svg viewBox="0 0 360 64" className="mt-3 h-auto w-full" role="img" aria-label={`HEART score ${total} of 10`}>
        {Array.from({ length: 11 }, (_, i) => {
          const x = 10 + i * 31;
          const col = i <= 3 ? GREEN : i <= 6 ? AMBER : RED;
          return (
            <g key={i}>
              <rect x={x} y={14} width={28} height={22} rx={4} fill={col} fillOpacity={i === total ? 0.95 : 0.2} />
              <text x={x + 14} y={30} textAnchor="middle" fontSize={11} fill={i === total ? 'white' : 'currentColor'} fontWeight={i === total ? 700 : 400}>{i}</text>
            </g>
          );
        })}
        <text x={10} y={52} fontSize={10} fill={GREEN}>Low 0-3: MACE 1.7%</text>
        <text x={134} y={52} fontSize={10} fill={AMBER}>Moderate 4-6: 16.6%</text>
        <text x={258} y={52} fontSize={10} fill={RED}>High 7-10: 50.1%</text>
      </svg>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <Toggle label="Troponin negative at 0 h" on={trop0} onChange={setTrop0} />
        <Toggle label="Troponin negative at 3 h" on={trop3} onChange={setTrop3} />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Verdict tone={tone} title={`HEART ${total}: ${b.band} risk`}>
          6-week MACE {b.mace}% in the 2440-patient validation ({b.derivation}% in the derivation cohort). History {input.history} + ECG {input.ecg} + Age {input.age} + Risk factors {input.risk} + Troponin {input.troponin}.
        </Verdict>
        <Verdict tone={pathwayDischarge ? 'ok' : 'warn'} title={pathwayDischarge ? 'HEART Pathway: early discharge' : 'HEART Pathway: not for early discharge'}>
          {pathwayDischarge
            ? 'Score ≤ 3 and negative troponins at 0 and 3 h: in the randomized trial none of the early-discharge patients had MACE at 30 days.'
            : total > 3 ? 'Score ≥ 4: observe, repeat troponin and arrange objective testing or admission.' : 'A positive troponin removes the patient from the low-risk pathway whatever the score.'}
        </Verdict>
      </div>
      <Note>The original score used a conventional troponin I assay; with hs-cTn, use the ESC or ACC algorithm for the troponin decision and HEART for the risk of the rest of the presentation. ECG point 2 needs significant ST deviation not explained by bundle branch block, LVH or digoxin.</Note>
    </Frame>
  );
}

/* ═══════════════════════════════ 3. chest-pain-dx */

const CP_NODES: Record<string, TreeNode> = {
  start: { q: 'ECG within 10 minutes: what does it show?', help: 'Look for ST elevation or an equivalent first.', options: [
    { label: 'ST elevation or STEMI equivalent', result: { tone: 'stop', title: 'STEMI pathway', body: 'Activate the cath lab: first-medical-contact-to-device ≤ 90 min (≤ 120 min with transfer); fibrinolysis within 30 min if PCI cannot meet that.', src: ['co-gc-acs', 'co-esc2023'] } },
    { label: 'No ST elevation', next: 'killer' },
  ] },
  killer: { q: 'Is a noncardiac killer likely?', help: 'Tearing pain or pulse deficit (dissection), hypoxemia with pleuritic pain (PE), absent breath sounds (pneumothorax), vomiting then pain (esophageal rupture), muffled sounds and raised JVP (tamponade).', options: [
    { label: 'Yes, one of these fits', result: { tone: 'stop', title: 'Test for that diagnosis now', body: 'CT aortography for dissection, CT pulmonary angiography for PE, chest film or ultrasound for pneumothorax, contrast study for rupture, echo for tamponade. Hold antithrombotics until dissection is excluded.', src: ['co-cp2021'] } },
    { label: 'No', next: 'trop' },
  ] },
  trop: { q: 'hs-cTn at 0 h and 1 h (or 2 h): which ESC zone?', options: [
    { label: 'Rule-in', result: { tone: 'stop', title: 'NSTEMI likely: admit', body: 'Antiplatelet and anticoagulant therapy; invasive strategy during the admission (within 24 h for high risk, immediately for very high risk). Look for a secondary (type 2) cause first.', src: ['co-esc2023', 'co-acs2025-ttk'] } },
    { label: 'Observe', next: 'observe' },
    { label: 'Rule-out', next: 'risk' },
  ] },
  observe: { q: 'Repeat hs-cTn at 3-6 h: does it move?', options: [
    { label: 'Rising or falling beyond the assay delta', result: { tone: 'stop', title: 'Acute injury: decide MI vs injury', body: 'With ischemic evidence it is MI; manage as NSTE-ACS. Without it, find the cause (myocarditis, PE, sepsis, Takotsubo).', src: ['co-udmi4', 'co-ecdp2022'] } },
    { label: 'Stable', next: 'risk' },
  ] },
  risk: { q: 'Risk score after MI is excluded (HEART or EDACS)?', options: [
    { label: 'Low (HEART 0-3 or EDACS < 16)', result: { tone: 'ok', title: 'Discharge, no routine testing', body: '30-day death or MACE < 1%. Arrange follow-up and preventive care; testing only for selected patients.', src: ['co-ecdp2022', 'co-mahler2015'] } },
    { label: 'Intermediate', next: 'cad' },
    { label: 'High', result: { tone: 'warn', title: 'Admit or invasive evaluation', body: 'High-risk features (ongoing symptoms, dynamic ECG, high score) favor admission and invasive angiography.', src: ['co-ecdp2022'] } },
  ] },
  cad: { q: 'Known coronary artery disease?', options: [
    { label: 'No known CAD', result: { tone: 'info', title: 'Coronary CT angiography', body: 'The preferred test without known CAD, also after a prior normal or inconclusive stress test. Stenosis ≥ 50% with ACS-type symptoms leads to invasive angiography.', src: ['co-ecdp2022', 'co-cp2021'] } },
    { label: 'Known CAD or heavy calcification', result: { tone: 'info', title: 'Stress imaging', body: 'Stress SPECT, PET or CMR assess ischemia when anatomy is already known or calcium limits CT. Moderate-severe ischemia with ACS-type symptoms leads to invasive angiography.', src: ['co-ecdp2022'] } },
  ] },
};

function ChestPainDx() {
  return <Tree id="chest-pain-dx" title="ED chest pain pathway" sub="2021 AHA/ACC guideline and 2022 ACC pathway, step by step" src={['co-cp2021', 'co-ecdp2022']} start="start" nodes={CP_NODES} />;
}

/* ═══════════════════════════════ 4. mi-types */

function MiTypes() {
  return (
    <Sorter id="mi-types" title="Injury or infarction, and which kind?" sub="Sort each case with the 2026 Fifth Universal Definition; feedback gives the old 2018 type too" src={['co-udmi5', 'co-udmi4']}
      buckets={[
        { id: 'injury', label: 'Myocardial injury, not MI', hue: 200, hint: 'cTn > 99th percentile, no ischemia' },
        { id: 'primary', label: 'Primary MI', hue: 0, hint: 'former type 1 (and 4b/4c > 30 d)' },
        { id: 'secondary', label: 'Secondary MI', hue: 30, hint: 'former type 2' },
        { id: 'procedure', label: 'Procedure-related MI', hue: 270, hint: 'former types 4a and 5' },
      ]}
      items={[
        { text: 'Plaque rupture in the LAD with thrombus at angiography; troponin rises from 30 to 900 ng/L.', bucket: 'primary', why: 'Acute atherothrombosis is the classic primary MI (2018 type 1).' },
        { text: 'Hemodialysis patient, no symptoms, hs-cTnT 48 then 49 ng/L.', bucket: 'injury', why: 'Elevated but stable values without ischemia: chronic myocardial injury.' },
        { text: 'Atrial fibrillation at 170/min, troponin rising, ST depression resolving with rate control; normal coronaries last year.', bucket: 'secondary', why: 'Supply-demand mismatch from another acute condition with ischemic evidence: secondary MI (2018 type 2).' },
        { text: 'Twelve hours after a complex PCI, a side branch is occluded; new apical hypokinesis and a large troponin rise.', bucket: 'procedure', why: 'A coronary complication within 30 days of a procedure, with acute injury and new wall motion loss: procedure-related MI (2018 type 4a).' },
        { text: 'Postpartum woman with chest pain; angiography shows spontaneous coronary artery dissection.', bucket: 'primary', why: 'The 2026 definition counts SCAD as an acute coronary pathology causing primary MI.' },
        { text: 'Viral myocarditis in a 19-year-old: troponin rising, diffuse ST elevation, normal coronaries, MRI with subepicardial enhancement.', bucket: 'injury', why: 'Acute non-ischemic injury: the troponin rises without an ischemic mechanism.' },
        { text: 'Two days after CABG: troponin far above baseline, new graft occlusion and loss of viable myocardium on imaging.', bucket: 'procedure', why: 'One procedure-related category now covers PCI and CABG (2018 type 5 used > 10 x URL within 48 h).' },
        { text: 'Severe GI bleed with hemoglobin 6 g/dL; troponin rises and anterior ST depression appears; no coronary thrombus.', bucket: 'secondary', why: 'Anemia lowering oxygen supply, with ischemic evidence: secondary MI.' },
        { text: 'Stent thrombosis 8 months after PCI.', bucket: 'primary', why: 'Stent thrombosis, restenosis or graft failure more than 30 days after the procedure is primary MI (2018 type 4b).' },
        { text: 'Sepsis with hypotension; troponin 60 then 140 ng/L, no symptoms, normal ECG and normal wall motion.', bucket: 'injury', why: 'Acute injury without ischemic evidence is not MI, however high the value.' },
      ]}
    />
  );
}

/* ═══════════════════════════════ 5. stemi-clock */

type StemiPreset = 'pci' | 'near' | 'far' | 'contra' | 'late' | 'shock';
const STEMI_PRESETS: Record<StemiPreset, { l: string } & C.StemiInput> = {
  pci: { l: 'At a PCI center', onsetToFmc: 60, pciCapable: true, transferMin: 60, doorInDoorOut: 30, lyticContra: false, shock: false },
  near: { l: 'Transfer 60 min', onsetToFmc: 90, pciCapable: false, transferMin: 60, doorInDoorOut: 30, lyticContra: false, shock: false },
  far: { l: 'Transfer 150 min', onsetToFmc: 90, pciCapable: false, transferMin: 150, doorInDoorOut: 30, lyticContra: false, shock: false },
  contra: { l: 'Far + recent stroke', onsetToFmc: 90, pciCapable: false, transferMin: 150, doorInDoorOut: 30, lyticContra: true, shock: false },
  late: { l: '14 h after onset', onsetToFmc: 840, pciCapable: false, transferMin: 60, doorInDoorOut: 30, lyticContra: false, shock: false },
  shock: { l: 'Shock, far away', onsetToFmc: 120, pciCapable: false, transferMin: 150, doorInDoorOut: 40, lyticContra: false, shock: true },
};
const STRAT_LABEL: Record<C.Strategy, string> = { 'primary-pci': 'Primary PCI here', 'transfer-pci': 'Transfer for primary PCI', lysis: 'Fibrinolysis, then transfer (pharmaco-invasive)', late: 'Beyond 12 h: no fibrinolysis' };

function StemiClock() {
  const [s, setS] = useState<C.StemiInput>(STEMI_PRESETS.far);
  const [preset, setPreset] = useState<StemiPreset | undefined>('far');
  const d = C.stemiDecision(s);
  const set = (p: Partial<C.StemiInput>) => { setS({ ...s, ...p }); setPreset(undefined); };
  const onset = Math.min(s.onsetToFmc, 1080);
  const end = onset + Math.max(d.fmcToDevice, 30) + 60;
  const xMax = Math.max(240, Math.ceil(end / 60) * 60);
  const tone: Tone = d.strategy === 'lysis' ? 'warn' : d.strategy === 'late' ? 'info' : 'stop';
  const ticks = Array.from({ length: Math.floor(xMax / 60) + 1 }, (_, i) => i * 60).filter((_, i, arr) => arr.length < 10 || i % 2 === 0);
  return (
    <Frame id="stemi-clock" title="STEMI reperfusion clock" sub="Symptom onset to reperfusion: set the setting, see the strategy and the time goals" src={['co-gc-acs', 'co-esc2023', 'co-acs2025']}>
      <Chips label="Scenarios" items={(Object.keys(STEMI_PRESETS) as StemiPreset[]).map((k) => ({ v: k, l: STEMI_PRESETS[k].l }))} onPick={(k) => { setS(STEMI_PRESETS[k]); setPreset(k); }} active={preset} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Slider label="Symptom onset to first medical contact" value={s.onsetToFmc} min={0} max={1080} step={15} unit=" min" onChange={(v) => set({ onsetToFmc: v })} hint={`${f1(s.onsetToFmc / 60)} h`} />
        <Slider label={s.pciCapable ? 'FMC to device (wire crossing)' : 'Transport time to the PCI center'} value={s.transferMin} min={10} max={300} step={5} unit=" min" onChange={(v) => set({ transferMin: v })} />
        {!s.pciCapable && <Slider label="Door-in to door-out at the first hospital" value={s.doorInDoorOut} min={10} max={180} step={5} unit=" min" onChange={(v) => set({ doorInDoorOut: v })} hint="ESC goal ≤ 30 min" />}
        <div className="grid gap-2">
          <Toggle label="First contact at a PCI-capable center" on={s.pciCapable} onChange={(v) => set({ pciCapable: v })} />
          <Toggle label="Contraindication to fibrinolysis" on={s.lyticContra} onChange={(v) => set({ lyticContra: v })} hint="e.g. prior intracranial hemorrhage, recent ischemic stroke, suspected dissection, active bleeding" />
          <Toggle label="Cardiogenic shock" on={s.shock} onChange={(v) => set({ shock: v })} />
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <Plot w={480} h={170} x={[0, xMax]} y={[0, 4]} xTicks={ticks} xLabel="Minutes from symptom onset" title="Timeline from symptom onset to reperfusion" pad={{ l: 12, r: 12, t: 12, b: 34 }}>
          {(sx, sy) => {
            const fmc = onset;
            const ecg = fmc + 10;
            const goal = fmc + d.target;
            const device = fmc + d.fmcToDevice;
            const needle = fmc + 30;
            const window12 = 720;
            const bar = (x1: number, x2: number, row: number, col: string, label: string, key: string) => (
              <g key={key}>
                <rect x={sx(Math.min(x1, xMax))} y={sy(row + 0.7)} width={Math.max(2, sx(Math.min(x2, xMax)) - sx(Math.min(x1, xMax)))} height={sy(row) - sy(row + 0.7)} rx={3} fill={col} fillOpacity={0.75} />
                <text x={sx(Math.min(x1, xMax)) + 3} y={sy(row + 0.35) + 3} fontSize={9} fill="white">{label}</text>
              </g>
            );
            return (
              <g>
                {window12 <= xMax && <line x1={sx(window12)} x2={sx(window12)} y1={sy(4)} y2={sy(0)} stroke={RED} strokeDasharray="4 3" />}
                {window12 <= xMax && <text x={sx(window12) - 3} y={sy(3.75)} fontSize={9} textAnchor="end" fill={RED}>12 h</text>}
                {bar(0, fmc, 3, 'hsl(220 10% 55%)', 'onset → FMC', 'a')}
                {bar(fmc, ecg, 2, BLUE, 'ECG', 'b')}
                {d.strategy === 'lysis'
                  ? [bar(fmc, needle, 1, AMBER, 'lysis ≤ 30 min', 'c'), bar(needle + 120, needle + 1440 > xMax ? xMax : needle + 1440, 0, TEAL, 'angiography 2-24 h', 'd')]
                  : d.strategy === 'late' ? [] : [bar(fmc, device, 1, device <= goal ? GREEN : RED, `device ${d.fmcToDevice} min`, 'e')]}
                {d.strategy !== 'late' && <line x1={sx(Math.min(goal, xMax))} x2={sx(Math.min(goal, xMax))} y1={sy(2.9)} y2={sy(0.9)} stroke="currentColor" strokeWidth={1.5} />}
                {d.strategy !== 'late' && <text x={sx(Math.min(goal, xMax)) + 3} y={sy(2.75)} fontSize={9} fill="currentColor">goal {d.target} min</text>}
              </g>
            );
          }}
        </Plot>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="FMC to device" value={`${f0(d.fmcToDevice)} min`} tone={d.fmcToDevice <= d.target ? GREEN : RED} />
        <Stat label="Goal" value={`≤ ${d.target} min`} />
        <Stat label="Since onset" value={`${f1(s.onsetToFmc / 60)} h`} tone={s.onsetToFmc > 720 ? RED : undefined} />
      </div>
      <div className="mt-3"><Verdict tone={tone} title={STRAT_LABEL[d.strategy]}>{d.why}</Verdict></div>
      <Note>ACC/AHA: FMC-to-device ≤ 90 min, ≤ 120 min with transfer. ESC 2023: fibrinolysis when primary PCI within 120 min is not feasible, aiming for treatment within 10 min, door-in-door-out ≤ 30 min. After lysis everyone goes to a PCI center: angiography 2-24 h after success, rescue PCI after failure.</Note>
    </Frame>
  );
}

/* ═══════════════════════════════ 6. acs-meds */

type MedPreset = 'standard' | 'elderTia' | 'af' | 'cabg' | 'light';
const MED_PRESETS: Record<MedPreset, { l: string; at: C.AtInput; creat: number; female: boolean; kind: 'nste' | 'stemi' }> = {
  standard: { l: '58 y STEMI to PCI', at: { age: 58, weight: 84, priorStrokeTia: false, priorIch: false, hbr: false, oac: false, cabgLikely: false, pci: true, activeBleed: false }, creat: 1.0, female: false, kind: 'stemi' },
  elderTia: { l: '79 y, prior TIA', at: { age: 79, weight: 68, priorStrokeTia: true, priorIch: false, hbr: false, oac: false, cabgLikely: false, pci: true, activeBleed: false }, creat: 1.3, female: false, kind: 'nste' },
  af: { l: 'NSTEMI + AF on apixaban', at: { age: 70, weight: 75, priorStrokeTia: false, priorIch: false, hbr: false, oac: true, cabgLikely: false, pci: true, activeBleed: false }, creat: 1.1, female: false, kind: 'nste' },
  cabg: { l: 'Left main, likely CABG', at: { age: 66, weight: 90, priorStrokeTia: false, priorIch: false, hbr: false, oac: false, cabgLikely: true, pci: false, activeBleed: false }, creat: 1.0, female: false, kind: 'nste' },
  light: { l: '54 kg woman, HBR', at: { age: 68, weight: 54, priorStrokeTia: false, priorIch: false, hbr: true, oac: false, cabgLikely: false, pci: true, activeBleed: false }, creat: 1.4, female: true, kind: 'nste' },
};

function AcsMeds() {
  const [at, setAt] = useState<C.AtInput>(MED_PRESETS.standard.at);
  const [creat, setCreat] = useState(1.0);
  const [female, setFemale] = useState(false);
  const [kind, setKind] = useState<'nste' | 'stemi'>('stemi');
  const [preset, setPreset] = useState<MedPreset | undefined>('standard');
  const set = (p: Partial<C.AtInput>) => { setAt({ ...at, ...p }); setPreset(undefined); };
  const plan = C.antithromboticPlan(at);
  const crcl = C.cockcroftGault(at.age, at.weight, creat, female);
  const enox = C.enoxaparin(kind, at.age, at.weight, crcl);
  const bivInf = (crcl < 30 ? 1 : 1.75) * at.weight;
  const pick = (k: MedPreset) => { const p = MED_PRESETS[k]; setAt(p.at); setCreat(p.creat); setFemale(p.female); setKind(p.kind); setPreset(k); };
  return (
    <Frame id="acs-meds" title="ACS antithrombotic builder" sub="Patient factors in, loading and maintenance doses out, with every exclusion explained" src={['co-ticagrelor', 'co-prasugrel', 'co-enox', 'co-bival', 'co-acs2025-ttk', 'co-acs2025-glance']}>
      <Chips label="Patients" items={(Object.keys(MED_PRESETS) as MedPreset[]).map((k) => ({ v: k, l: MED_PRESETS[k].l }))} onPick={pick} active={preset} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Segmented label="Presentation" value={kind} onChange={(v) => { setKind(v); setPreset(undefined); }} options={[{ v: 'stemi', l: 'STEMI' }, { v: 'nste', l: 'NSTE-ACS' }]} />
        <Segmented label="Sex (for creatinine clearance)" value={female ? 'f' : 'm'} onChange={(v) => { setFemale(v === 'f'); setPreset(undefined); }} options={[{ v: 'm', l: 'Male' }, { v: 'f', l: 'Female' }]} />
        <Slider label="Age" value={at.age} min={18} max={100} unit=" y" onChange={(v) => set({ age: v })} />
        <Slider label="Weight" value={at.weight} min={35} max={180} unit=" kg" onChange={(v) => set({ weight: v })} />
        <Slider label="Serum creatinine" value={creat} min={0.4} max={6} step={0.1} unit=" mg/dL" onChange={(v) => { setCreat(v); setPreset(undefined); }} hint={`Cockcroft-Gault ${f0(crcl)} mL/min`} />
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Toggle label="PCI planned" on={at.pci} onChange={(v) => set({ pci: v })} />
        <Toggle label="Prior stroke or TIA" on={at.priorStrokeTia} onChange={(v) => set({ priorStrokeTia: v })} />
        <Toggle label="Prior intracranial hemorrhage" on={at.priorIch} onChange={(v) => set({ priorIch: v })} />
        <Toggle label="Needs oral anticoagulant (AF, VTE, valve)" on={at.oac} onChange={(v) => set({ oac: v })} />
        <Toggle label="High bleeding risk" on={at.hbr} onChange={(v) => set({ hbr: v })} />
        <Toggle label="Urgent CABG likely" on={at.cabgLikely} onChange={(v) => set({ cabgLikely: v })} />
        <Toggle label="Active pathological bleeding" on={at.activeBleed} onChange={(v) => set({ activeBleed: v })} />
      </div>
      <ul className="mt-3 grid gap-2" aria-live="polite">
        {plan.items.map((it) => (
          <li key={it.label}><Verdict tone={it.tone} title={`${it.label}: ${it.dose}`}>{it.why}</Verdict></li>
        ))}
        {!at.activeBleed && (
          <li>
            <Verdict tone="info" title={`Anticoagulant (${kind === 'stemi' ? 'STEMI' : 'NSTE-ACS'})`}>
              <span className="block"><b>Enoxaparin:</b> {enox.bolus ? `${enox.bolus} mg IV bolus + ` : ''}{enox.dose} mg SC {enox.freq}. {enox.note}.</span>
              {at.pci && <span className="block"><b>Bivalirudin at PCI:</b> {f0(0.75 * at.weight)} mg IV bolus, then {f0(bivInf)} mg/h ({crcl < 30 ? '1 mg/kg/h for CrCl < 30 mL/min' : '1.75 mg/kg/h'}).</span>}
              <span className="block">Unfractionated heparin (weight-based) remains the common choice in the cath lab.</span>
            </Verdict>
          </li>
        )}
      </ul>
      <Note>Doses from the FDA labels; strategy from the 2025 ACC/AHA guideline. Ticagrelor or prasugrel is preferred over clopidogrel with PCI; ticagrelor monotherapy after ≥ 1 month is Class 1 for bleeding reduction. Check interactions (strong CYP3A inhibitors with ticagrelor) and the platelet count.</Note>
    </Frame>
  );
}

/* ═══════════════════════════════ 7. grace-risk */

function GraceRisk() {
  const [g, setG] = useState<Omit<C.GraceInput, 'creat'>>({ age: 72, hr: 95, sbp: 105, killip: 2, arrest: false, st: true, markers: true });
  const [creatMg, setCreatMg] = useState(1.3);
  const [vh, setVh] = useState({ instab: false, pain: false, arr: false, mech: false, ahf: false });
  const r = C.gracePoints({ ...g, creat: C.mgdlToUmol(creatMg) });
  const veryHigh = vh.instab || vh.pain || vh.arr || vh.mech || vh.ahf || g.killip >= 3 || g.arrest;
  const high = r.total > 140 || g.markers || g.st;
  const items: [string, number, string][] = [
    ['Age', r.items.age, `${g.age} y`], ['Heart rate', r.items.hr, `${g.hr}/min`], ['Systolic BP', r.items.sbp, `${g.sbp} mmHg`],
    ['Creatinine', r.items.creat, `${f1(creatMg)} mg/dL = ${f0(C.mgdlToUmol(creatMg))} µmol/L`], ['Killip class', r.items.killip, ['I', 'II', 'III', 'IV'][g.killip - 1]],
    ['Cardiac arrest at admission', r.items.arrest, g.arrest ? 'yes' : 'no'], ['ST deviation', r.items.st, g.st ? 'yes' : 'no'], ['Elevated cardiac markers', r.items.markers, g.markers ? 'yes' : 'no'],
  ];
  const maxPts = 383;
  return (
    <Frame id="grace-risk" title="GRACE score and invasive timing" sub="Eight admission variables; total against the 140 line; very-high-risk features override the score" src={['co-grace-table', 'co-fox2006', 'co-esc2023', 'co-acs2025-ttk']}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Slider label="Age" value={g.age} min={20} max={100} unit=" y" onChange={(v) => setG({ ...g, age: v })} />
        <Slider label="Heart rate" value={g.hr} min={40} max={220} unit="/min" onChange={(v) => setG({ ...g, hr: v })} />
        <Slider label="Systolic BP" value={g.sbp} min={60} max={230} unit=" mmHg" onChange={(v) => setG({ ...g, sbp: v })} />
        <Slider label="Creatinine" value={creatMg} min={0.3} max={6} step={0.1} unit=" mg/dL" onChange={setCreatMg} />
        <Segmented label="Killip class" value={String(g.killip)} onChange={(v) => setG({ ...g, killip: Number(v) as 1 | 2 | 3 | 4 })} options={[{ v: '1', l: 'I: no HF' }, { v: '2', l: 'II: rales/S3' }, { v: '3', l: 'III: edema' }, { v: '4', l: 'IV: shock' }]} />
        <div className="grid gap-2">
          <Toggle label="Cardiac arrest at admission" on={g.arrest} onChange={(v) => setG({ ...g, arrest: v })} />
          <Toggle label="ST-segment deviation" on={g.st} onChange={(v) => setG({ ...g, st: v })} />
          <Toggle label="Elevated troponin" on={g.markers} onChange={(v) => setG({ ...g, markers: v })} />
        </div>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border p-3">{items.map(([l, p, d]) => <PointRow key={l} label={l} pts={p} detail={d} />)}<PointRow label="Total" pts={r.total} /></div>
        <svg viewBox="0 0 360 120" className="h-auto w-full" role="img" aria-label={`GRACE total ${r.total}`}>
          <rect x={10} y={40} width={340} height={26} rx={6} fill="hsl(220 10% 55% / .15)" />
          <rect x={10} y={40} width={(340 * Math.min(r.total, maxPts)) / maxPts} height={26} rx={6} fill={r.total > 140 ? RED : r.total > 108 ? AMBER : GREEN} />
          <line x1={10 + (340 * 140) / maxPts} x2={10 + (340 * 140) / maxPts} y1={30} y2={76} stroke="currentColor" strokeWidth={2} />
          <text x={10 + (340 * 140) / maxPts} y={24} fontSize={10} textAnchor="middle" fill="currentColor">140</text>
          <text x={10} y={92} fontSize={10} fill="currentColor">0</text>
          <text x={350} y={92} fontSize={10} textAnchor="end" fill="currentColor">{maxPts}</text>
          <text x={180} y={112} fontSize={12} textAnchor="middle" fill="currentColor" fontWeight={700}>GRACE {r.total}</text>
        </svg>
      </div>
      <div className="mt-3">
        <div className="mb-1 text-sm font-medium">Very-high-risk features (immediate angiography)</div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Toggle label="Hemodynamic instability or shock" on={vh.instab} onChange={(v) => setVh({ ...vh, instab: v })} />
          <Toggle label="Refractory chest pain" on={vh.pain} onChange={(v) => setVh({ ...vh, pain: v })} />
          <Toggle label="Life-threatening arrhythmia" on={vh.arr} onChange={(v) => setVh({ ...vh, arr: v })} />
          <Toggle label="Mechanical complication" on={vh.mech} onChange={(v) => setVh({ ...vh, mech: v })} />
          <Toggle label="Acute heart failure" on={vh.ahf} onChange={(v) => setVh({ ...vh, ahf: v })} />
        </div>
      </div>
      <div className="mt-3">
        {veryHigh
          ? <Verdict tone="stop" title="Immediate invasive strategy">A very-high-risk feature is present (including Killip III-IV or arrest): angiography now, whatever the score.</Verdict>
          : high
            ? <Verdict tone="warn" title="Early invasive: within 24 h (ESC), during the admission (ACC/AHA)">{r.total > 140 ? `GRACE ${r.total} > 140` : 'Confirmed NSTEMI or dynamic ST change'} is a high-risk feature. ESC 2023: angiography within 24 h should be considered; 2025 ACC/AHA: invasive approach with intent to revascularize during the hospitalization.</Verdict>
            : <Verdict tone="ok" title="Selective or routine invasive approach">No high-risk feature: further risk stratification (noninvasive testing) can guide a selective strategy.</Verdict>}
      </div>
      <Note>Points from the GRACE admission nomogram as tabulated in a 2009 review; the probability nomogram is not reproduced. The ESC high-risk cut-off is GRACE &gt; 140. The 2025 ACC/AHA guideline also accepts other validated risk tools.</Note>
    </Frame>
  );
}

/* ═══════════════════════════════ 8. killip-complications */

interface Comp { id: string; name: string; day: number; when: string; hue: number; clue: string; test: string; treat: string }
const COMPS: Comp[] = [
  { id: 'rv', name: 'RV infarction', day: 0, when: 'At presentation', hue: 200, clue: 'Inferior STEMI with hypotension, clear lungs and raised JVP; ST elevation in V4R.', test: 'Right-sided leads (V4R); echo shows a dilated, hypokinetic RV.', treat: 'Reperfuse; cautious fluid; avoid nitrates, diuretics and morphine; RV-predominant shock may need temporary RV support.' },
  { id: 'shock', name: 'Cardiogenic shock', day: 0.5, when: 'Hours to days', hue: 0, clue: 'SBP < 90 mmHg or vasopressors with hypoperfusion (cool limbs, oliguria, lactate).', test: 'Echo for LV function and mechanical lesions; right heart catheter for hemodynamics.', treat: 'Emergency culprit-vessel PCI (non-culprit PCI not routine); transfer to a shock center; microaxial flow pump in selected patients (2a); routine IABP or VA-ECMO not recommended.' },
  { id: 'vsr', name: 'Ventricular septal rupture', day: 4, when: 'Days 3-5', hue: 30, clue: 'New harsh pansystolic murmur at the lower left sternal edge, shock and congestion; 70% after anterior MI.', test: 'Echo shows the left-to-right shunt; right heart catheter shows an O2 step-up from RA to PA.', treat: 'Afterload reduction and mechanical support; emergency surgery for refractory shock; operative mortality about 40%, uncorrected about 80% at 30 days.' },
  { id: 'pmr', name: 'Papillary muscle rupture', day: 3.5, when: 'Days 3-5', hue: 300, clue: 'Flash pulmonary edema after inferior or lateral MI (posteromedial muscle, single blood supply); the murmur can be soft or absent.', test: 'TTE may miss partial rupture; TEE is highly sensitive (flail leaflet, eccentric jet).', treat: 'Emergency mitral valve surgery, ideally within 24 h; vasodilators, IABP or MCS as a bridge; transcatheter edge-to-edge repair only if surgery is prohibitive.' },
  { id: 'fwr', name: 'Free wall rupture', day: 5, when: 'Days 3-5', hue: 350, clue: 'Sudden tamponade or PEA, often after late or failed reperfusion; may follow recurrent pain and nausea.', test: 'Echo: pericardial effusion with tamponade physiology.', treat: 'Immediate surgical repair; mortality > 50%.' },
  { id: 'pseudo', name: 'LV pseudoaneurysm', day: 21, when: 'Weeks to years', hue: 260, clue: 'Contained rupture, usually inferior or lateral wall; heart failure, chest pain or none.', test: 'Echo or CT: cavity with a narrow neck.', treat: 'Urgent surgical repair; percutaneous closure at expert centers.' },
  { id: 'aneurysm', name: 'True LV aneurysm', day: 42, when: 'Weeks to months', hue: 175, clue: 'After LAD occlusion; persistent ST elevation, heart failure, ventricular arrhythmia, thrombus.', test: 'Echo or CMR: thinned, dyskinetic wall with a wide neck.', treat: 'Mostly medical; surgery for refractory HF, arrhythmia or embolism.' },
];
const dayX = (d: number) => (d <= 7 ? 20 + d * 30 : d <= 28 ? 230 + (d - 7) * 3.5 : Math.min(345, 303.5 + (d - 28) * 1));

function KillipComplications() {
  const [sel, setSel] = useState('pmr');
  const [killip, setKillip] = useState('1');
  const c = COMPS.find((x) => x.id === sel) ?? COMPS[0];
  const KILLIP: Record<string, string> = { '1': 'No clinical heart failure.', '2': 'Rales in the lower lung fields, S3 or raised JVP.', '3': 'Frank pulmonary edema.', '4': 'Cardiogenic shock: hypotension with hypoperfusion.' };
  return (
    <Frame id="killip-complications" title="After the infarct: complications by day" sub="Tap a complication on the timeline for recognition and management" src={['co-mech2021', 'co-acs2025-ttk', 'co-ccf-acs']}>
      <svg viewBox="0 0 360 150" className="h-auto w-full" role="group" aria-label="Post-MI complication timeline">
        <line x1={20} x2={345} y1={110} y2={110} stroke="currentColor" strokeOpacity={0.5} />
        {[0, 1, 3, 5, 7].map((d) => <g key={`d${d}`}><line x1={dayX(d)} x2={dayX(d)} y1={106} y2={114} stroke="currentColor" /><text x={dayX(d)} y={126} fontSize={9} textAnchor="middle" fill="currentColor">d{d}</text></g>)}
        <text x={dayX(21)} y={126} fontSize={9} textAnchor="middle" fill="currentColor">wk 3</text>
        <text x={dayX(42)} y={126} fontSize={9} textAnchor="middle" fill="currentColor">wk 6+</text>
        <rect x={dayX(3)} y={100} width={dayX(5) - dayX(3)} height={20} fill="hsl(0 72% 52% / .12)" />
        <text x={(dayX(3) + dayX(5)) / 2} y={142} fontSize={9} textAnchor="middle" fill={RED}>days 3-5: rupture window</text>
        {COMPS.map((x, i) => {
          const cx = dayX(x.day);
          const cy = 20 + (i % 4) * 22;
          const on = x.id === sel;
          return (
            <g key={x.id} role="button" tabIndex={0} aria-pressed={on} aria-label={x.name} onClick={() => setSel(x.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(x.id); } }} style={{ cursor: 'pointer' }}>
              <line x1={cx} x2={cx} y1={cy + 6} y2={110} stroke={`hsl(${x.hue} 65% 50%)`} strokeOpacity={0.6} />
              <circle cx={cx} cy={cy} r={on ? 8 : 6} fill={`hsl(${x.hue} 65% 50%)`} stroke={on ? 'currentColor' : 'none'} strokeWidth={2} />
              <text x={cx + (cx > 280 ? -10 : 10)} y={cy + 3} fontSize={9} textAnchor={cx > 280 ? 'end' : 'start'} fill="currentColor" fontWeight={on ? 700 : 400}>{x.name}</text>
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {COMPS.map((x) => (
          <button key={x.id} type="button" onClick={() => setSel(x.id)} aria-pressed={x.id === sel} className={cn('rounded-full border px-2.5 py-1 text-xs', x.id === sel && 'border-primary bg-primary/10')}>{x.name}</button>
        ))}
      </div>
      <div className="mt-3 rounded-xl border p-3 text-sm" aria-live="polite">
        <div className="font-semibold" style={{ color: `hsl(${c.hue} 65% 45%)` }}>{c.name} · {c.when}</div>
        <p className="mt-1"><b>Clues:</b> {c.clue}</p>
        <p className="mt-1"><b>Confirm:</b> {c.test}</p>
        <p className="mt-1"><b>Manage:</b> {c.treat}</p>
      </div>
      <div className="mt-3">
        <Segmented label="Killip class at presentation" value={killip} onChange={setKillip} options={[{ v: '1', l: 'I' }, { v: '2', l: 'II' }, { v: '3', l: 'III' }, { v: '4', l: 'IV' }]} />
        <p className="mt-1 text-sm">{KILLIP[killip]} {killip === '1' ? '' : `Adds ${[0, 21, 43, 64][Number(killip) - 1]} GRACE points.`} {Number(killip) >= 3 ? 'Killip III-IV is a very-high-risk feature: immediate angiography.' : ''}</p>
      </div>
      <Note>Incidences in the reperfusion era: septal rupture about 0.3%, papillary muscle rupture 0.05-0.26%; free wall rupture is often out-of-hospital sudden death. A new murmur, sudden pulmonary edema or hypotension on days 3-5 means a bedside echo now.</Note>
    </Frame>
  );
}

/* ═══════════════════════════════ 9. prevent-calc */

type PrevPreset = 'paper' | 'paperSmoke' | 'man45' | 'ckd';
const PREV_PRESETS: Record<PrevPreset, { l: string; p: C.PreventInput }> = {
  paper: { l: 'Paper example (woman 50)', p: { female: true, age: 50, tc: 240, hdl: 55, sbp: 160, bpTx: true, statin: false, dm: false, smoker: false, egfr: 90, bmi: 35 } },
  paperSmoke: { l: 'Same, smoking', p: { female: true, age: 50, tc: 240, hdl: 55, sbp: 160, bpTx: true, statin: false, dm: false, smoker: true, egfr: 90, bmi: 35 } },
  man45: { l: 'Man 45, smoker', p: { female: false, age: 45, tc: 210, hdl: 40, sbp: 138, bpTx: false, statin: false, dm: false, smoker: true, egfr: 95, bmi: 29 } },
  ckd: { l: 'Man 66, diabetes, CKD', p: { female: false, age: 66, tc: 190, hdl: 42, sbp: 146, bpTx: true, statin: false, dm: true, smoker: false, egfr: 48, bmi: 31 } },
};

function PreventCalc() {
  const [p, setP] = useState<C.PreventInput>(PREV_PRESETS.paper.p);
  const [preset, setPreset] = useState<PrevPreset | undefined>('paper');
  const [outcome, setOutcome] = useState<C.PreventOutcome>('ascvd');
  const set = (x: Partial<C.PreventInput>) => { setP({ ...p, ...x }); setPreset(undefined); };
  const cvd = C.prevent10(p, 'cvd');
  const asc = C.prevent10(p, 'ascvd');
  const hf = C.prevent10(p, 'hf');
  const cat = C.preventCategory(asc.risk);
  const shown = outcome === 'cvd' ? cvd : outcome === 'ascvd' ? asc : hf;
  const terms = shown.terms.filter((t) => t.label !== 'Baseline (intercept)');
  const maxAbs = Math.max(0.5, ...terms.map((t) => Math.abs(t.logit)));
  return (
    <Frame id="prevent-calc" title="PREVENT 10-year risk" sub="AHA PREVENT base equations (2024): total CVD, ASCVD and heart failure, with each input's push on the log-odds" src={['co-prevent', 'co-lipid2026']}>
      <Chips label="Patients" items={(Object.keys(PREV_PRESETS) as PrevPreset[]).map((k) => ({ v: k, l: PREV_PRESETS[k].l }))} onPick={(k) => { setP(PREV_PRESETS[k].p); setPreset(k); }} active={preset} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Segmented label="Sex" value={p.female ? 'f' : 'm'} onChange={(v) => set({ female: v === 'f' })} options={[{ v: 'f', l: 'Female' }, { v: 'm', l: 'Male' }]} />
        <Slider label="Age" value={p.age} min={30} max={79} unit=" y" onChange={(v) => set({ age: v })} />
        <Slider label="Total cholesterol" value={p.tc} min={130} max={320} unit=" mg/dL" onChange={(v) => set({ tc: v })} />
        <Slider label="HDL cholesterol" value={p.hdl} min={20} max={100} unit=" mg/dL" onChange={(v) => set({ hdl: v })} hint={`non-HDL ${f0(p.tc - p.hdl)} mg/dL`} />
        <Slider label="Systolic BP" value={p.sbp} min={90} max={200} unit=" mmHg" onChange={(v) => set({ sbp: v })} />
        <Slider label="eGFR" value={p.egfr} min={15} max={140} unit=" mL/min/1.73 m²" onChange={(v) => set({ egfr: v })} />
        <Slider label="BMI (heart failure model)" value={p.bmi} min={18.5} max={39.9} step={0.1} unit=" kg/m²" onChange={(v) => set({ bmi: v })} />
        <div className="grid gap-2">
          <Toggle label="On BP medication" on={p.bpTx} onChange={(v) => set({ bpTx: v })} />
          <Toggle label="On a statin" on={p.statin} onChange={(v) => set({ statin: v })} />
          <Toggle label="Diabetes" on={p.dm} onChange={(v) => set({ dm: v })} />
          <Toggle label="Current smoker" on={p.smoker} onChange={(v) => set({ smoker: v })} />
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2" aria-live="polite">
        <Stat label="Total CVD" value={`${f1(cvd.risk)}%`} />
        <Stat label="ASCVD" value={`${f1(asc.risk)}%`} tone={cat.tone === 'stop' ? RED : cat.tone === 'warn' ? AMBER : undefined} />
        <Stat label="Heart failure" value={`${f1(hf.risk)}%`} />
      </div>
      <div className="mt-3"><Verdict tone={cat.tone} title={`10-year PREVENT-ASCVD ${f1(asc.risk)}%: ${cat.label}`}>{cat.plan}</Verdict></div>
      <div className="mt-3">
        <Segmented label="Show contributions for" value={outcome} onChange={setOutcome} options={[{ v: 'cvd', l: 'Total CVD' }, { v: 'ascvd', l: 'ASCVD' }, { v: 'hf', l: 'Heart failure' }]} />
        <svg viewBox={`0 0 360 ${terms.length * 22 + 20}`} className="mt-2 h-auto w-full" role="img" aria-label="Contribution of each input to the log-odds">
          <line x1={230} x2={230} y1={4} y2={terms.length * 22 + 6} stroke="currentColor" strokeOpacity={0.5} />
          {terms.map((t, i) => {
            const w = (Math.abs(t.logit) / maxAbs) * 120;
            const y = 8 + i * 22;
            return (
              <g key={t.label}>
                <text x={4} y={y + 11} fontSize={10} fill="currentColor">{t.label}</text>
                <rect x={t.logit >= 0 ? 230 : 230 - w} y={y} width={Math.max(1, w)} height={14} rx={3} fill={t.logit >= 0 ? RED : GREEN} fillOpacity={0.8} />
                <text x={t.logit >= 0 ? 232 + w : 228 - w} y={y + 11} fontSize={9} textAnchor={t.logit >= 0 ? 'start' : 'end'} fill="currentColor">{t.logit >= 0 ? '+' : ''}{t.logit.toFixed(2)}</text>
              </g>
            );
          })}
          <text x={230} y={terms.length * 22 + 18} fontSize={9} textAnchor="middle" fill="currentColor">0 = average (age 55, non-HDL 135 mg/dL, SBP 130, eGFR 90)</text>
        </svg>
      </div>
      <Note>Risk = e^x / (1 + e^x), where x sums the intercept and these terms (age centered at 55 per 10 y; non-HDL-C per mmol/L above 3.5; SBP spline at 110 mmHg; eGFR spline at 60 mL/min/1.73 m²). Female equations reproduce the paper&apos;s worked example (5.4% / 3.6% / 2.5%). Male heart-failure coefficients are not yet confirmed against the supplement. The 2026 guideline replaced the Pooled Cohort Equations with PREVENT; do not use it in FH or after an ASCVD event.</Note>
    </Frame>
  );
}

/* ═══════════════════════════════ 10. cac-risk */

function CacRisk() {
  const [cac, setCac] = useState(140);
  const [p75, setP75] = useState(false);
  const [hiRisk, setHiRisk] = useState(false);
  const bands = [
    { lo: 0, hi: 1, l: '0', col: GREEN },
    { lo: 1, hi: 100, l: '1-99', col: AMBER },
    { lo: 100, hi: 300, l: '100-299', col: 'hsl(20 85% 52%)' },
    { lo: 300, hi: 1000, l: '300-999', col: RED },
    { lo: 1000, hi: 1600, l: '≥ 1000', col: 'hsl(340 70% 45%)' },
  ];
  const xOf = (v: number) => 10 + (Math.log10(Math.min(v, 1600) + 1) / Math.log10(1601)) * 340;
  let tone: Tone; let title: string; let body: string;
  if (cac === 0) {
    tone = hiRisk ? 'warn' : 'ok';
    title = hiRisk ? 'CAC 0, but smoker, diabetes or strong family history' : 'CAC 0: deferring a statin is reasonable';
    body = hiRisk ? 'A score of 0 does not remove the risk of smoking, diabetes or a strong family history; treat according to risk.' : 'Without higher-risk conditions, deferring therapy and repeating assessment in 3-7 years is reasonable if the patient prefers.';
  } else if (cac < 100 && !p75) {
    tone = 'info'; title = 'CAC 1-99 (< 75th percentile): moderate-intensity statin'; body = 'Subclinical plaque is present. LDL-C goal < 100 mg/dL (non-HDL-C < 130 mg/dL).';
  } else if (cac < 300) {
    tone = 'warn'; title = `${cac < 100 ? 'CAC ≥ 75th percentile' : 'CAC 100-299'}: start lipid-lowering therapy`; body = 'Statin first line. LDL-C goal < 70 mg/dL (non-HDL-C < 100 mg/dL).';
  } else if (cac < 1000) {
    tone = 'stop'; title = 'CAC 300-999: intensify'; body = 'Higher-intensity statin, adding ezetimibe, a PCSK9 antibody or bempedoic acid if needed. LDL-C < 70 mg/dL; < 55 mg/dL is optional.';
  } else {
    tone = 'stop'; title = 'CAC ≥ 1000: treat like very high risk'; body = 'LDL-C goal < 55 mg/dL (non-HDL-C < 85 mg/dL); event rates approach those of clinical ASCVD.';
  }
  return (
    <Frame id="cac-risk" title="Coronary calcium to statin decision" sub="2026 ACC/AHA: CAC reclassifies borderline and intermediate risk (men ≥ 40, women ≥ 45)" src={['co-lipid2026', 'co-lipid2018']}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Slider label="CAC (Agatston units)" value={cac} min={0} max={1500} step={cac < 100 ? 1 : 10} onChange={setCac} />
        <div className="grid gap-2">
          <Toggle label="≥ 75th percentile for age, sex and race" on={p75} onChange={setP75} />
          <Toggle label="Smoker, diabetes or strong family history" on={hiRisk} onChange={setHiRisk} />
        </div>
      </div>
      <svg viewBox="0 0 360 70" className="mt-3 h-auto w-full" role="img" aria-label={`CAC ${cac} on a logarithmic scale`}>
        {bands.map((b) => (
          <g key={b.l}>
            <rect x={xOf(b.lo)} y={18} width={Math.max(4, xOf(b.hi) - xOf(b.lo))} height={20} fill={b.col} fillOpacity={0.35} />
            <text x={(xOf(b.lo) + xOf(b.hi)) / 2} y={52} fontSize={9} textAnchor="middle" fill="currentColor">{b.l}</text>
          </g>
        ))}
        <polygon points={`${xOf(cac)},14 ${xOf(cac) - 6},4 ${xOf(cac) + 6},4`} fill="currentColor" />
        <text x={180} y={66} fontSize={9} textAnchor="middle" fill="currentColor">log scale</text>
      </svg>
      <div className="mt-2"><Verdict tone={tone} title={title}>{body}</Verdict></div>
      <Note>About 40% of intermediate-risk adults have CAC 0 and about 25% have CAC ≥ 100, with event rates like high-risk patients. CAC is for asymptomatic primary prevention; it does not evaluate acute chest pain.</Note>
    </Frame>
  );
}

/* ═══════════════════════════════ 11. lipid-planner */

type Cat = 'prim' | 'primHigh' | 'ascvd' | 'vhr' | 'fh';
const CATS: Record<Cat, { l: string; goal: number; start: C.LdlStep; why: string }> = {
  prim: { l: 'Primary, PREVENT 5-<10%', goal: 100, start: 'moderate', why: 'Intermediate risk: moderate- to high-intensity statin, LDL-C < 100 mg/dL.' },
  primHigh: { l: 'Primary, ≥ 10% or CAC ≥ 100', goal: 70, start: 'high', why: 'High risk or subclinical atherosclerosis: high-intensity statin, LDL-C < 70 mg/dL.' },
  ascvd: { l: 'Clinical ASCVD', goal: 70, start: 'high', why: 'Clinical ASCVD: high-intensity statin, LDL-C < 70 mg/dL (optional < 55).' },
  vhr: { l: 'Very high-risk ASCVD', goal: 55, start: 'high', why: 'Very high risk (recent ACS plus other events or conditions): LDL-C < 55 mg/dL.' },
  fh: { l: 'LDL-C ≥ 190 or FH', goal: 100, start: 'high', why: 'Severe hypercholesterolemia: maximally tolerated statin; LDL-C < 100 mg/dL, < 70 with risk factors, < 55 with ASCVD.' },
};
const ADDONS: C.LdlStep[] = ['ezetimibe', 'pcsk9', 'inclisiran', 'bempedoic'];

function LipidPlanner() {
  const [ldl, setLdl] = useState(165);
  const [cat, setCat] = useState<Cat>('ascvd');
  const [chain, setChain] = useState<C.LdlStep[]>(['ezetimibe']);
  const def = CATS[cat];
  const steps: C.LdlStep[] = [def.start, ...chain];
  const vals = C.applyLdlSteps(ldl, steps);
  const final = vals[vals.length - 1] ?? ldl;
  const reached = final < def.goal;
  const firstAt = vals.findIndex((v) => v < def.goal);
  const yTop = Math.max(60, Math.ceil((ldl * 1.1) / 20) * 20);
  const bars: [string, number][] = [['Untreated', ldl], ...steps.map((s, i): [string, number] => [C.LDL_STEPS[s].label, vals[i]])];
  const toggle = (s: C.LdlStep) => setChain(chain.includes(s) ? chain.filter((x) => x !== s) : [...chain, s]);
  const both = chain.includes('pcsk9') && chain.includes('inclisiran');
  return (
    <Frame id="lipid-planner" title="LDL-C planner" sub="Start from untreated LDL-C, pick the risk group, stack therapies and watch the goal line" src={['co-lipid2026', 'co-lipid2018', 'co-improveit', 'co-fourier', 'co-orion', 'co-clearout', 'co-acs2025-ttk']}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Slider label="Untreated LDL-C" value={ldl} min={60} max={400} step={5} unit=" mg/dL" onChange={setLdl} hint={`${f1(ldl * 0.02586)} mmol/L`} />
        <Segmented label="Risk group (2026 goals)" value={cat} onChange={setCat} options={(Object.keys(CATS) as Cat[]).map((k) => ({ v: k, l: CATS[k].l }))} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Add-on therapies">
        {ADDONS.map((s) => (
          <button key={s} type="button" aria-pressed={chain.includes(s)} onClick={() => toggle(s)} className={cn('rounded-xl border px-3 py-1.5 text-sm transition', chain.includes(s) ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>
            {chain.includes(s) ? '✓ ' : '+ '}{C.LDL_STEPS[s].label} <span className="text-xs text-muted-foreground">({C.LDL_STEPS[s].range})</span>
          </button>
        ))}
      </div>
      <div className="mt-3 overflow-x-auto">
        <Plot w={Math.max(360, bars.length * 70)} h={230} x={[0, bars.length]} y={[0, yTop]} yTicks={Array.from({ length: Math.floor(yTop / 40) + 1 }, (_, i) => i * 40)} yLabel="LDL-C (mg/dL)" title="LDL-C after each step against the goal">
          {(sx, sy) => (
            <g>
              {bars.map(([l, v], i) => (
                <g key={`${l}-${i}`}>
                  <rect x={sx(i + 0.15)} y={sy(v)} width={sx(i + 0.85) - sx(i + 0.15)} height={sy(0) - sy(v)} rx={4} fill={i === 0 ? 'hsl(220 10% 55%)' : v < def.goal ? GREEN : BLUE} fillOpacity={0.8} />
                  <text x={sx(i + 0.5)} y={sy(v) - 4} fontSize={10} textAnchor="middle" fill="currentColor">{f0(v)}</text>
                  <text x={sx(i + 0.5)} y={sy(0) + 12} fontSize={8} textAnchor="middle" fill="currentColor">{l.replace('-intensity statin', ' statin').replace(' 10 mg', '')}</text>
                </g>
              ))}
              <line x1={sx(0)} x2={sx(bars.length)} y1={sy(def.goal)} y2={sy(def.goal)} stroke={RED} strokeDasharray="5 3" strokeWidth={1.5} />
              <text x={sx(bars.length) - 2} y={sy(def.goal) - 4} fontSize={10} textAnchor="end" fill={RED}>goal &lt; {def.goal}</text>
            </g>
          )}
        </Plot>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Verdict tone={reached ? 'ok' : 'warn'} title={reached ? `At goal after step ${firstAt + 1}: ${f0(final)} mg/dL` : `Not at goal: ${f0(final)} mg/dL vs < ${def.goal}`}>
          {def.why} {reached ? '' : `Needs about ${f0(C.neededPct(final, def.goal))}% more lowering: ${chain.includes('pcsk9') || chain.includes('inclisiran') ? 'check adherence and consider a further agent or a lipid specialist.' : 'a PCSK9 antibody or inclisiran gives about 50-60% more.'}`}
        </Verdict>
        <Verdict tone="info" title="Arithmetic: effects multiply">
          {ldl} × {steps.map((s) => (1 - C.LDL_STEPS[s].pct / 100).toFixed(2)).join(' × ')} = {f0(final)} mg/dL ({f0(100 - (100 * final) / Math.max(ldl, 1))}% total, not the sum of the percentages).
          {both && ' PCSK9 antibody and inclisiran act on the same pathway; they are alternatives, not a combination.'}
        </Verdict>
      </div>
      <Note>Effect sizes: statins by intensity (2018 table; moderate drawn at 30%, high at 50%); ezetimibe 23% (IMPROVE-IT), evolocumab 59% (FOURIER), inclisiran about 50% (ORION-10/11), bempedoic acid 21% (CLEAR Outcomes). After ACS the 2025 guideline adds a nonstatin at LDL-C ≥ 70 mg/dL and supports intensifying at 55-69. Recheck lipids 4-12 weeks after each change.</Note>
    </Frame>
  );
}

/* ═══════════════════════════════ 12. fh-score */

function FhScore() {
  const [family, setFamily] = useState<'0' | '1' | '2'>('1');
  const [clinical, setClinical] = useState<'0' | '1' | '2'>('0');
  const [exam, setExam] = useState<'0' | '4' | '6'>('6');
  const [ldlMg, setLdlMg] = useState(268);
  const [mutation, setMutation] = useState(false);
  const r = C.dlcn({ family: Number(family) as 0 | 1 | 2, clinical: Number(clinical) as 0 | 1 | 2, exam: Number(exam) as 0 | 4 | 6, ldlMgDl: ldlMg, mutation });
  const ldlPts = C.dlcnLdlPoints(ldlMg);
  const tone: Tone = r.total > 8 ? 'stop' : r.total >= 6 ? 'warn' : r.total >= 3 ? 'info' : 'ok';
  const segs = [{ lo: 0, hi: 3, l: 'Unlikely', col: GREEN }, { lo: 3, hi: 6, l: 'Possible', col: BLUE }, { lo: 6, hi: 9, l: 'Probable', col: AMBER }, { lo: 9, hi: 31, l: 'Definite', col: RED }];
  const xs = (v: number) => 10 + (Math.min(v, 30) / 30) * 340;
  return (
    <Frame id="fh-score" title="Dutch Lipid Clinic Network score" sub="Adults: highest score per group, summed; definite FH above 8" src={['co-dlcn', 'co-lipid2026']}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Segmented label="Family history (highest)" value={family} onChange={setFamily} options={[{ v: '0', l: '0: none' }, { v: '1', l: '1: FDR premature CHD or LDL > 95th pct' }, { v: '2', l: '2: FDR xanthoma/arcus or child LDL > 95th pct' }]} />
        <Segmented label="Personal history (highest)" value={clinical} onChange={setClinical} options={[{ v: '0', l: '0: none' }, { v: '1', l: '1: premature cerebral/peripheral disease' }, { v: '2', l: '2: premature CHD' }]} />
        <Segmented label="Examination (highest)" value={exam} onChange={setExam} options={[{ v: '0', l: '0: none' }, { v: '4', l: '4: corneal arcus < 45 y' }, { v: '6', l: '6: tendon xanthoma' }]} />
        <Slider label={`LDL-C (${ldlPts} points)`} value={ldlMg} min={100} max={500} step={1} unit=" mg/dL" onChange={setLdlMg} hint={`${f1(ldlMg * 0.02586)} mmol/L · 155-190: 1, 191-250: 3, 251-325: 5, > 325: 8`} />
        <Toggle label="Causal variant in LDLR, APOB or PCSK9 (8)" on={mutation} onChange={setMutation} />
      </div>
      <div className="mt-3 rounded-xl border p-3">
        <PointRow label="Family history" pts={Number(family)} />
        <PointRow label="Personal history" pts={Number(clinical)} />
        <PointRow label="Examination" pts={Number(exam)} />
        <PointRow label="LDL-C" pts={ldlPts} detail={`${ldlMg} mg/dL`} />
        <PointRow label="DNA" pts={mutation ? 8 : 0} />
        <PointRow label="Total" pts={r.total} />
      </div>
      <svg viewBox="0 0 360 60" className="mt-3 h-auto w-full" role="img" aria-label={`Score ${r.total}, ${r.label}`}>
        {segs.map((s) => (
          <g key={s.l}>
            <rect x={xs(s.lo)} y={16} width={xs(s.hi) - xs(s.lo)} height={18} fill={s.col} fillOpacity={0.35} />
            <text x={(xs(s.lo) + xs(Math.min(s.hi, 14))) / 2} y={48} fontSize={9} textAnchor="middle" fill="currentColor">{s.l}</text>
          </g>
        ))}
        <polygon points={`${xs(r.total)},14 ${xs(r.total) - 6},4 ${xs(r.total) + 6},4`} fill="currentColor" />
      </svg>
      <div className="mt-2"><Verdict tone={tone} title={`${r.total} points: ${r.label}`}>
        {r.total >= 6 ? 'Treat with a maximally tolerated statin, offer genetic testing and cascade screening of first-degree relatives; do not use PREVENT to estimate risk.' : r.total >= 3 ? 'Possible FH: exclude secondary causes, review family history, consider genetic testing if LDL-C ≥ 160 mg/dL.' : 'FH unlikely on these criteria; manage by risk category.'}
      </Verdict></div>
      <Note>The DLCN criteria are for adults. In children, use LDL-C with family history (screen at 9-11 years, from 2 years with a family history); the 2026 guideline recommends genetic testing at LDL-C ≥ 190 mg/dL.</Note>
    </Frame>
  );
}

/* ═══════════════════════════════ registry */

export const TOOLS_CORONARY: Record<string, () => ReactElement> = {
  'troponin-algo': () => <TroponinAlgo />,
  'heart-score': () => <HeartScore />,
  'chest-pain-dx': () => <ChestPainDx />,
  'mi-types': () => <MiTypes />,
  'stemi-clock': () => <StemiClock />,
  'acs-meds': () => <AcsMeds />,
  'grace-risk': () => <GraceRisk />,
  'killip-complications': () => <KillipComplications />,
  'prevent-calc': () => <PreventCalc />,
  'cac-risk': () => <CacRisk />,
  'lipid-planner': () => <LipidPlanner />,
  'fh-score': () => <FhScore />,
};

