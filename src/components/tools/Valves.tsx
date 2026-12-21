/* eslint-disable react-refresh/only-export-components */
import { useMemo, useState, type ReactElement } from 'react';
import { Frame, Stat } from './Frame';
import { Sorter, Tree, type SortItem, type TreeNode } from './Kit';
import { Slider, Toggle, Segmented, Verdict, type Tone } from '@/components/ui/Controls';
import { Plot } from '@/components/ui/Plot';
import { pathOf } from '@/lib/plot';
import { cn } from '@/lib/utils';
import * as V from '@/lib/clinical/valves';

/* ───────────────────────── shared bits */
const BLUE = 'hsl(215 75% 55%)';
const RED = 'hsl(0 70% 52%)';
const GREEN = 'hsl(150 60% 40%)';
const AMBER = 'hsl(38 92% 50%)';
const VIOLET = 'hsl(265 60% 58%)';
const TEAL = 'hsl(165 70% 40%)';
const fx = (v: number, dp = 1) => (Number.isFinite(v) ? v.toFixed(dp) : '–');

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

function Check({ label, on, onChange, hint, bad }: { label: string; on: boolean; onChange: (v: boolean) => void; hint?: string; bad?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className={cn('flex w-full items-start gap-2 rounded-xl border px-3 py-2 text-left text-sm transition', on ? (bad ? 'border-rose-500 bg-rose-500/10' : 'border-primary bg-primary/10') : 'hover:bg-muted')}>
      <span aria-hidden className={cn('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] font-bold', on ? (bad ? 'border-rose-500 bg-rose-500 text-white' : 'border-primary bg-primary text-primary-foreground') : '')}>{on ? '✓' : ''}</span>
      <span className="min-w-0">
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </button>
  );
}

/* ═══════════════════════════════ 1. CW Doppler of aortic stenosis */
type AsPreset = 'hg' | 'classic' | 'paradox' | 'moderate';
const AS_PRESETS: Record<AsPreset, { l: string; vmax: number; et: number; d: number; vtiL: number; ef: number; ht: number; wt: number; female: boolean }> = {
  hg: { l: 'Severe, high gradient', vmax: 4.6, et: 320, d: 2.1, vtiL: 21, ef: 60, ht: 172, wt: 78, female: false },
  classic: { l: 'Classic low-flow (LVEF 30%)', vmax: 3.3, et: 290, d: 2.2, vtiL: 13, ef: 30, ht: 175, wt: 80, female: false },
  paradox: { l: 'Paradoxical low-flow', vmax: 3.5, et: 300, d: 1.9, vtiL: 15, ef: 65, ht: 158, wt: 62, female: true },
  moderate: { l: 'Moderate AS', vmax: 3.3, et: 300, d: 2.2, vtiL: 24, ef: 60, ht: 170, wt: 75, female: false },
};
function lvotEnvelope(vti: number, etMs: number, n = 120) {
  const shape = (x: number) => Math.sin(Math.PI * x) ** 0.8;
  let mean = 0;
  for (let i = 0; i <= n; i++) mean += shape(i / n);
  mean /= n + 1;
  const peak = (V.clamp(vti, 1, 60) / 100) / ((V.clamp(etMs, 100, 600) / 1000) * mean);
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) pts.push([(i / n) * etMs, peak * shape(i / n)]);
  return { pts, peak };
}

function DopplerAs() {
  const [p, setP] = useState(AS_PRESETS.hg);
  const set = (k: keyof typeof p, v: number | boolean) => setP((o) => ({ ...o, [k]: v }));
  const r = useMemo(() => {
    const env = V.asEnvelope(p.vmax, p.et);
    const lv = lvotEnvelope(p.vtiL, p.et);
    const ava = V.continuityAva(p.d, p.vtiL, env.vti);
    const bsa = V.bsaMosteller(p.ht, p.wt);
    const sv = V.strokeVolume(p.d, p.vtiL);
    const svi = V.indexed(sv, bsa);
    const dvi = V.dvi(p.vtiL, env.vti);
    const avai = V.indexed(ava, bsa);
    const cls = V.asPattern({ vmax: p.vmax, mg: env.mg, ava, avai, lvef: p.ef, svi });
    return { env, lv, ava, bsa, sv, svi, dvi, avai, cls };
  }, [p]);
  const tone: Tone = r.cls.pattern === 'normal' || r.cls.pattern === 'mild' ? 'ok' : r.cls.pattern === 'moderate' ? 'info' : r.cls.pattern === 'nflg' || r.cls.pattern === 'discordHigh' ? 'warn' : 'stop';
  const ct = p.female ? 1300 : 2000;
  const neg = (pts: [number, number][]) => pts.map(([t, v]) => [t, -v] as [number, number]);
  const lowFlowish = r.cls.pattern === 'lflgParadox' || r.cls.pattern === 'nflg' || r.cls.pattern === 'lflgClassic';
  return (
    <Frame id="doppler-as" title="Aortic stenosis: CW Doppler and continuity equation" sub="The envelope is generated from Vmax and ejection time; the LVOT signal from its VTI. Every number below is computed from the traces." src={['vl-acc2020', 'vl-ase-as2017', 'vl-acc-kp1']}>
      <Chips label="Preset" items={(Object.keys(AS_PRESETS) as AsPreset[]).map((k) => ({ v: k, l: AS_PRESETS[k].l }))} onPick={(k) => setP(AS_PRESETS[k])} />
      <div className="mt-3 grid min-w-0 gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="min-w-0">
          <Plot w={360} h={250} x={[0, 460]} y={[-7, 1.2]} xLabel="Time from onset of ejection (ms)" yLabel="Velocity (m/s)" xTicks={[0, 100, 200, 300, 400]} yTicks={[-6, -5, -4, -3, -2, -1, 0, 1]} title="Continuous-wave Doppler through the aortic valve">
            {(sx, sy) => (
              <g>
                <rect x={sx(0)} y={sy(1.2)} width={sx(460) - sx(0)} height={sy(-7) - sy(1.2)} fill="hsl(220 25% 8%)" opacity={0.92} />
                {[-6, -5, -4, -3, -2, -1].map((v) => <line key={v} x1={sx(0)} x2={sx(460)} y1={sy(v)} y2={sy(v)} stroke="white" strokeOpacity={0.12} />)}
                <line x1={sx(0)} x2={sx(460)} y1={sy(0)} y2={sy(0)} stroke="white" strokeOpacity={0.6} />
                <line x1={sx(0)} x2={sx(460)} y1={sy(-4)} y2={sy(-4)} stroke={RED} strokeDasharray="5 4" />
                <text x={sx(455)} y={sy(-4) - 3} textAnchor="end" fontSize={9} fill={RED}>4 m/s severe</text>
                <path d={`${pathOf(neg(r.env.pts), sx, sy)} L${sx(p.et)},${sy(0)} Z`} fill="hsl(0 0% 85%)" fillOpacity={0.55} stroke="white" strokeWidth={1.4} />
                <path d={`${pathOf(neg(r.lv.pts), sx, sy)} L${sx(p.et)},${sy(0)} Z`} fill={BLUE} fillOpacity={0.55} stroke={BLUE} strokeWidth={1.2} />
                <line x1={sx(r.env.atRatio * p.et)} x2={sx(r.env.atRatio * p.et)} y1={sy(0)} y2={sy(-p.vmax)} stroke={AMBER} strokeDasharray="3 3" />
                <text x={sx(r.env.atRatio * p.et) + 4} y={sy(-p.vmax) + 12} fontSize={9} fill={AMBER}>peak {fx(p.vmax)} m/s</text>
                <text x={sx(p.et) + 4} y={sy(-0.7)} fontSize={9} fill={BLUE}>LVOT {fx(r.lv.peak)} m/s</text>
              </g>
            )}
          </Plot>
          <p className="mt-1 text-xs text-muted-foreground">White: jet through the valve (away from an apical probe, so below the baseline). Blue: the LVOT signal. Mild AS peaks early (triangular); severe AS peaks late (rounded). Acceleration time ÷ ejection time here: {fx(r.env.atRatio, 2)}.</p>
        </div>
        <div className="grid content-start gap-2">
          <Slider label="Peak aortic velocity" value={p.vmax} min={1} max={6.5} step={0.1} unit=" m/s" onChange={(v) => set('vmax', V.round(v, 1))} />
          <Slider label="Ejection time" value={p.et} min={200} max={420} step={10} unit=" ms" onChange={(v) => set('et', v)} />
          <Slider label="LVOT diameter" value={p.d} min={1.6} max={2.6} step={0.05} unit=" cm" onChange={(v) => set('d', V.round(v, 2))} hint="Squared in the area: measure carefully" />
          <Slider label="LVOT VTI" value={p.vtiL} min={8} max={32} step={1} unit=" cm" onChange={(v) => set('vtiL', v)} />
          <Slider label="LVEF" value={p.ef} min={15} max={75} step={1} unit="%" onChange={(v) => set('ef', v)} />
          <div className="grid grid-cols-2 gap-2">
            <Slider label="Height" value={p.ht} min={140} max={200} unit=" cm" onChange={(v) => set('ht', v)} />
            <Slider label="Weight" value={p.wt} min={40} max={130} unit=" kg" onChange={(v) => set('wt', v)} />
          </div>
          <Segmented label="Sex (CT calcium cut-off)" value={p.female ? 'f' : 'm'} options={[{ v: 'f', l: 'Female' }, { v: 'm', l: 'Male' }]} onChange={(v) => set('female', v === 'f')} />
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
        <Stat label="Peak gradient 4v²" value={`${fx(r.env.pg, 0)} mmHg`} tone={r.env.pg >= 64 ? RED : undefined} />
        <Stat label="Mean gradient" value={`${fx(r.env.mg, 0)} mmHg`} tone={r.env.mg >= 40 ? RED : undefined} />
        <Stat label="AV VTI" value={`${fx(r.env.vti, 0)} cm`} />
        <Stat label="AVA (continuity)" value={`${fx(r.ava, 2)} cm²`} tone={r.ava <= 1 ? RED : undefined} />
        <Stat label="AVAi" value={`${fx(r.avai, 2)} cm²/m²`} tone={r.avai <= 0.6 ? RED : undefined} />
        <Stat label="DVI (VTI ratio)" value={fx(r.dvi, 2)} tone={r.dvi <= 0.25 ? RED : undefined} />
        <Stat label="Stroke volume" value={`${fx(r.sv, 0)} mL`} />
        <Stat label="SVi" value={`${fx(r.svi, 0)} mL/m²`} tone={r.svi < 35 ? AMBER : undefined} />
      </div>
      <div className="mt-3 space-y-2">
        <Verdict tone={tone} title={r.cls.title}>
          <p><b>Why:</b> {r.cls.why}</p>
          <p className="mt-1"><b>Next:</b> {r.cls.next}</p>
          {lowFlowish && <p className="mt-1">CT aortic valve calcium threshold for this patient: <b>≥{ct} AU</b> ({p.female ? 'women' : 'men'}).</p>}
        </Verdict>
        <details className="rounded-xl bg-muted/50 p-3 text-sm">
          <summary className="cursor-pointer font-medium">Show the arithmetic</summary>
          <ul className="mt-2 space-y-1 tabular-nums">
            <li>LVOT area = π × ({fx(p.d, 2)}/2)² = {fx(V.csa(p.d), 2)} cm²</li>
            <li>SV = {fx(V.csa(p.d), 2)} cm² × {p.vtiL} cm = {fx(r.sv, 0)} mL; BSA (Mosteller) {fx(r.bsa, 2)} m² → SVi {fx(r.svi, 0)} mL/m²</li>
            <li>AVA = {fx(r.sv, 0)} mL ÷ {fx(r.env.vti, 0)} cm = {fx(r.ava, 2)} cm²; DVI = {p.vtiL} ÷ {fx(r.env.vti, 0)} = {fx(r.dvi, 2)}</li>
            <li>Peak gradient = 4 × {fx(p.vmax)}² = {fx(r.env.pg, 0)} mmHg; mean gradient = average of 4v² across the envelope = {fx(r.env.mg, 0)} mmHg</li>
          </ul>
        </details>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════════ 2. Stage grader A-D */
const LESIONS: { v: V.Lesion; l: string }[] = [
  { v: 'as', l: 'AS' }, { v: 'ar', l: 'AR' }, { v: 'ms', l: 'MS' }, { v: 'pmr', l: 'Primary MR' }, { v: 'smr', l: 'Secondary MR' }, { v: 'tr', l: 'TR' },
];
const BASE: Omit<V.GradeInput, 'lesion'> = { symptoms: false, lvef: 60, lvesd: 38, lvesdi: 20, lvedd: 55, vmax: 4.2, mg: 44, vc: 0.5, rvol: 45, rf: 40, eroa: 0.3, mva: 1.2, pht: 180, pasp: 40 };
const DEFAULTS: Record<V.Lesion, Partial<V.GradeInput>> = {
  as: { vmax: 4.2, mg: 44, lvef: 60 },
  ar: { vc: 0.7, rvol: 65, rf: 52, eroa: 0.32, lvef: 58, lvesd: 48, lvesdi: 24, lvedd: 66 },
  ms: { mva: 1.2, pht: 190, pasp: 45 },
  pmr: { vc: 0.8, rvol: 70, rf: 55, eroa: 0.5, lvef: 62, lvesd: 38 },
  smr: { vc: 0.6, rvol: 62, rf: 52, eroa: 0.42, lvef: 32, lvesd: 55, pasp: 45, symptoms: true },
  tr: { vc: 0.9, eroa: 0.5 },
};
function LesionFigure({ lesion, severe }: { lesion: V.Lesion; severe: boolean }) {
  const jet = severe ? 1 : 0.5;
  const right = lesion === 'tr';
  const mitral = lesion === 'ms' || lesion === 'pmr' || lesion === 'smr';
  const dilated = lesion === 'ar' || lesion === 'pmr' || lesion === 'smr';
  const cxA = right ? 70 : 150;
  return (
    <svg viewBox="0 0 220 170" className="h-auto w-full max-w-[260px]" role="img" aria-label={`Schematic of the ${lesion.toUpperCase()} lesion`}>
      <g fill="none" stroke="currentColor" strokeWidth={1.5} className="text-muted-foreground">
        <ellipse cx={cxA} cy={45} rx={34} ry={24} />
        <ellipse cx={cxA} cy={115} rx={dilated ? 44 : 36} ry={dilated ? 46 : 40} />
        <ellipse cx={right ? 150 : 70} cy={45} rx={30} ry={22} strokeOpacity={0.4} />
        <ellipse cx={right ? 150 : 70} cy={115} rx={32} ry={38} strokeOpacity={0.4} />
        {!right && <path d="M120 85 Q105 40 112 6" strokeWidth={2} />}
      </g>
      <g fontSize={9} fill="currentColor" className="text-muted-foreground">
        <text x={cxA} y={30} textAnchor="middle">{right ? 'RA' : 'LA'}</text>
        <text x={cxA} y={150} textAnchor="middle">{right ? 'RV' : 'LV'}</text>
        {!right && <text x={98} y={12}>Ao</text>}
      </g>
      {(lesion === 'as' || lesion === 'ar') && (
        <g>
          <line x1={110} y1={80} x2={124} y2={80} stroke={TEAL} strokeWidth={lesion === 'as' ? 5 : 2} strokeLinecap="round" />
          {lesion === 'as' && <path d={`M117 78 L${117 - 6 * jet} ${60 - 30 * jet} L${117 + 6 * jet} ${60 - 30 * jet} Z`} fill={RED} fillOpacity={0.6} />}
          {lesion === 'ar' && <path d={`M117 82 Q${125 + 10 * jet} ${100 + 15 * jet} ${130 + 6 * jet} ${110 + 25 * jet}`} stroke={RED} strokeWidth={3 + 5 * jet} strokeOpacity={0.55} fill="none" />}
        </g>
      )}
      {mitral && (
        <g>
          <path d={lesion === 'ms' ? 'M128 72 Q150 92 172 72' : 'M128 72 L148 76 M152 76 L172 72'} stroke={TEAL} strokeWidth={lesion === 'ms' ? 4 : 2.5} fill="none" />
          {lesion === 'ms' && <path d={`M150 86 L${146 - 4 * jet} ${100 + 20 * jet} L${154 + 4 * jet} ${100 + 20 * jet} Z`} fill={BLUE} fillOpacity={0.6} />}
          {lesion !== 'ms' && <path d={`M150 74 L${138 - 10 * jet} ${58 - 20 * jet} L${162 + 10 * jet} ${58 - 20 * jet} Z`} fill={RED} fillOpacity={0.55} />}
        </g>
      )}
      {right && (
        <g>
          <path d="M48 72 L68 76 M72 76 L92 72" stroke={TEAL} strokeWidth={2.5} />
          <path d={`M70 74 L${58 - 10 * jet} ${58 - 20 * jet} L${82 + 10 * jet} ${58 - 20 * jet} Z`} fill={VIOLET} fillOpacity={0.55} />
        </g>
      )}
    </svg>
  );
}
function ValveGrader() {
  const [lesion, setLesion] = useState<V.Lesion>('as');
  const [x, setX] = useState<Omit<V.GradeInput, 'lesion'>>({ ...BASE, ...DEFAULTS.as });
  const pick = (l: V.Lesion) => { setLesion(l); setX({ ...BASE, ...DEFAULTS[l] }); };
  const s = (k: keyof typeof x, v: number | boolean) => setX((o) => ({ ...o, [k]: v }));
  const out = V.gradeValve({ ...x, lesion });
  const tone: Tone = !out.severe ? 'ok' : out.cls.startsWith('Class 1') ? 'stop' : 'warn';
  const reg = lesion === 'ar' || lesion === 'pmr' || lesion === 'smr' || lesion === 'tr';
  const stageColor: Record<string, string> = { A: GREEN, B: BLUE, C: AMBER, D: RED };
  return (
    <Frame id="valve-grader" title="Valve lesion stage grader (2020 ACC/AHA)" sub="Pick a lesion, enter the echo and LV numbers, and see the stage, the criterion that fired and the class of the recommended action." src={['vl-aha-slides', 'vl-acc2020', 'vl-acc-simple', 'vl-ejpc2026']}>
      <Segmented label="Lesion" value={lesion} options={LESIONS} onChange={pick} />
      <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-[1fr_1.3fr]">
        <div className="flex flex-col items-center gap-2">
          <LesionFigure lesion={lesion} severe={out.severe} />
          <div className="flex w-full gap-1" aria-label="Stage ladder">
            {['A', 'B', 'C', 'D'].map((st) => (
              <div key={st} className={cn('flex-1 rounded-lg py-1.5 text-center text-sm font-bold', out.stage.startsWith(st) ? 'text-white' : 'bg-muted text-muted-foreground')} style={out.stage.startsWith(st) ? { background: stageColor[st] } : undefined}>
                {out.stage.startsWith(st) ? out.stage : st}
              </div>
            ))}
          </div>
        </div>
        <div className="grid content-start gap-2">
          <Toggle label="Symptoms attributable to the valve" on={x.symptoms} onChange={(v) => s('symptoms', v)} />
          {lesion === 'as' && (<>
            <Slider label="Peak velocity" value={x.vmax} min={1} max={6.5} step={0.1} unit=" m/s" onChange={(v) => s('vmax', V.round(v, 1))} />
            <Slider label="Mean gradient" value={x.mg} min={0} max={100} unit=" mmHg" onChange={(v) => s('mg', v)} />
          </>)}
          {reg && (<>
            <Slider label="Vena contracta" value={x.vc} min={0.1} max={1.4} step={0.05} unit=" cm" onChange={(v) => s('vc', V.round(v, 2))} />
            <Slider label="EROA" value={x.eroa} min={0.05} max={1} step={0.01} unit=" cm²" onChange={(v) => s('eroa', V.round(v, 2))} />
            {lesion !== 'tr' && <Slider label="Regurgitant volume" value={x.rvol} min={5} max={150} unit=" mL" onChange={(v) => s('rvol', v)} />}
            {lesion !== 'tr' && <Slider label="Regurgitant fraction" value={x.rf} min={5} max={80} unit="%" onChange={(v) => s('rf', v)} />}
          </>)}
          {lesion === 'ms' && (<>
            <Slider label="Mitral valve area" value={x.mva} min={0.5} max={3} step={0.1} unit=" cm²" onChange={(v) => s('mva', V.round(v, 1))} />
            <Slider label="Pressure half-time" value={x.pht} min={60} max={350} step={5} unit=" ms" onChange={(v) => s('pht', v)} />
          </>)}
          {lesion !== 'ms' && lesion !== 'tr' && <Slider label="LVEF" value={x.lvef} min={10} max={75} unit="%" onChange={(v) => s('lvef', v)} />}
          {(lesion === 'ar' || lesion === 'pmr' || lesion === 'smr') && <Slider label="LVESD" value={x.lvesd} min={25} max={80} unit=" mm" onChange={(v) => s('lvesd', v)} />}
          {lesion === 'ar' && <Slider label="LVESD indexed" value={x.lvesdi} min={12} max={35} unit=" mm/m²" onChange={(v) => s('lvesdi', v)} />}
          {lesion === 'ar' && <Slider label="LVEDD" value={x.lvedd} min={40} max={85} unit=" mm" onChange={(v) => s('lvedd', v)} />}
          {(lesion === 'ms' || lesion === 'smr') && <Slider label="PA systolic pressure" value={x.pasp} min={20} max={90} unit=" mmHg" onChange={(v) => s('pasp', v)} />}
        </div>
      </div>
      <div className="mt-3">
        <Verdict tone={tone} title={`Stage ${out.stage}: ${out.severe ? 'severe' : 'not severe'} · ${out.cls}`}>
          <ul className="list-disc pl-4">{out.fired.map((f) => <li key={f}>{f}</li>)}</ul>
          <p className="mt-1"><b>Action:</b> {out.action}</p>
        </Verdict>
        {lesion === 'tr' && <p className="mt-2 text-xs text-muted-foreground">Severe TR also shows a dense triangular CW signal and hepatic vein systolic flow reversal; this grader uses vena contracta and EROA.</p>}
      </div>
    </Frame>
  );
}

/* ═══════════════════════════════ 3. PISA for mitral regurgitation */
function MitralPisa() {
  const [r, setR] = useState(0.9);
  const [va, setVa] = useState(40);
  const [vmax, setVmax] = useState(500);
  const [vti, setVti] = useState(150);
  const [fwd, setFwd] = useState(65);
  const [kind, setKind] = useState<'pmr' | 'smr'>('pmr');
  const eroa = V.pisaEroa(r, va, vmax);
  const rvol = V.regVolume(eroa, vti);
  const rf = V.regFraction(rvol, rvol + fwd);
  const flow = 2 * Math.PI * r * r * va;
  const nSev = [eroa >= 0.4, rvol >= 60, rf >= 50].filter(Boolean).length;
  const sev = nSev >= 2;
  const mod = !sev && (eroa >= 0.2 || rvol >= 30);
  const R = 18 + r * 50;
  const jetW = V.clamp(eroa, 0, 1) * 20;
  return (
    <Frame id="mitral-pisa" title="PISA: effective regurgitant orifice and volume" sub="Shift the colour baseline (aliasing velocity), measure the hemisphere radius, and the flow-convergence method gives EROA and regurgitant volume." src={['vl-ase-reg2017', 'vl-aha-slides', 'vl-acc-simple']}>
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <svg viewBox="0 0 240 200" className="h-auto w-full" role="img" aria-label={`PISA hemisphere, radius ${fx(r, 2)} cm`}>
          <rect x={0} y={0} width={240} height={200} fill="hsl(220 25% 8%)" rx={10} />
          <text x={10} y={18} fontSize={10} fill="white" opacity={0.8}>LA</text>
          <text x={10} y={192} fontSize={9} fill="white" opacity={0.8}>LV side (apical view)</text>
          {[1, 0.8, 0.6, 0.4].map((f, i) => (
            <path key={f} d={`M${120 - R * f} 90 A ${R * f} ${R * f} 0 0 0 ${120 + R * f} 90 Z`} fill={i % 2 ? 'hsl(200 90% 55%)' : 'hsl(40 95% 55%)'} fillOpacity={0.75} />
          ))}
          <line x1={20} x2={112} y1={90} y2={90} stroke={TEAL} strokeWidth={4} strokeLinecap="round" />
          <line x1={128} x2={220} y1={90} y2={90} stroke={TEAL} strokeWidth={4} strokeLinecap="round" />
          <path d={`M120 88 L${110 - jetW} 24 L${130 + jetW} 24 Z`} fill={RED} fillOpacity={0.5} />
          <line x1={120} y1={90} x2={120} y2={90 + R} stroke="white" strokeWidth={1.5} />
          <circle cx={120} cy={90 + R} r={2.5} fill="white" />
          <text x={125} y={90 + R / 2 + 3} fontSize={10} fill="white">r = {fx(r, 2)} cm</text>
          <text x={232} y={18} textAnchor="end" fontSize={9} fill="white" opacity={0.8}>aliasing {va} cm/s</text>
        </svg>
        <div className="grid content-start gap-2">
          <Segmented label="Mechanism" value={kind} options={[{ v: 'pmr', l: 'Primary' }, { v: 'smr', l: 'Secondary' }]} onChange={setKind} />
          <Slider label="PISA radius" value={r} min={0.2} max={1.5} step={0.05} unit=" cm" onChange={(v) => setR(V.round(v, 2))} />
          <Slider label="Aliasing velocity" value={va} min={20} max={70} unit=" cm/s" onChange={setVa} hint="Baseline shifted toward the jet, usually 30-40 cm/s" />
          <Slider label="Peak MR velocity (CW)" value={vmax} min={350} max={650} step={10} unit=" cm/s" onChange={setVmax} />
          <Slider label="MR VTI (CW)" value={vti} min={60} max={250} step={5} unit=" cm" onChange={setVti} />
          <Slider label="Forward stroke volume (LVOT)" value={fwd} min={30} max={110} unit=" mL" onChange={setFwd} />
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
        <Stat label="Flow rate 2πr²·Va" value={`${fx(flow, 0)} mL/s`} />
        <Stat label="EROA" value={`${fx(eroa, 2)} cm²`} tone={eroa >= 0.4 ? RED : undefined} />
        <Stat label="Regurgitant volume" value={`${fx(rvol, 0)} mL`} tone={rvol >= 60 ? RED : undefined} />
        <Stat label="Regurgitant fraction" value={`${fx(rf, 0)}%`} tone={rf >= 50 ? RED : undefined} />
      </div>
      <div className="mt-3">
        <Verdict tone={sev ? 'stop' : mod ? 'warn' : 'ok'} title={sev ? `Severe ${kind === 'pmr' ? 'primary' : 'secondary'} MR (${nSev} of 3 quantitative criteria)` : mod ? 'More than mild, below severe' : 'Mild MR by PISA'}>
          <p>Severe thresholds (2020 ACC/AHA, both mechanisms): EROA ≥0.40 cm², RVol ≥60 mL, RF ≥50%. Here EROA = {fx(flow, 0)} ÷ {vmax} = {fx(eroa, 2)} cm²; RVol = {fx(eroa, 2)} × {vti} = {fx(rvol, 0)} mL; RF = {fx(rvol, 0)} ÷ ({fx(rvol, 0)} + {fwd}) = {fx(rf, 0)}%.</p>
          {kind === 'smr' && <p className="mt-1">Secondary MR often has a crescent-shaped orifice and a flattened convergence zone, so the hemispheric formula underestimates EROA: integrate other parameters. GDMT first; TEER if the patient is COAPT-like.</p>}
          {kind === 'pmr' && sev && <p className="mt-1">Next: surgery if symptoms, LVEF ≤60% or LVESD ≥40 mm (Class 1); otherwise repair at a valve centre is reasonable (2a).</p>}
        </Verdict>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════════ 4. Prosthetic valve antithrombotic plan */
function ProstheticInr() {
  const [type, setType] = useState<V.ProsInput['type']>('mech');
  const [pos, setPos] = useState<V.ProsInput['pos']>('aortic');
  const [rf, setRf] = useState({ af: false, te: false, lv: false, hyper: false });
  const [older, setOlder] = useState(false);
  const [months, setMonths] = useState(12);
  const [lowBleed, setLowBleed] = useState(true);
  const position = type === 'tavi' || type === 'onx' ? 'aortic' : pos;
  const nRf = Object.values(rf).filter(Boolean).length;
  const out = V.prostheticPlan({ type, pos: position, riskFactors: nRf, olderGen: older, months, lowBleed });
  const band = out.target === 2.5 ? [2, 3] : out.target === 3 ? [2.5, 3.5] : out.target ? [1.5, 2] : null;
  const sx = (v: number) => 10 + ((V.clamp(v, 1, 4.5) - 1) / 3.5) * 300;
  const vka = type === 'mech' || type === 'onx';
  return (
    <Frame id="prosthetic-inr" title="Prosthetic valve: anticoagulation and INR target" sub="Valve type, position, time since implant and risk factors → warfarin target, aspirin and the class of recommendation." src={['vl-aha-slides', 'vl-acc-simple', 'vl-realign', 'vl-vka2023']}>
      <div className="grid min-w-0 gap-3 md:grid-cols-2">
        <div className="grid content-start gap-2">
          <Segmented label="Valve" value={type} options={[{ v: 'mech', l: 'Mechanical' }, { v: 'onx', l: 'On-X' }, { v: 'bio', l: 'Surgical bio' }, { v: 'tavi', l: 'TAVI' }]} onChange={setType} />
          {(type === 'mech' || type === 'bio') && <Segmented label="Position" value={pos} options={[{ v: 'aortic', l: 'Aortic' }, { v: 'mitral', l: 'Mitral' }]} onChange={setPos} />}
          <Slider label="Months since implant" value={months} min={0} max={60} unit=" mo" onChange={setMonths} />
          <Toggle label="Low bleeding risk" on={lowBleed} onChange={setLowBleed} />
          {type === 'mech' && <Toggle label="Older-generation valve (caged ball)" on={older} onChange={setOlder} />}
        </div>
        <div className="grid content-start gap-2">
          <div className="text-sm font-medium">Thromboembolic risk factors {type !== 'mech' && <span className="text-xs text-muted-foreground">(they change the target only for mechanical valves)</span>}</div>
          <Check label="Atrial fibrillation" on={rf.af} onChange={(v) => setRf({ ...rf, af: v })} />
          <Check label="Previous thromboembolism" on={rf.te} onChange={(v) => setRf({ ...rf, te: v })} />
          <Check label="LV systolic dysfunction" on={rf.lv} onChange={(v) => setRf({ ...rf, lv: v })} />
          <Check label="Hypercoagulable state" on={rf.hyper} onChange={(v) => setRf({ ...rf, hyper: v })} />
        </div>
      </div>
      <svg viewBox="0 0 320 52" className="mt-3 h-auto w-full" role="img" aria-label={`INR target ${out.inr}`}>
        <rect x={10} y={18} width={300} height={12} rx={6} className="text-muted-foreground" fill="currentColor" fillOpacity={0.15} />
        {band && <rect x={sx(band[0])} y={18} width={sx(band[1]) - sx(band[0])} height={12} rx={4} fill={GREEN} fillOpacity={0.7} />}
        {out.target !== null && <line x1={sx(out.target)} x2={sx(out.target)} y1={12} y2={36} stroke={GREEN} strokeWidth={2.5} />}
        {[1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5].map((t) => <text key={t} x={sx(t)} y={48} textAnchor="middle" fontSize={9} fill="currentColor" className="text-muted-foreground">{t}</text>)}
        <text x={10} y={10} fontSize={9} fill="currentColor" className="text-muted-foreground">INR</text>
      </svg>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-live="polite">
        <Stat label="INR target" value={out.inr} />
        <Stat label="Recommendation" value={out.cls} />
        <Stat label="DOAC?" value={vka ? 'Harmful' : 'Only for AF or VTE'} tone={vka ? RED : undefined} />
      </div>
      <div className="mt-3">
        <Verdict tone={vka ? 'warn' : 'info'} title={out.drug}>
          <ul className="list-disc pl-4">{out.why.map((w) => <li key={w}>{w}</li>)}</ul>
          <p className="mt-1"><b>Aspirin:</b> {out.aspirin}</p>
        </Verdict>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════════ 5. HCM: dynamic LVOT gradient */
function HcmLvot() {
  const [rest, setRest] = useState(25);
  const [prov, setProv] = useState<V.Provocation>('rest');
  const [drugs, setDrugs] = useState<V.HcmDrug[]>([]);
  const toggle = (d: V.HcmDrug) => setDrugs((o) => (o.includes(d) ? o.filter((x) => x !== d) : [...o, d]));
  const g = V.hcmGradient(rest, prov, drugs);
  const env = V.daggerEnvelope(g.vmax);
  const bad = drugs.filter((d) => V.DRUGS[d].bad);
  const sam = V.clamp(g.g / 100, 0, 1);
  const tone: Tone = bad.length ? 'stop' : g.cls === 'significant' ? 'warn' : g.cls === 'obstructive' ? 'info' : 'ok';
  const v30 = Math.sqrt(30 / 4), v50 = Math.sqrt(50 / 4);
  const title = g.cls === 'significant' ? 'Gradient ≥50 mmHg: can cause symptoms; septal reduction threshold if drugs fail'
    : g.cls === 'obstructive' ? 'LVOT obstruction (peak gradient ≥30 mmHg)'
    : prov === 'rest' ? 'Below 30 mmHg at rest: provoke before calling it non-obstructive' : 'No significant obstruction';
  return (
    <Frame id="hcm-lvot" title="Hypertrophic cardiomyopathy: provoke the LVOT gradient" sub="Change loading and drugs and watch systolic anterior motion (SAM) and the late-peaking LVOT Doppler. A teaching model: multipliers show direction, not patient data." src={['vl-hcm2024', 'vl-hcm-slides', 'vl-mava', 'vl-afica']}>
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <svg viewBox="0 0 220 180" className="h-auto w-full" role="img" aria-label={`SAM schematic, gradient ${fx(g.g, 0)} mmHg`}>
          <path d="M30 170 Q20 90 70 40 L110 20" fill="none" stroke="currentColor" strokeWidth={2} className="text-muted-foreground" />
          <path d="M70 168 Q60 110 95 70 Q108 58 112 52" fill="hsl(0 40% 55% / .35)" stroke="currentColor" className="text-muted-foreground" />
          <text x={44} y={130} fontSize={9} fill="currentColor" className="text-muted-foreground">septum</text>
          <path d="M190 170 Q205 90 160 40 L140 18" fill="none" stroke="currentColor" strokeWidth={2} className="text-muted-foreground" />
          <path d={`M168 62 Q${150 - 30 * sam} ${70 - 6 * sam} ${140 - 22 * sam} ${88 - 10 * sam}`} stroke={TEAL} strokeWidth={3} fill="none" strokeLinecap="round" />
          <text x={140} y={112} fontSize={9} fill={TEAL}>anterior mitral leaflet</text>
          <path d={`M${125 - 10 * sam} 70 L${118 - 8 * sam} 22 L${132 - 4 * sam} 22 Z`} fill={RED} fillOpacity={0.25 + 0.5 * sam} />
          <text x={112} y={14} fontSize={9} fill="currentColor" className="text-muted-foreground">LVOT</text>
          <text x={120} y={160} fontSize={9} fill="currentColor" className="text-muted-foreground">LV</text>
        </svg>
        <Plot w={300} h={200} x={[0, 340]} y={[-7, 0.5]} xLabel="Systole (ms)" yLabel="LVOT velocity (m/s)" xTicks={[0, 100, 200, 300]} yTicks={[-6, -4, -2, 0]} title="CW Doppler through the LVOT">
          {(sx, sy) => (
            <g>
              <line x1={sx(0)} x2={sx(340)} y1={sy(-v30)} y2={sy(-v30)} stroke={AMBER} strokeDasharray="4 3" />
              <text x={sx(338)} y={sy(-v30) - 2} textAnchor="end" fontSize={8} fill={AMBER}>30 mmHg</text>
              <line x1={sx(0)} x2={sx(340)} y1={sy(-v50)} y2={sy(-v50)} stroke={RED} strokeDasharray="4 3" />
              <text x={sx(338)} y={sy(-v50) - 2} textAnchor="end" fontSize={8} fill={RED}>50 mmHg</text>
              <path d={`${pathOf(env.map(([t, v]) => [t, -v] as [number, number]), sx, sy)} L${sx(320)},${sy(0)} Z`} fill={VIOLET} fillOpacity={0.35} stroke={VIOLET} strokeWidth={1.5} />
            </g>
          )}
        </Plot>
      </div>
      <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-2">
        <div className="grid content-start gap-2">
          <Slider label="Resting peak LVOT gradient" value={rest} min={0} max={120} unit=" mmHg" onChange={setRest} />
          <Segmented label="Provocation" value={prov} options={(Object.keys(V.PROVOKE) as V.Provocation[]).map((k) => ({ v: k, l: V.PROVOKE[k].label }))} onChange={setProv} />
          <p className="text-xs text-muted-foreground">{V.PROVOKE[prov].why}</p>
        </div>
        <div className="grid content-start gap-1.5">
          <div className="text-sm font-medium">Drugs on board</div>
          {(Object.keys(V.DRUGS) as V.HcmDrug[]).map((d) => <Check key={d} label={V.DRUGS[d].label} on={drugs.includes(d)} onChange={() => toggle(d)} bad={V.DRUGS[d].bad} />)}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-live="polite">
        <Stat label="Peak LVOT gradient" value={`${fx(g.g, 0)} mmHg`} tone={g.g >= 50 ? RED : g.g >= 30 ? AMBER : undefined} />
        <Stat label="Peak velocity" value={`${fx(g.vmax)} m/s`} />
        <Stat label="Category" value={g.cls === 'significant' ? '≥50 mmHg' : g.cls === 'obstructive' ? '30-49 mmHg' : '<30 mmHg'} />
      </div>
      <div className="mt-3 space-y-2">
        <Verdict tone={tone} title={title}>
          {drugs.length > 0
            ? <ul className="list-disc pl-4">{drugs.map((d) => <li key={d}><b>{V.DRUGS[d].label}:</b> {V.DRUGS[d].why}</li>)}</ul>
            : <p>First line for symptomatic obstruction: a non-vasodilating beta-blocker; then verapamil or diltiazem; then a cardiac myosin inhibitor, disopyramide or septal reduction.</p>}
        </Verdict>
        {bad.length > 0 && <Verdict tone="stop" title="Harmful in obstructive HCM">Stop: {bad.map((d) => V.DRUGS[d].label).join('; ')}. For hypotension in obstructive HCM give fluid and phenylephrine, not inotropes.</Verdict>}
      </div>
    </Frame>
  );
}

/* ═══════════════════════════════ 6. Duke-ISCVID 2023 checklist */
const DUKE_PRESETS: Record<string, { l: string; on: string[]; path?: boolean }> = {
  sa: { l: 'S. aureus + vegetation', on: ['bcTypical', 'echo', 'fever'] },
  pros: { l: 'CoNS on a prosthesis + PET', on: ['bcProsthetic', 'pet', 'predisp', 'fever'] },
  bart: { l: 'Culture-negative, Bartonella PCR', on: ['molecular', 'predisp', 'fever', 'immuno'] },
  minor: { l: 'Minor criteria only', on: ['predisp', 'fever', 'vascular'] },
};
function DukeIscvid() {
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(DUKE_PRESETS.sa.on.map((k) => [k, true])));
  const [path, setPath] = useState(false);
  const [alt, setAlt] = useState(false);
  const [early, setEarly] = useState(false);
  const c23 = V.dukeCount(on, '2023');
  const c00 = V.dukeCount(on, '2000');
  const opts = { pathologic: path, alternate: alt, resolvedEarly: early };
  const r23 = V.dukeClassify(c23.major, c23.minor, opts);
  const r00 = V.dukeClassify(c00.major, c00.minor, opts);
  const tone = (c: V.DukeClass): Tone => (c === 'Definite' ? 'stop' : c === 'Possible' ? 'warn' : 'ok');
  const groups = ['Microbiology', 'Imaging', 'Surgical', 'Host'] as const;
  return (
    <Frame id="duke-iscvid" title="Duke-ISCVID 2023 criteria, with the 2000 modified Duke beside it" sub="Tick what the patient has; open an item to see its definition. Majors count once per domain; each minor category counts once." src={['vl-duke2023']}>
      <Chips label="Preset" items={Object.keys(DUKE_PRESETS).map((k) => ({ v: k, l: DUKE_PRESETS[k].l }))} onPick={(k) => { setOn(Object.fromEntries(DUKE_PRESETS[k].on.map((x) => [x, true]))); setPath(false); setAlt(false); setEarly(false); }} />
      <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-2">
        {groups.map((g) => (
          <div key={g} className="min-w-0">
            <div className="mb-1 text-sm font-semibold">{g}</div>
            <div className="grid gap-1.5">
              {V.DUKE_ITEMS.filter((it) => it.group === g).map((it) => (
                <div key={it.key} className={cn('rounded-xl border text-sm transition', on[it.key] ? 'border-primary bg-primary/10' : '')}>
                  <button type="button" role="switch" aria-checked={!!on[it.key]} onClick={() => setOn({ ...on, [it.key]: !on[it.key] })} className="flex w-full items-start gap-2 px-3 py-2 text-left">
                    <span className={cn('mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase', it.kind === 'major' ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300' : 'bg-sky-500/20 text-sky-700 dark:text-sky-300')}>{it.kind}</span>
                    <span className="min-w-0">{it.label}</span>
                  </button>
                  <details className="px-3 pb-2 text-xs text-muted-foreground">
                    <summary className="cursor-pointer">Definition and what changed</summary>
                    <p className="mt-1">{it.help} 2000 status: {it.in2000 ?? 'not a criterion'}.</p>
                  </details>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 grid gap-1.5 sm:grid-cols-3">
        <Check label="Pathologic criterion" hint="Organism or active IE in tissue, vegetation or embolus" on={path} onChange={setPath} />
        <Check label="Firm alternate diagnosis" on={alt} onChange={setAlt} />
        <Check label="Resolved with <4 days of antibiotics" on={early} onChange={setEarly} />
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2" aria-live="polite">
        <Verdict tone={tone(r23.cls)} title={`Duke-ISCVID 2023: ${r23.cls}`}>
          <p>{c23.major} major, {c23.minor} minor. {r23.rule}</p>
        </Verdict>
        <Verdict tone={r00.cls === r23.cls ? 'info' : 'warn'} title={`Modified Duke 2000: ${r00.cls}${r00.cls !== r23.cls ? ' (reclassified)' : ''}`}>
          <p>{c00.major} major, {c00.minor} minor. {r00.cls !== r23.cls ? 'The 2023 update changed the category: look for prosthesis-typical organisms, PCR or Bartonella serology, cardiac CT, PET/CT or surgical findings.' : 'Same category under both versions.'}</p>
        </Verdict>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Definite: pathologic criteria, 2 major, 1 major + 3 minor, or 5 minor. Possible: 1 major + 1 minor, or 3 minor. In the 2000 version some 2023 items did not exist; this tool treats them as absent or minor as the original listed them.</p>
    </Frame>
  );
}

/* ═══════════════════════════════ 7. Organism-directed regimen */
const BUGS: { v: V.IeBug; l: string }[] = [
  { v: 'empiric', l: 'Unknown (empirical)' }, { v: 'vgs', l: 'Streptococcus' }, { v: 'ent', l: 'E. faecalis' }, { v: 'mssa', l: 'MSSA' }, { v: 'mrsa', l: 'MRSA' }, { v: 'cons', l: 'CoNS' },
];
const MICS = [0.03, 0.06, 0.12, 0.25, 0.5, 1];
function IeRegimen() {
  const [bug, setBug] = useState<V.IeBug>('mssa');
  const [pv, setPv] = useState(false);
  const [micI, setMicI] = useState(1);
  const [allergy, setAllergy] = useState<V.IeAllergy>('none');
  const [crcl, setCrcl] = useState(80);
  const [hc, setHc] = useState(false);
  const mic = MICS[V.clamp(micI, 0, MICS.length - 1)];
  const out = V.ieRegimen({ bug, prosthetic: pv, mic, allergy, crcl, healthcare: hc });
  return (
    <Frame id="ie-regimen" title="Endocarditis antibiotic regimen by organism" sub="Organism, valve, MIC, allergy and renal function → regimen, doses and duration (adult doses, AHA 2015; empirical choices ESC 2023)." src={['vl-aha2015ie', 'vl-esc2023-rev', 'vl-poet']}>
      <div className="grid min-w-0 gap-3 md:grid-cols-2">
        <div className="grid content-start gap-2">
          <Segmented label="Organism" value={bug} options={BUGS} onChange={setBug} />
          <Segmented label="Valve" value={pv ? 'p' : 'n'} options={[{ v: 'n', l: 'Native' }, { v: 'p', l: 'Prosthetic' }]} onChange={(v) => setPv(v === 'p')} />
          {bug === 'empiric' && <Toggle label="Healthcare-associated (or early PVE <1 year)" on={hc} onChange={setHc} />}
        </div>
        <div className="grid content-start gap-2">
          {bug === 'vgs' && <Slider label="Penicillin MIC" value={micI} min={0} max={MICS.length - 1} step={1} unit="" onChange={setMicI} hint={`MIC ${mic} mcg/mL (≤0.12 highly susceptible; ≥0.5 resistant)`} />}
          <Segmented label="Beta-lactam allergy" value={allergy} options={[{ v: 'none', l: 'None' }, { v: 'mild', l: 'Non-severe' }, { v: 'severe', l: 'Anaphylaxis' }]} onChange={setAllergy} />
          <Slider label="Creatinine clearance" value={crcl} min={10} max={140} step={5} unit=" mL/min" onChange={setCrcl} />
        </div>
      </div>
      <div className="mt-3 space-y-2" aria-live="polite">
        <Verdict tone="info" title={out.title}>
          <ul className="list-disc pl-4">{out.drugs.map((d) => <li key={d}>{d}</li>)}</ul>
          <p className="mt-1"><b>Duration:</b> {out.weeks}</p>
          {out.notes.length > 0 && <ul className="mt-1 list-disc pl-4">{out.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        </Verdict>
        <Verdict tone={out.oral.startsWith('Eligible') ? 'ok' : 'warn'} title="Oral step-down">{out.oral}</Verdict>
        <p className="text-xs text-muted-foreground">Gentamicin doses are adjusted to levels and renal function. Duration counts from the first day of negative cultures when initial cultures were positive.</p>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════════ 8. Surgical indications and timing */
const IE_TREE: Record<string, TreeNode> = {
  start: { q: 'What is infected?', options: [{ label: 'A native or prosthetic valve', next: 'shock' }, { label: 'A pacemaker or ICD lead (CIED)', result: { tone: 'stop', title: 'Complete device extraction', body: 'Remove the generator and all leads for lead or valve IE, even if the pocket looks limited. Reimplant at a new site when cultures have been negative for ≥72 h without residual vegetation, or after ≥2 weeks with a valve vegetation.', src: ['vl-esc2023-rev'] } }] },
  shock: { q: 'Refractory pulmonary oedema or cardiogenic shock from valve dysfunction or fistula?', options: [{ label: 'Yes', result: { tone: 'stop', title: 'Emergency surgery: within 24 hours', body: 'Acute severe regurgitation, obstruction or fistula with shock or refractory oedema (ESC 2023 Class I).', src: ['vl-esc2023-rev', 'vl-esc2023ie'] } }, { label: 'No', next: 'hf' }] },
  hf: { q: 'Heart failure from severe valve dysfunction, without shock?', options: [{ label: 'Yes', result: { tone: 'warn', title: 'Urgent surgery: within 3-5 days', body: 'Symptoms of HF or echo signs of poor haemodynamic tolerance (Class I).', src: ['vl-esc2023-rev'] } }, { label: 'No', next: 'unc' }] },
  unc: { q: 'Uncontrolled infection?', help: 'Abscess, pseudoaneurysm, fistula, enlarging vegetation, new AV block, cultures still positive after about 1 week of appropriate therapy, fungi or multiresistant organisms', options: [{ label: 'Yes', result: { tone: 'warn', title: 'Urgent surgery: within 3-5 days', body: 'Locally uncontrolled or persistent infection does not clear with antibiotics alone (Class I). Fungal and multiresistant IE are surgical diseases.', src: ['vl-esc2023-rev'] } }, { label: 'No', next: 'veg' }] },
  veg: { q: 'Largest vegetation on TEE?', options: [{ label: '≥10 mm with ≥1 embolic episode on therapy', result: { tone: 'warn', title: 'Urgent surgery to prevent embolism (Class I B)', body: 'Persistent vegetation ≥10 mm after one or more embolic episodes despite appropriate therapy.', src: ['vl-nielsen2024'] } }, { label: '≥10 mm, no embolism', next: 'other' }, { label: '<10 mm', result: { tone: 'ok', title: 'No surgical indication now', body: 'Continue antibiotics, repeat echo for complications, and keep a low threshold to re-image with new symptoms, embolism or persistent fever.', src: ['vl-esc2023-rev'] } }] },
  other: { q: 'Another indication for surgery (e.g. severe valve dysfunction)?', options: [{ label: 'Yes', result: { tone: 'warn', title: 'Urgent surgery (Class I C)', body: 'Vegetation ≥10 mm plus another surgical indication.', src: ['vl-nielsen2024'] } }, { label: 'No, native valve, low surgical risk', result: { tone: 'info', title: 'Urgent surgery may be considered (IIb B)', body: 'Vegetation ≥10 mm on a native valve without severe dysfunction or embolism, at low surgical risk. Decide in the endocarditis team.', src: ['vl-nielsen2024'] } }] },
};
function IeSurgery() {
  return <Tree id="ie-surgery" title="Endocarditis: when to operate (ESC 2023)" sub="Walk the indications from most to least urgent; each answer names the timing and class." src={['vl-esc2023ie', 'vl-esc2023-rev', 'vl-nielsen2024']} start="start" nodes={IE_TREE} />;
}

/* ═══════════════════════════════ 9. Prophylaxis sorter + dose calculator */
const PROPHY_ITEMS: SortItem[] = [
  { text: 'Mechanical mitral valve, tooth extraction', bucket: 'yes', why: 'Prosthetic valve + a procedure that manipulates gingiva.' },
  { text: 'TAVI 1 year ago, scaling and root planing', bucket: 'yes', why: 'Transcatheter prostheses are on the highest-risk list (AHA 2021).' },
  { text: 'Mitral annuloplasty ring, dental cleaning with bleeding', bucket: 'yes', why: 'Prosthetic material used for valve repair counts.' },
  { text: 'Previous infective endocarditis, periapical surgery', bucket: 'yes', why: 'Prior IE is highest risk.' },
  { text: 'Unrepaired cyanotic congenital heart disease, extraction', bucket: 'yes', why: 'Unrepaired cyanotic CHD is highest risk.' },
  { text: 'Heart transplant with valve regurgitation, extraction', bucket: 'yes', why: 'Transplant recipients with valvulopathy (AHA).' },
  { text: 'Mitral valve prolapse with moderate MR, extraction', bucket: 'no', why: 'Native valve disease raises risk but is not on the prophylaxis list.' },
  { text: 'Bicuspid aortic valve, dental cleaning', bucket: 'no', why: 'Native valve disease: no prophylaxis; good oral hygiene instead.' },
  { text: 'Hypertrophic obstructive cardiomyopathy, extraction', bucket: 'no', why: 'A Duke predisposition, not a prophylaxis indication.' },
  { text: 'Coronary stents, tooth extraction', bucket: 'no', why: 'Coronary stents are not an indication.' },
  { text: 'Prosthetic aortic valve, colonoscopy', bucket: 'no', why: 'Prophylaxis is aimed at dental procedures; GI and GU procedures are not an indication.' },
  { text: 'Rheumatic mitral stenosis (native), extraction', bucket: 'no', why: 'Native rheumatic valve disease is not on the list (secondary rheumatic fever prophylaxis is a different thing).' },
];
function IeProphylaxis() {
  const [kg, setKg] = useState(25);
  const [child, setChild] = useState(true);
  const [allergy, setAllergy] = useState<'none' | 'mild' | 'severe'>('none');
  const agents: V.ProphyAgent[] = allergy === 'none' ? ['amoxicillin', 'ampicillin', 'cefazolin'] : allergy === 'mild' ? ['cephalexin', 'azithro', 'doxy'] : ['azithro', 'doxy'];
  return (
    <div className="grid gap-4">
      <Sorter id="ie-prophylaxis" title="Endocarditis prophylaxis: who needs it?" sub="Sort each patient and procedure (AHA 2021; ESC 2023 adds VADs and, for 6 months, septal and appendage closure devices)." src={['vl-aha2021', 'vl-aha-wallet', 'vl-esc2023ie']} buckets={[{ id: 'yes', label: 'Prophylaxis', hue: 150 }, { id: 'no', label: 'No prophylaxis', hue: 0 }]} items={PROPHY_ITEMS} />
      <Frame id="ie-prophylaxis" title="Prophylaxis dose calculator" sub="One dose 30-60 minutes before the procedure; children by weight, never above the adult dose." src={['vl-aha-wallet', 'vl-aha2021']}>
        <div className="grid min-w-0 gap-3 md:grid-cols-2">
          <div className="grid content-start gap-2">
            <Segmented label="Patient" value={child ? 'c' : 'a'} options={[{ v: 'c', l: 'Child' }, { v: 'a', l: 'Adult' }]} onChange={(v) => setChild(v === 'c')} />
            {child && <Slider label="Weight" value={kg} min={3} max={80} unit=" kg" onChange={setKg} />}
            <Segmented label="Penicillin allergy" value={allergy} options={[{ v: 'none', l: 'None' }, { v: 'mild', l: 'Non-severe' }, { v: 'severe', l: 'Anaphylaxis, angioedema, urticaria' }]} onChange={setAllergy} />
          </div>
          <div className="min-w-0 overflow-x-auto" aria-live="polite">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Agent</th><th>Route</th><th className="text-right">Dose</th></tr></thead>
              <tbody>
                {agents.map((a) => (
                  <tr key={a} className="border-t">
                    <td className="py-1.5">{V.PROPHY[a].label}</td>
                    <td>{V.PROPHY[a].route}</td>
                    <td className="text-right font-semibold tabular-nums">{V.prophyDose(a, kg, child)} mg{child && <span className="block text-[10px] font-normal text-muted-foreground">{a === 'doxy' ? (kg >= 45 ? 'adult dose from 45 kg' : '2.2 mg/kg') : `${V.PROPHY[a].perKg} mg/kg, max ${V.PROPHY[a].adult} mg`}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="mt-3">
          <Verdict tone="info" title={allergy === 'none' ? 'Amoxicillin is first choice; IM/IV options if oral is not possible' : allergy === 'mild' ? 'Non-severe allergy: cephalexin, a macrolide or doxycycline' : 'Severe reaction to a penicillin: avoid cephalosporins'}>
            Clindamycin is no longer recommended. {child && allergy !== 'none' && 'Doxycycline is usually avoided under 8 years.'}
          </Verdict>
        </div>
      </Frame>
    </div>
  );
}

/* ═══════════════════════════════ 10. Pulsus paradoxus */
function RespBands({ sx, y0, y1, secs, rr }: { sx: (v: number) => number; y0: number; y1: number; secs: number; rr: number }) {
  const bands: [number, number][] = [];
  for (let c = 0; c * rr < secs; c++) bands.push([c * rr + rr / 4, Math.min(secs, c * rr + (3 * rr) / 4)]);
  return (
    <g>
      {bands.map(([a, b]) => <rect key={a} x={sx(a)} y={y0} width={Math.max(0, sx(b) - sx(a))} height={y1 - y0} fill={BLUE} fillOpacity={0.08} />)}
      {bands.map(([a, b]) => <text key={`t${a}`} x={(sx(a) + sx(b)) / 2} y={y0 + 10} textAnchor="middle" fontSize={8} fill={BLUE}>inspiration</text>)}
    </g>
  );
}
function PulsusParadoxus() {
  const [pp, setPp] = useState(12);
  const [ar, setAr] = useState(false);
  const m = V.pulsusModel(pp, { maskAR: ar });
  const tr = useMemo(() => V.arterialTrace(m.sbpExp, m.drop, m.hr), [m.sbpExp, m.drop, m.hr]);
  const [cuff, setCuff] = useState(110);
  const cuffC = V.clamp(cuff, 40, 140);
  const heard = tr.peaks.filter((p) => p.sbp >= cuffC);
  const heardInsp = heard.filter((p) => p.insp > 0.5).length;
  const status = heard.length === 0 ? 'No sounds yet: cuff above every systolic peak' : heard.length === tr.peaks.length ? 'Sounds with every beat: this is the lower reading' : heardInsp === 0 ? 'Sounds only in expiration: this is the upper reading' : 'Sounds in expiration and some inspiratory beats';
  const pulsus = m.drop;
  return (
    <Frame id="pulsus-paradoxus" title="Pulsus paradoxus: arterial pressure through the breathing cycle" sub="Raise pericardial pressure and watch systolic pressure fall with each inspiration. Then lower the cuff to measure it the bedside way." src={['vl-pulsus', 'vl-esc2015peri']}>
      <div className="min-w-0">
        <Plot w={380} h={220} x={[0, 8]} y={[40, 140]} xLabel="Time (s)" yLabel="Arterial pressure (mmHg)" xTicks={[0, 2, 4, 6, 8]} yTicks={[40, 60, 80, 100, 120, 140]} title="Arterial pressure tracing with respiration">
          {(sx, sy) => (
            <g>
              <RespBands sx={sx} y0={sy(140)} y1={sy(40)} secs={8} rr={4} />
              <path d={pathOf(tr.pts, sx, sy)} fill="none" stroke={RED} strokeWidth={1.6} />
              <line x1={sx(0)} x2={sx(8)} y1={sy(cuffC)} y2={sy(cuffC)} stroke={AMBER} strokeWidth={1.5} strokeDasharray="6 3" />
              <text x={sx(7.95)} y={sy(cuffC) - 3} textAnchor="end" fontSize={9} fill={AMBER}>cuff {cuffC} mmHg</text>
              {tr.peaks.map((p) => <circle key={p.t} cx={sx(p.t)} cy={sy(p.sbp)} r={3.2} fill={p.sbp >= cuffC ? AMBER : 'none'} stroke={AMBER} />)}
            </g>
          )}
        </Plot>
        <p className="text-xs text-muted-foreground">Filled circles: beats whose systolic peak exceeds the cuff pressure, so a Korotkoff sound is heard.</p>
      </div>
      <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-2">
        <div className="grid content-start gap-2">
          <Slider label="Pericardial pressure" value={pp} min={0} max={20} unit=" mmHg" onChange={setPp} hint="0-3 normal; tamponade when it approaches RA and RV diastolic pressure" />
          <Toggle label="Coexisting severe aortic regurgitation" hint="LV fills from the aorta too, so interdependence is blunted" on={ar} onChange={setAr} />
        </div>
        <div className="grid content-start gap-2">
          <Slider label="Cuff pressure" value={cuff} min={40} max={140} unit=" mmHg" onChange={setCuff} />
          <Verdict tone="info" title={status}>Heard {heard.length} of {tr.peaks.length} beats ({heardInsp} in inspiration).</Verdict>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
        <Stat label="SBP expiration" value={`${fx(m.sbpExp, 0)} mmHg`} />
        <Stat label="SBP inspiration" value={`${fx(m.sbpInsp, 0)} mmHg`} />
        <Stat label="Pulsus paradoxus" value={`${fx(pulsus, 0)} mmHg`} tone={pulsus > 10 ? RED : undefined} />
        <Stat label="Heart rate" value={`${fx(m.hr, 0)}/min`} />
      </div>
      <div className="mt-3">
        <Verdict tone={pulsus > 10 ? 'stop' : 'ok'} title={pulsus > 10 ? `Pulsus paradoxus ${fx(pulsus, 0)} mmHg (>10 mmHg)` : `Normal inspiratory fall (${fx(pulsus, 0)} mmHg)`}>
          With a fixed pericardial volume, inspiration fills the right heart, pushes the septum left and lowers LV filling and stroke volume: ventricular interdependence. {ar && 'Severe AR keeps the LV filled whatever the breathing phase, so pulsus can be absent despite tamponade (also with ASD, LV hypertrophy and hypovolaemia).'}
        </Verdict>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════════ 11. Constriction vs restriction */
const CR_ROWS: [string, string, string][] = [
  ['Respiratory change in RV vs LV systolic pressure', 'Discordant (RV up, LV down)', 'Concordant'],
  ['Systolic area index (insp/exp)', 'High', 'Low'],
  ['RV systolic pressure', 'Usually <50 mmHg', 'Often >50 mmHg'],
  ['LVEDP minus RVEDP', '≤5 mmHg', 'Often >5 mmHg'],
  ['Medial mitral annular e\'', 'Normal or high (≥9 cm/s), annulus reversus', 'Low'],
  ['Mitral E variation with breathing', '≥25%', 'Small'],
  ['Septum', 'Respiratory shift, septal bounce', 'No shift'],
  ['Hepatic vein', 'Expiratory diastolic reversal', 'Inspiratory reversal'],
  ['Pericardium (CT, CMR)', 'Thick, calcified or enhancing', 'Normal; myocardial LGE or infiltration'],
  ['BNP', 'Often modestly raised', 'Often high'],
];
function ConstrictionRestriction() {
  const [kind, setKind] = useState<V.Physio>('constriction');
  const t = useMemo(() => V.ventTraces(kind), [kind]);
  const disc = kind === 'constriction';
  return (
    <Frame id="constriction-vs-restriction" title="Constriction versus restriction: simultaneous LV and RV pressures" sub="Both stiff hearts show dip-and-plateau and high diastolic pressures. Watch what systolic pressures do with inspiration." src={['vl-talreja2008', 'vl-welch2014']}>
      <Segmented label="Patient" value={kind} options={[{ v: 'normal', l: 'Normal' }, { v: 'constriction', l: 'Constrictive pericarditis' }, { v: 'restriction', l: 'Restrictive cardiomyopathy' }]} onChange={setKind} />
      <div className="mt-3 min-w-0">
        <Plot w={380} h={230} x={[0, 8]} y={[0, 130]} xLabel="Time (s)" yLabel="Pressure (mmHg)" xTicks={[0, 2, 4, 6, 8]} yTicks={[0, 20, 40, 60, 80, 100, 120]} title="LV and RV pressure tracings">
          {(sx, sy) => (
            <g>
              <RespBands sx={sx} y0={sy(130)} y1={sy(0)} secs={8} rr={4} />
              <path d={pathOf(t.lv, sx, sy)} fill="none" stroke={RED} strokeWidth={1.5} />
              <path d={pathOf(t.rv, sx, sy)} fill="none" stroke={BLUE} strokeWidth={1.5} />
              <text x={sx(0.1)} y={sy(124)} fontSize={9} fill={RED}>LV</text>
              <text x={sx(0.1)} y={sy(t.rvsp + 12)} fontSize={9} fill={BLUE}>RV</text>
            </g>
          )}
        </Plot>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">
        <Stat label="Systolic area index" value={fx(t.sai, 2)} tone={t.sai > 1 ? RED : undefined} />
        <Stat label="LVEDP − RVEDP" value={`${fx(t.edDiff, 0)} mmHg`} />
        <Stat label="RV systolic" value={`${fx(t.rvsp, 0)} mmHg`} />
        <Stat label="RVEDP / RVSP" value={fx(t.rvRatio, 2)} />
      </div>
      <div className="mt-3">
        <Verdict tone={disc ? 'stop' : kind === 'restriction' ? 'warn' : 'ok'} title={disc ? 'Discordance: enhanced ventricular interdependence = constriction' : kind === 'restriction' ? 'Concordance with high filling pressures = restriction' : 'Normal: no dip-and-plateau, low diastolic pressures'}>
          {disc ? 'The rigid pericardium fixes total volume: inspiration fills the RV (RV systolic area rises) at the expense of the LV (LV systolic area falls). The systolic area index identified surgically proven constriction with 97% sensitivity; dip-and-plateau and equalization alone were <75% accurate.' : kind === 'restriction' ? 'Stiff myocardium gives dip-and-plateau too, but the ventricles are not coupled through the pericardium, so both systolic pressures fall together with inspiration. RV systolic pressure and the LV-RV diastolic gap are often higher.' : 'Ventricles fill gently through diastole; inspiration changes systolic pressure only slightly.'}
        </Verdict>
      </div>
      <div className="mt-3 min-w-0 overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Feature</th><th className={cn(kind === 'constriction' && 'text-foreground')}>Constriction</th><th className={cn(kind === 'restriction' && 'text-foreground')}>Restriction</th></tr></thead>
          <tbody>
            {CR_ROWS.map(([f, c, r]) => (
              <tr key={f} className="border-t align-top">
                <td className="py-1.5 pr-2 text-muted-foreground">{f}</td>
                <td className={cn('pr-2', kind === 'constriction' && 'font-medium')}>{c}</td>
                <td className={cn(kind === 'restriction' && 'font-medium')}>{r}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Frame>
  );
}

/* ═══════════════════════════════ 12. Pericarditis diagnosis and plan */
function PericarditisDx() {
  const [c, setC] = useState({ pain: true, rub: false, ecg: true, eff: false, crp: true, cmr: false });
  const [hr, setHr] = useState({ fever: false, subacute: false, large: false, tamp: false, nsaidFail: false, myo: false, immuno: false, trauma: false, oac: false });
  const [kg, setKg] = useState(75);
  const [age, setAge] = useState(34);
  const [recurrent, setRecurrent] = useState(false);
  const n15 = [c.pain, c.rub, c.ecg, c.eff].filter(Boolean).length;
  const extra = [c.rub, c.ecg, c.eff, c.crp, c.cmr].filter(Boolean).length;
  const dx25 = c.pain ? (extra > 1 ? 'Definite' : extra === 1 ? 'Possible' : 'Not met') : 'Not met (no compatible presentation)';
  const major = [hr.fever, hr.subacute, hr.large, hr.tamp, hr.nsaidFail].filter(Boolean).length;
  const minor = [hr.myo, hr.immuno, hr.trauma, hr.oac].filter(Boolean).length;
  const admit = major + minor > 0;
  const child = age < 18;
  const col = V.colchicineDose(kg, age);
  const ns = V.nsaidDose(kg, age);
  const diagnosed = n15 >= 2 || dx25 === 'Definite';
  const toggle = <T extends Record<string, boolean>>(o: T, set: (v: T) => void, k: keyof T) => set({ ...o, [k]: !o[k] });
  return (
    <Frame id="pericarditis-dx" title="Acute pericarditis: diagnose, triage, treat" sub="ESC 2015 (2 of 4) and ESC 2025 (presentation + more than one criterion) side by side, high-risk features, then weight- and age-based doses." src={['vl-esc2015peri', 'vl-esc2025peri', 'vl-escpract', 'vl-jppt2022']}>
      <div className="grid min-w-0 gap-3 md:grid-cols-2">
        <div className="grid content-start gap-1.5">
          <div className="text-sm font-semibold">Diagnostic findings</div>
          <Check label="Pericarditic chest pain" hint="Sharp, pleuritic, better sitting forward" on={c.pain} onChange={() => toggle(c, setC, 'pain')} />
          <Check label="Pericardial friction rub" on={c.rub} onChange={() => toggle(c, setC, 'rub')} />
          <Check label="Widespread ST elevation or PR depression" on={c.ecg} onChange={() => toggle(c, setC, 'ecg')} />
          <Check label="New or worsening effusion" on={c.eff} onChange={() => toggle(c, setC, 'eff')} />
          <Check label="Raised CRP (ESC 2025 criterion)" on={c.crp} onChange={() => toggle(c, setC, 'crp')} />
          <Check label="Pericardial oedema or LGE on CMR (ESC 2025)" on={c.cmr} onChange={() => toggle(c, setC, 'cmr')} />
        </div>
        <div className="grid content-start gap-1.5">
          <div className="text-sm font-semibold">High-risk features</div>
          <Check bad label="Fever >38 °C" on={hr.fever} onChange={() => toggle(hr, setHr, 'fever')} />
          <Check bad label="Subacute onset" on={hr.subacute} onChange={() => toggle(hr, setHr, 'subacute')} />
          <Check bad label="Large effusion (>20 mm)" on={hr.large} onChange={() => toggle(hr, setHr, 'large')} />
          <Check bad label="Tamponade" on={hr.tamp} onChange={() => toggle(hr, setHr, 'tamp')} />
          <Check bad label="No response to NSAID after 1 week" on={hr.nsaidFail} onChange={() => toggle(hr, setHr, 'nsaidFail')} />
          <div className="mt-1 text-xs text-muted-foreground">Minor</div>
          <Check bad label="Myopericarditis (troponin rise)" on={hr.myo} onChange={() => toggle(hr, setHr, 'myo')} />
          <Check bad label="Immunosuppression" on={hr.immuno} onChange={() => toggle(hr, setHr, 'immuno')} />
          <Check bad label="Trauma" on={hr.trauma} onChange={() => toggle(hr, setHr, 'trauma')} />
          <Check bad label="Oral anticoagulation" on={hr.oac} onChange={() => toggle(hr, setHr, 'oac')} />
        </div>
      </div>
      <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-3">
        <Slider label="Age" value={age} min={1} max={90} unit=" y" onChange={setAge} />
        <Slider label="Weight" value={kg} min={8} max={140} unit=" kg" onChange={setKg} />
        <Toggle label="Recurrent episode" on={recurrent} onChange={setRecurrent} />
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2" aria-live="polite">
        <Verdict tone={n15 >= 2 ? 'warn' : 'info'} title={`ESC 2015: ${n15} of 4 → ${n15 >= 2 ? 'acute pericarditis' : 'criteria not met'}`}>Pain, rub, ECG changes, effusion; any 2.</Verdict>
        <Verdict tone={dx25 === 'Definite' ? 'warn' : 'info'} title={`ESC 2025: ${dx25}`}>Compatible presentation plus {extra} additional criterion{extra === 1 ? '' : 'a'}: definite needs more than one; possible has one.</Verdict>
      </div>
      {diagnosed && (
        <div className="mt-2 space-y-2">
          <Verdict tone={admit ? 'stop' : 'ok'} title={admit ? `Admit: ${major} major and ${minor} minor high-risk feature${major + minor > 1 ? 's' : ''}` : 'No high-risk features: outpatient treatment, review in 1 week'}>
            {admit ? 'Look for a specific cause (bacterial, tuberculous, neoplastic, autoimmune) and monitor the effusion.' : 'Most cases are idiopathic or viral.'}
          </Verdict>
          <Verdict tone="info" title={`Treatment plan (${child ? 'child' : 'adult'}${recurrent ? ', recurrence' : ''})`}>
            <ul className="list-disc pl-4">
              <li>{ns.text}</li>
              <li>Colchicine {col.text} for {recurrent ? 'at least 6 months' : '3 months (ESC 2025: 3-6 months, stopped last)'}; no loading dose ({col.src}).{!child && age >= 70 ? ' Older patient: halve the dose and check renal function.' : ''}</li>
              <li>Steroids only if first line fails or is contraindicated: prednisone 0.2-0.5 mg/kg/day with slow taper{child ? '; avoided in children where possible (growth)' : ''}.</li>
              {recurrent && <li>Recurrent, CRP-positive, steroid-dependent: IL-1 inhibitor (rilonacept from age 12, or anakinra).</li>}
              <li>Exercise restriction until symptoms, CRP and ECG normalize (ESC 2025: 1 month initially, then individualize).</li>
            </ul>
          </Verdict>
        </div>
      )}
    </Frame>
  );
}

/* ═══════════════════════════════ 13. Tamponade echo */
const TAMP_PRESETS: Record<string, { l: string; x: V.TampInput }> = {
  none: { l: 'Effusion, no tamponade', x: { sizeMm: 14, raCollapse: 0, rvCollapse: false, ivcCollapse: 60, mitralVar: 10 } },
  early: { l: 'Early tamponade', x: { sizeMm: 22, raCollapse: 0.4, rvCollapse: false, ivcCollapse: 35, mitralVar: 22 } },
  frank: { l: 'Frank tamponade', x: { sizeMm: 28, raCollapse: 0.5, rvCollapse: true, ivcCollapse: 15, mitralVar: 40 } },
  ph: { l: 'Pulmonary hypertension', x: { sizeMm: 24, raCollapse: 0.4, rvCollapse: false, ivcCollapse: 20, mitralVar: 34 } },
};
function TamponadeEcho() {
  const [x, setX] = useState<V.TampInput>(TAMP_PRESETS.early.x);
  const s = <K extends keyof V.TampInput>(k: K, v: V.TampInput[K]) => setX((o) => ({ ...o, [k]: v }));
  const r = V.tamponadeSigns(x);
  const eff = V.clamp(x.sizeMm, 0, 40) * 0.9;
  const raDent = V.clamp(x.raCollapse, 0, 0.6) * 30;
  const ivcW = 10 + (1 - V.clamp(x.ivcCollapse, 0, 100) / 100) * 14;
  // mitral inflow E waves over 2 breaths (8 beats), falling with inspiration
  const beats = Array.from({ length: 8 }, (_, i) => { const resp = (1 - Math.cos((2 * Math.PI * i) / 4)) / 2; return { i, e: 0.9 * (1 - (V.clamp(x.mitralVar, 0, 70) / 100) * resp), insp: resp > 0.5 }; });
  const tone: Tone = r.level === 'high' ? 'stop' : r.level === 'moderate' ? 'warn' : r.level === 'none' ? 'ok' : 'info';
  return (
    <Frame id="tamponade-echo" title="Tamponade on echo: which signs are present?" sub="Set the effusion and the signs; the schematic and the mitral inflow Doppler respond. No single sign rules tamponade in or out: it is a clinical diagnosis." src={['vl-xu2018', 'vl-esc2015peri']}>
      <Chips label="Preset" items={Object.keys(TAMP_PRESETS).map((k) => ({ v: k, l: TAMP_PRESETS[k].l }))} onPick={(k) => setX(TAMP_PRESETS[k].x)} />
      <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-2">
        <svg viewBox="0 0 240 220" className="h-auto w-full" role="img" aria-label={`Subcostal schematic, ${r.size} effusion`}>
          <rect width={240} height={220} rx={10} fill="hsl(220 25% 8%)" />
          <ellipse cx={120} cy={105} rx={70 + eff} ry={62 + eff} fill="hsl(220 20% 4%)" stroke="hsl(0 0% 85%)" strokeWidth={2} />
          <ellipse cx={120} cy={105} rx={70} ry={62} fill="hsl(0 30% 35%)" />
          <path d={`M60 70 Q${88 + (x.rvCollapse ? 14 : 0)} ${55 + (x.rvCollapse ? 14 : 0)} 116 62 L116 150 Q85 150 60 120 Z`} fill="hsl(220 15% 12%)" />
          <path d={`M124 62 Q160 58 178 78 L178 120 Q150 150 124 150 Z`} fill="hsl(220 15% 12%)" />
          <path d={`M60 120 Q${70 + raDent} ${150 - raDent / 3} 100 162 L116 150 L60 125 Z`} fill="hsl(220 15% 12%)" />
          <text x={86} y={100} fontSize={9} fill="white">RV</text>
          <text x={146} y={100} fontSize={9} fill="white">LV</text>
          <text x={70} y={140} fontSize={9} fill="white">RA</text>
          {x.rvCollapse && <text x={70} y={50} fontSize={8} fill={AMBER}>RV free wall collapse</text>}
          {x.raCollapse > 0 && <text x={20} y={176} fontSize={8} fill={AMBER}>RA wall inverts</text>}
          <rect x={8} y={190} width={90} height={ivcW} rx={ivcW / 2} fill="hsl(220 15% 12%)" stroke="hsl(0 0% 70%)" />
          <text x={104} y={196 + ivcW / 2} fontSize={8} fill="white">IVC ({x.ivcCollapse}% collapse)</text>
          <text x={232} y={16} textAnchor="end" fontSize={9} fill="white">effusion {x.sizeMm} mm</text>
        </svg>
        <div className="grid content-start gap-2">
          <Slider label="Effusion (end-diastolic)" value={x.sizeMm} min={0} max={35} unit=" mm" onChange={(v) => s('sizeMm', v)} />
          <Slider label="RA collapse (fraction of cycle)" value={Math.round(x.raCollapse * 100)} min={0} max={60} step={5} unit="%" onChange={(v) => s('raCollapse', v / 100)} />
          <Toggle label="RV early diastolic collapse" on={x.rvCollapse} onChange={(v) => s('rvCollapse', v)} hint="May be absent with pulmonary hypertension or RV hypertrophy" />
          <Slider label="IVC inspiratory collapse" value={x.ivcCollapse} min={0} max={100} step={5} unit="%" onChange={(v) => s('ivcCollapse', v)} />
          <Slider label="Mitral E fall with inspiration" value={x.mitralVar} min={0} max={60} unit="%" onChange={(v) => s('mitralVar', v)} />
        </div>
      </div>
      <div className="mt-3 min-w-0">
        <Plot w={380} h={120} x={[0, 8]} y={[0, 1.1]} xLabel="Beat (2 breaths)" yLabel="E (m/s)" xTicks={[]} yTicks={[0, 0.5, 1]} title="Mitral inflow E-wave peaks through respiration" pad={{ l: 44, r: 12, t: 10, b: 24 }}>
          {(sx, sy) => (
            <g>
              {beats.map((b) => (
                <g key={b.i}>
                  {b.insp && <rect x={sx(b.i)} y={sy(1.1)} width={sx(1) - sx(0)} height={sy(0) - sy(1.1)} fill={BLUE} fillOpacity={0.08} />}
                  <path d={`M${sx(b.i + 0.15)},${sy(0)} L${sx(b.i + 0.35)},${sy(b.e)} L${sx(b.i + 0.6)},${sy(0)} L${sx(b.i + 0.72)},${sy(b.e * 0.55)} L${sx(b.i + 0.85)},${sy(0)}`} fill={TEAL} fillOpacity={0.3} stroke={TEAL} />
                </g>
              ))}
            </g>
          )}
        </Plot>
      </div>
      <div className="mt-3" aria-live="polite">
        <Verdict tone={tone} title={`${r.size}: ${r.level === 'none' ? 'no effusion' : `${r.n} of 4 specific signs, tamponade physiology ${r.level === 'very low' ? 'unlikely' : r.level}`}`}>
          {r.signs.length ? <ul className="list-disc pl-4">{r.signs.map((g) => <li key={g}>{g}</li>)}</ul> : <p>No chamber collapse, normal IVC collapse and little inflow variation.</p>}
          <p className="mt-1">Confirm at the bedside (tachycardia, raised JVP, hypotension, pulsus paradoxus &gt;10 mmHg). With clinical tamponade: urgent drainage; avoid diuretics, vasodilators and positive-pressure ventilation before drainage.</p>
        </Verdict>
      </div>
    </Frame>
  );
}

// @@components-end

export const TOOLS_VALVES: Record<string, () => ReactElement> = {
  'doppler-as': () => <DopplerAs />,
  'valve-grader': () => <ValveGrader />,
  'mitral-pisa': () => <MitralPisa />,
  'prosthetic-inr': () => <ProstheticInr />,
  'hcm-lvot': () => <HcmLvot />,
  'duke-iscvid': () => <DukeIscvid />,
  'ie-regimen': () => <IeRegimen />,
  'ie-surgery': () => <IeSurgery />,
  'ie-prophylaxis': () => <IeProphylaxis />,
  'pericarditis-dx': () => <PericarditisDx />,
  'pulsus-paradoxus': () => <PulsusParadoxus />,
  'tamponade-echo': () => <TamponadeEcho />,
  'constriction-vs-restriction': () => <ConstrictionRestriction />,
  // @@registry-end
};
