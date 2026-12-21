/* Heart failure and cardiogenic shock math. Pure functions only (no React).
   Every threshold here is listed with its source in /mnt/project-files/cardio-work/verified-hf.md. */
import type { SelfTest } from './types';

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));

/* ───────────────────────── H2FPEF (Reddy 2018) */
export interface H2Input { bmi: number; meds2: boolean; af: boolean; pasp: number; age: number; ee: number }
export interface ScoreItem { key: string; label: string; pts: number; on: boolean; rule: string }
export function h2fpef(i: H2Input) {
  const items: ScoreItem[] = [
    { key: 'H1', label: 'Heavy: BMI > 30 kg/m²', pts: 2, on: fin(i.bmi) > 30, rule: `BMI ${fin(i.bmi).toFixed(1)}` },
    { key: 'H2', label: 'Hypertensive: ≥ 2 antihypertensive drugs', pts: 1, on: !!i.meds2, rule: i.meds2 ? 'yes' : 'no' },
    { key: 'F', label: 'Atrial fibrillation (paroxysmal or persistent)', pts: 3, on: !!i.af, rule: i.af ? 'yes' : 'no' },
    { key: 'P', label: 'Pulmonary hypertension: echo PASP > 35 mmHg', pts: 1, on: fin(i.pasp) > 35, rule: `PASP ${Math.round(fin(i.pasp))} mmHg` },
    { key: 'E', label: 'Elder: age > 60 years', pts: 1, on: fin(i.age) > 60, rule: `${Math.round(fin(i.age))} y` },
    { key: 'F2', label: 'Filling pressure: E/e′ > 9', pts: 1, on: fin(i.ee) > 9, rule: `E/e′ ${fin(i.ee).toFixed(1)}` },
  ];
  const total = items.reduce((s, it) => s + (it.on ? it.pts : 0), 0);
  const band: 'low' | 'intermediate' | 'high' = total <= 1 ? 'low' : total <= 5 ? 'intermediate' : 'high';
  return { items, total, band };
}
/** Odds of HFpEF relative to a score of 0: the paper reports OR 1.98 per point. */
export const h2fpefOddsVsZero = (score: number) => Math.pow(1.98, clamp(score, 0, 9));

/* ───────────────────────── HFA-PEFF step 2 (Pieske 2019) */
export interface PeffInput {
  age: number; septalE: number; lateralE: number; avgEe: number; trv: number; pasp: number; gls: number;
  lavi: number; af: boolean; male: boolean; lvmi: number; rwt: number; wall: number; ntpro: number;
}
export interface PeffDomain { name: string; pts: 0 | 1 | 2; why: string[] }
export function hfaPeff(i: PeffInput) {
  const old = fin(i.age) >= 75;
  const eMajor = old ? fin(i.septalE, 99) < 5 || fin(i.lateralE, 99) < 7 : fin(i.septalE, 99) < 7 || fin(i.lateralE, 99) < 10;
  const fMaj: string[] = [];
  const fMin: string[] = [];
  if (eMajor) fMaj.push(old ? 'septal e′ < 5 or lateral e′ < 7 cm/s (age ≥ 75)' : 'septal e′ < 7 or lateral e′ < 10 cm/s');
  if (fin(i.avgEe) >= 15) fMaj.push('average E/e′ ≥ 15');
  if (fin(i.trv) > 2.8) fMaj.push('TR velocity > 2.8 m/s');
  if (fin(i.pasp) > 35) fMaj.push('PASP > 35 mmHg');
  if (fin(i.avgEe) >= 9 && fin(i.avgEe) < 15) fMin.push('average E/e′ 9-14');
  if (fin(i.gls, 99) < 16) fMin.push('GLS < 16%');
  const mMaj: string[] = [];
  const mMin: string[] = [];
  const laviMaj = i.af ? 40 : 34;
  const laviMinLo = i.af ? 34 : 29;
  if (fin(i.lavi) > laviMaj) mMaj.push(`LAVI > ${laviMaj} mL/m² (${i.af ? 'AF' : 'sinus'})`);
  else if (fin(i.lavi) >= laviMinLo) mMin.push(`LAVI ${laviMinLo}-${laviMaj} mL/m² (${i.af ? 'AF' : 'sinus'})`);
  const lvmiMaj = i.male ? 149 : 122;
  const lvmiMin = i.male ? 115 : 95;
  if (fin(i.lvmi) >= lvmiMaj && fin(i.rwt) > 0.42) mMaj.push(`LVMI ≥ ${lvmiMaj} g/m² and RWT > 0.42`);
  else {
    if (fin(i.lvmi) >= lvmiMin) mMin.push(`LVMI ≥ ${lvmiMin} g/m²`);
    if (fin(i.rwt) > 0.42) mMin.push('RWT > 0.42');
    if (fin(i.wall) >= 12) mMin.push('LV wall ≥ 12 mm');
  }
  const bMaj: string[] = [];
  const bMin: string[] = [];
  const ntMaj = i.af ? 660 : 220;
  const ntMin = i.af ? 375 : 125;
  if (fin(i.ntpro) > ntMaj) bMaj.push(`NT-proBNP > ${ntMaj} pg/mL (${i.af ? 'AF' : 'sinus'})`);
  else if (fin(i.ntpro) >= ntMin) bMin.push(`NT-proBNP ${ntMin}-${ntMaj} pg/mL (${i.af ? 'AF' : 'sinus'})`);
  const dom = (name: string, maj: string[], min: string[]): PeffDomain => ({
    name, pts: maj.length ? 2 : min.length ? 1 : 0, why: maj.length ? maj.map((m) => `major: ${m}`) : min.map((m) => `minor: ${m}`),
  });
  const domains = [dom('Functional', fMaj, fMin), dom('Morphological', mMaj, mMin), dom('Biomarker', bMaj, bMin)];
  const total = domains.reduce((s, d) => s + d.pts, 0);
  const verdict: 'hfpef' | 'intermediate' | 'unlikely' = total >= 5 ? 'hfpef' : total >= 2 ? 'intermediate' : 'unlikely';
  return { domains, total, verdict };
}

/* ───────────────────────── Natriuretic peptides */
export type NpKind = 'BNP' | 'NT';
export type NpSetting = 'acute' | 'chronic';
export interface NpInput { kind: NpKind; value: number; age: number; setting: NpSetting; bmi: number; egfr: number; arni: boolean; af: boolean }
export function npThresholds(kind: NpKind, setting: NpSetting, age: number): { ruleOut: number; ruleIn: number | null; ruleInLabel: string } {
  if (setting === 'acute') {
    if (kind === 'NT') {
      const a = fin(age, 60);
      const ruleIn = a < 50 ? 450 : a <= 75 ? 900 : 1800;
      return { ruleOut: 300, ruleIn, ruleInLabel: a < 50 ? 'age < 50 y' : a <= 75 ? 'age 50-75 y' : 'age > 75 y' };
    }
    return { ruleOut: 100, ruleIn: null, ruleInLabel: '' };
  }
  return kind === 'NT' ? { ruleOut: 125, ruleIn: null, ruleInLabel: '' } : { ruleOut: 35, ruleIn: null, ruleInLabel: '' };
}
export function npInterpret(i: NpInput) {
  const v = Math.max(0, fin(i.value));
  const t = npThresholds(i.kind, i.setting, i.age);
  const obese = fin(i.bmi) >= 30;
  // HFA 2019: obese patients need cut-offs about 50% lower.
  const ruleOut = obese ? t.ruleOut / 2 : t.ruleOut;
  const ruleIn = t.ruleIn === null ? null : obese ? t.ruleIn / 2 : t.ruleIn;
  let zone: 'out' | 'grey' | 'in' | 'abnormal' = 'out';
  if (v >= ruleOut) zone = ruleIn === null ? 'abnormal' : v >= ruleIn ? 'in' : 'grey';
  const notes: string[] = [];
  if (i.arni && i.kind === 'BNP') notes.push('Sacubitril/valsartan inhibits neprilysin, which breaks down BNP: BNP rises on the drug and stops tracking filling pressure. NT-proBNP is not a neprilysin substrate, so use NT-proBNP.');
  if (obese) notes.push(`BMI ${fin(i.bmi).toFixed(0)} kg/m²: natriuretic peptides run lower in obesity, so the HFA uses cut-offs about 50% lower (shown).`);
  if (fin(i.egfr, 90) < 60) notes.push(`eGFR ${Math.round(fin(i.egfr))}: renal dysfunction raises BNP and NT-proBNP; a raised value is less specific.`);
  if (i.af) notes.push('Atrial fibrillation raises natriuretic peptides; HFA-PEFF uses about 3-fold higher biomarker thresholds in AF.');
  if (fin(i.age) > 75) notes.push('Older age raises natriuretic peptides; that is why the acute NT-proBNP rule-in cut-off climbs with age.');
  if (i.setting === 'chronic') notes.push('A normal value does not exclude HFpEF: many patients with invasive proof of HFpEF have normal natriuretic peptides, especially if obese.');
  return { zone, ruleOut, ruleIn, ruleInLabel: t.ruleInLabel, obese, notes };
}

/* ───────────────────────── Stevenson / Forrester */
export interface ExamSign { id: string; label: string; axis: 'wet' | 'cold' }
export const EXAM_SIGNS: ExamSign[] = [
  { id: 'orth', label: 'Orthopnea', axis: 'wet' },
  { id: 'jvp', label: 'Raised JVP', axis: 'wet' },
  { id: 'hjr', label: 'Hepatojugular reflux', axis: 'wet' },
  { id: 'edema', label: 'Peripheral edema', axis: 'wet' },
  { id: 'rales', label: 'Rales', axis: 'wet' },
  { id: 'ascites', label: 'Ascites', axis: 'wet' },
  { id: 'cool', label: 'Cool extremities', axis: 'cold' },
  { id: 'npp', label: 'Narrow pulse pressure', axis: 'cold' },
  { id: 'ment', label: 'Somnolence or confusion', axis: 'cold' },
  { id: 'uo', label: 'Low urine output', axis: 'cold' },
  { id: 'acei', label: 'Hypotension on ACEi/ARNI', axis: 'cold' },
];
export type Profile = 'A' | 'B' | 'C' | 'L';
export function stevenson(on: Record<string, boolean>) {
  const wet = EXAM_SIGNS.filter((s) => s.axis === 'wet' && on[s.id]).length;
  const cold = EXAM_SIGNS.filter((s) => s.axis === 'cold' && on[s.id]).length;
  const profile: Profile = wet > 0 ? (cold > 0 ? 'C' : 'B') : cold > 0 ? 'L' : 'A';
  return { wet, cold, profile };
}
export function forrester(ci: number, pcwp: number, ciCut = 2.2, pcwpCut = 18) {
  const lowFlow = fin(ci) < ciCut;
  const congested = fin(pcwp) > pcwpCut;
  const subset = !lowFlow && !congested ? 'I' : !lowFlow && congested ? 'II' : lowFlow && !congested ? 'III' : 'IV';
  return { lowFlow, congested, subset };
}

/* ───────────────────────── Hemodynamics */
export const mapOf = (sbp: number, dbp: number) => (fin(sbp) + 2 * fin(dbp)) / 3;
export const bsaMosteller = (cm: number, kg: number) => Math.sqrt((Math.max(0, fin(cm)) * Math.max(0, fin(kg))) / 3600);
export const cpo = (map: number, co: number) => (fin(map) * fin(co)) / 451;
export const papi = (pasp: number, padp: number, rap: number) => (fin(pasp) - fin(padp)) / Math.max(1, fin(rap, 1));
export const cardiacIndex = (co: number, bsa: number) => (fin(bsa) > 0 ? fin(co) / fin(bsa) : 0);
/** SVR in dyn·s·cm⁻⁵. */
export const svr = (map: number, rap: number, co: number) => (fin(co) > 0 ? (80 * (fin(map) - fin(rap))) / fin(co) : 0);
export const raPcwp = (rap: number, pcwp: number) => fin(rap) / Math.max(1, fin(pcwp, 1));
export function hemo(i: { sbp: number; dbp: number; co: number; rap: number; pcwp: number; pasp: number; padp: number; cm: number; kg: number }) {
  const map = mapOf(i.sbp, i.dbp);
  const bsa = bsaMosteller(i.cm, i.kg);
  const out = {
    map, bsa, ci: cardiacIndex(i.co, bsa), cpo: cpo(map, i.co), papi: papi(i.pasp, i.padp, i.rap), svr: svr(map, i.rap, i.co),
    raPcwp: raPcwp(i.rap, i.pcwp),
  };
  const lv = fin(i.pcwp) > 15;
  const rv = out.papi < 0.9 || fin(i.rap) > 15;
  const phenotype = lv && rv ? 'Biventricular failure' : rv ? 'RV-dominant failure' : lv ? 'LV-dominant failure' : 'No congestion';
  return { ...out, phenotype, lv, rv };
}

/* ───────────────────────── SCAI SHOCK (2022 update) */
export interface ScaiInput {
  sbp: number; map: number; hr: number; drop30: boolean; lactate: number; uo: number; cool: boolean; mentation: boolean;
  supports: number; worsening: boolean; cpr: boolean; ph: number; comaAfterArrest: boolean;
}
export type ScaiStage = 'A' | 'B' | 'C' | 'D' | 'E';
/** Unadjusted hospital mortality by stage, Jentzer 2019 (10,004 CICU patients). */
export const SCAI_MORTALITY: Record<ScaiStage, number> = { A: 3.0, B: 7.1, C: 12.4, D: 40.4, E: 67.0 };
export function scaiStage(i: ScaiInput) {
  const why: string[] = [];
  const hypo = fin(i.sbp, 120) < 90 || fin(i.map, 80) < 60 || i.drop30;
  const tachy = fin(i.hr) >= 100;
  const hypoperf = fin(i.lactate) >= 2 || fin(i.uo, 100) < 30 || i.cool || i.mentation;
  let stage: ScaiStage = 'A';
  if (i.cpr || fin(i.lactate) >= 8 || fin(i.ph, 7.4) < 7.2) {
    stage = 'E';
    if (i.cpr) why.push('ongoing CPR or circulatory collapse');
    if (fin(i.lactate) >= 8) why.push(`lactate ${fin(i.lactate).toFixed(1)} mmol/L (≥ 8)`);
    if (fin(i.ph, 7.4) < 7.2) why.push(`pH ${fin(i.ph).toFixed(2)} (< 7.2)`);
  } else if (hypoperf && (i.worsening || fin(i.supports) >= 2)) {
    stage = 'D';
    if (fin(i.supports) >= 2) why.push(`${Math.round(i.supports)} vasoactive drugs or devices: the initial strategy failed`);
    if (i.worsening) why.push('hypoperfusion worsening or lactate rising despite initial therapy');
  } else if (hypoperf) {
    stage = 'C';
    if (fin(i.lactate) >= 2) why.push(`lactate ${fin(i.lactate).toFixed(1)} mmol/L (≥ 2)`);
    if (fin(i.uo, 100) < 30) why.push(`urine output ${Math.round(fin(i.uo))} mL/h (< 30)`);
    if (i.cool) why.push('cold, clammy or mottled extremities');
    if (i.mentation) why.push('acute change in mental status');
    if (!hypo) why.push('hypotension is not required for stage C');
  } else if (hypo || tachy) {
    stage = 'B';
    if (fin(i.sbp, 120) < 90) why.push(`SBP ${Math.round(fin(i.sbp))} mmHg (< 90)`);
    if (fin(i.map, 80) < 60) why.push(`MAP ${Math.round(fin(i.map))} mmHg (< 60)`);
    if (i.drop30) why.push('SBP fall > 30 mmHg from baseline');
    if (tachy) why.push(`HR ${Math.round(fin(i.hr))} bpm (≥ 100)`);
    why.push('perfusion intact: normal lactate, warm, normal mentation');
  } else {
    why.push('normotensive and perfused, but at risk (for example large MI or decompensated HF)');
  }
  return { stage, why, modifier: i.comaAfterArrest, mortality: SCAI_MORTALITY[stage] };
}

/* ───────────────────────── GDMT builder */
export type Pillar = 'raas' | 'bb' | 'mra' | 'sglt2';
export interface GdmtDrug { id: string; pillar: Pillar; name: string; freq: string; steps: string[]; targetIdx: number; note?: string }
export const GDMT_DRUGS: GdmtDrug[] = [
  { id: 'arni', pillar: 'raas', name: 'Sacubitril/valsartan', freq: 'bid', steps: ['24/26 mg', '49/51 mg', '97/103 mg'], targetIdx: 2 },
  { id: 'enal', pillar: 'raas', name: 'Enalapril', freq: 'bid', steps: ['2.5 mg', '5 mg', '10 mg', '20 mg'], targetIdx: 2, note: 'target 10-20 mg bid' },
  { id: 'lisin', pillar: 'raas', name: 'Lisinopril', freq: 'daily', steps: ['2.5 mg', '5 mg', '10 mg', '20 mg', '35 mg'], targetIdx: 3, note: 'target 20-35 mg daily' },
  { id: 'cand', pillar: 'raas', name: 'Candesartan', freq: 'daily', steps: ['4 mg', '8 mg', '16 mg', '32 mg'], targetIdx: 3 },
  { id: 'vals', pillar: 'raas', name: 'Valsartan', freq: 'bid', steps: ['40 mg', '80 mg', '160 mg'], targetIdx: 2 },
  { id: 'carv', pillar: 'bb', name: 'Carvedilol', freq: 'bid', steps: ['3.125 mg', '6.25 mg', '12.5 mg', '25 mg', '50 mg'], targetIdx: 3, note: '50 mg bid if > 85 kg' },
  { id: 'meto', pillar: 'bb', name: 'Metoprolol succinate', freq: 'daily', steps: ['12.5 mg', '25 mg', '50 mg', '100 mg', '200 mg'], targetIdx: 4 },
  { id: 'biso', pillar: 'bb', name: 'Bisoprolol', freq: 'daily', steps: ['1.25 mg', '2.5 mg', '5 mg', '7.5 mg', '10 mg'], targetIdx: 4 },
  { id: 'spiro', pillar: 'mra', name: 'Spironolactone', freq: 'daily', steps: ['12.5 mg', '25 mg', '50 mg'], targetIdx: 2 },
  { id: 'eple', pillar: 'mra', name: 'Eplerenone', freq: 'daily', steps: ['25 mg', '50 mg'], targetIdx: 1 },
  { id: 'dapa', pillar: 'sglt2', name: 'Dapagliflozin', freq: 'daily', steps: ['10 mg'], targetIdx: 0 },
  { id: 'empa', pillar: 'sglt2', name: 'Empagliflozin', freq: 'daily', steps: ['10 mg'], targetIdx: 0 },
];
export const drugById = (id: string) => GDMT_DRUGS.find((d) => d.id === id);
export const PILLAR_TRIAL: Record<Pillar, { trial: string; hr: number; what: string }[]> = {
  raas: [{ trial: 'PARADIGM-HF', hr: 0.8, what: 'ARNI vs enalapril: CV death or HF hospitalization' }],
  bb: [{ trial: 'MERIT-HF', hr: 0.66, what: 'metoprolol succinate: all-cause death' }, { trial: 'CIBIS-II', hr: 0.66, what: 'bisoprolol: all-cause death' }],
  mra: [{ trial: 'RALES', hr: 0.7, what: 'spironolactone: all-cause death' }, { trial: 'EMPHASIS-HF', hr: 0.63, what: 'eplerenone: CV death or HF hospitalization' }],
  sglt2: [{ trial: 'DAPA-HF', hr: 0.74, what: 'dapagliflozin: worsening HF or CV death' }, { trial: 'EMPEROR-Reduced', hr: 0.75, what: 'empagliflozin: CV death or HF hospitalization' }],
};
export interface GdmtPatient {
  ef: number; nyha: number; sbp: number; hr: number; k: number; egfr: number; sinus: boolean; qrs: number; lbbb: boolean;
  black: boolean; gdmtMonths: number; daysPostMI: number; ischemic: boolean; survival1y: boolean; recentWorsening: boolean;
  raas: { id: string; step: number }; bb: { id: string; step: number }; mra: { id: string; step: number }; sglt2: { id: string; step: number };
}
export type FlagTone = 'ok' | 'warn' | 'stop' | 'info';
export interface PillarPlan { pillar: Pillar; drug?: GdmtDrug; step: number; targetIdx: number; next: string; tone: FlagTone; flags: string[] }
/** Teaching defaults (not guideline numbers): SBP < 90 mmHg and HR < 60 bpm pause BP- or HR-lowering up-titration. */
export const LOW_SBP = 90;
export const LOW_HR = 60;
export function gdmtPlan(p: GdmtPatient) {
  const plans: PillarPlan[] = [];
  const lowSbp = fin(p.sbp, 120) < LOW_SBP;
  const lowHr = fin(p.hr, 70) < LOW_HR;
  const pick = (sel: { id: string; step: number }) => {
    const drug = sel.id ? drugById(sel.id) : undefined;
    const step = drug ? clamp(Math.round(sel.step), -1, drug.steps.length - 1) : -1;
    return { drug, step, targetIdx: drug ? drug.targetIdx : 0 };
  };
  {
    const { drug, step, targetIdx } = pick(p.raas);
    const flags: string[] = [];
    let tone: FlagTone = 'ok';
    let next: string;
    if (!drug || step < 0) {
      const half = fin(p.egfr, 60) < 30;
      next = half ? 'Start sacubitril/valsartan 24/26 mg bid (half dose: eGFR < 30)' : 'Start sacubitril/valsartan 49/51 mg bid (24/26 mg if ACEi/ARB-naive or on a low dose)';
      if (lowSbp) { tone = 'warn'; flags.push(`SBP ${Math.round(p.sbp)} mmHg: start at the lowest dose; ARNI caused more hypotension than enalapril in PARADIGM-HF`); }
      if (half) flags.push(`eGFR ${Math.round(p.egfr)}: the label halves the starting dose below eGFR 30`);
      flags.push('Coming from an ACE inhibitor: stop it 36 h before the first ARNI dose (angioedema)');
    } else if (lowSbp) {
      tone = 'warn';
      next = `Hold ${drug.name} at ${drug.steps[step]} ${drug.freq}`;
      flags.push(`SBP ${Math.round(p.sbp)} mmHg: pause up-titration; if euvolemic, cut the diuretic first`);
    } else if (step >= targetIdx) {
      next = `At target: ${drug.name} ${drug.steps[step]} ${drug.freq}`;
      if (drug.id !== 'arni') { tone = 'info'; next += '. Switch to ARNI (36 h after the last ACEi dose)'; }
    } else next = `Increase ${drug.name} to ${drug.steps[step + 1]} ${drug.freq} (every 2-4 weeks as tolerated)`;
    if (fin(p.k, 4.5) >= 5.5) { tone = 'warn'; flags.push(`K ${fin(p.k).toFixed(1)} mmol/L: recheck; a potassium binder can keep RAAS and MRA therapy going`); }
    plans.push({ pillar: 'raas', drug, step, targetIdx, next, tone, flags });
  }
  {
    const { drug, step, targetIdx } = pick(p.bb);
    const flags: string[] = [];
    let tone: FlagTone = 'ok';
    let next: string;
    if (fin(p.nyha) >= 4) { tone = 'warn'; flags.push('NYHA IV: start or up-titrate only when euvolemic and stable (COPERNICUS excluded patients needing ICU care, IV inotropes or with marked fluid retention)'); }
    if (!drug || step < 0) next = 'Start carvedilol 3.125 mg bid, metoprolol succinate 12.5-25 mg daily or bisoprolol 1.25 mg daily';
    else if (lowHr) { tone = 'warn'; next = `Hold ${drug.name} at ${drug.steps[step]}`; }
    else if (step >= targetIdx) next = `At target: ${drug.name} ${drug.steps[step]} ${drug.freq}`;
    else next = `Increase ${drug.name} to ${drug.steps[step + 1]} ${drug.freq} (double every 2 weeks or more slowly)`;
    if (lowHr) { tone = 'warn'; flags.push(`HR ${Math.round(p.hr)} bpm: do not up-titrate`); }
    if (lowSbp) { tone = 'warn'; flags.push(`SBP ${Math.round(p.sbp)} mmHg: titrate slowly`); }
    plans.push({ pillar: 'bb', drug, step, targetIdx, next, tone, flags });
  }
  {
    const { drug, step, targetIdx } = pick(p.mra);
    const flags: string[] = [];
    let tone: FlagTone = 'ok';
    let next: string;
    const kOk = fin(p.k, 4.5) < 5.0;
    const gOk = fin(p.egfr, 60) > 30;
    if (!drug || step < 0) {
      if (kOk && gOk) next = 'Start spironolactone 12.5-25 mg daily or eplerenone 25 mg daily; check K and creatinine within 1 week';
      else {
        tone = 'stop';
        next = 'Do not start an MRA now';
        if (!kOk) flags.push(`K ${fin(p.k).toFixed(1)} mmol/L: start only if K < 5.0`);
        if (!gOk) flags.push(`eGFR ${Math.round(fin(p.egfr))}: start only if eGFR > 30 mL/min/1.73 m²`);
      }
    } else if (fin(p.k) >= 6.0) { tone = 'stop'; next = `Withhold ${drug.name}`; flags.push(`K ${fin(p.k).toFixed(1)} mmol/L (≥ 6.0)`); }
    else if (fin(p.k) >= 5.5) { tone = 'warn'; next = `Halve or hold ${drug.name}`; flags.push(`K ${fin(p.k).toFixed(1)} mmol/L (≥ 5.5)`); }
    else if (step >= targetIdx) next = `At target: ${drug.name} ${drug.steps[step]} daily`;
    else if (!kOk) { tone = 'warn'; next = `Hold ${drug.name} at ${drug.steps[step]}`; flags.push(`K ${fin(p.k).toFixed(1)}: do not up-titrate at K ≥ 5.0`); }
    else next = `Increase ${drug.name} to ${drug.steps[step + 1]} daily`;
    plans.push({ pillar: 'mra', drug, step, targetIdx, next, tone, flags });
  }
  {
    const { drug, step, targetIdx } = pick(p.sglt2);
    const flags: string[] = [];
    let tone: FlagTone = 'ok';
    let next: string;
    if (!drug || step < 0) {
      if (fin(p.egfr, 60) < 20) { tone = 'stop'; next = 'Do not start: eGFR below the trial range'; flags.push(`eGFR ${Math.round(fin(p.egfr))}: dapagliflozin is not started below 25; empagliflozin trials enrolled eGFR ≥ 20`); }
      else if (fin(p.egfr, 60) < 25) { tone = 'warn'; next = 'Empagliflozin 10 mg daily (dapagliflozin is not started below eGFR 25)'; }
      else next = 'Start dapagliflozin or empagliflozin 10 mg daily: no titration';
    } else next = `On ${drug.name} 10 mg daily (fixed dose; continue as eGFR falls)`;
    flags.push('Little BP effect; an early small eGFR dip is expected; hold on sick days (ketoacidosis risk)');
    plans.push({ pillar: 'sglt2', drug, step, targetIdx, next, tone, flags });
  }
  const bbAtTarget = plans[1].drug ? plans[1].step >= plans[1].targetIdx : false;
  const addOns: { name: string; ok: boolean; why: string }[] = [
    {
      name: 'Ivabradine 5 → 7.5 mg bid',
      ok: fin(p.ef) <= 35 && p.sinus && fin(p.hr) >= 70 && fin(p.nyha) >= 2 && fin(p.nyha) <= 3 && bbAtTarget,
      why: `Needs LVEF ≤ 35% (${Math.round(fin(p.ef))}%), NYHA II-III, sinus rhythm (${p.sinus ? 'yes' : 'no'}), resting HR ≥ 70 bpm (${Math.round(fin(p.hr))}) on the maximally tolerated beta-blocker (${bbAtTarget ? 'at target' : 'not yet at target'})`,
    },
    {
      name: 'Hydralazine/isosorbide dinitrate 37.5/20 → 75/40 mg tid',
      ok: p.black && fin(p.nyha) >= 3,
      why: `For patients who self-identify as Black with NYHA III-IV despite optimal therapy (A-HeFT): ${p.black ? 'self-identified' : 'not self-identified'}, NYHA ${Math.round(fin(p.nyha))}`,
    },
    { name: 'Vericiguat 2.5 → 10 mg daily', ok: fin(p.ef) < 45 && p.recentWorsening, why: `VICTORIA: LVEF < 45% after a recent worsening event (${p.recentWorsening ? 'yes' : 'no'}); HR 0.90 for CV death or HF hospitalization` },
  ];
  const dev = devices({ ef: p.ef, nyha: p.nyha, qrs: p.qrs, lbbb: p.lbbb, sinus: p.sinus, gdmtMonths: p.gdmtMonths, daysPostMI: p.daysPostMI, ischemic: p.ischemic, survival1y: p.survival1y });
  return { plans, addOns, devices: dev };
}

/* ───────────────────────── ICD / CRT */
export interface DeviceInput { ef: number; nyha: number; qrs: number; lbbb: boolean; sinus: boolean; gdmtMonths: number; daysPostMI: number; ischemic: boolean; survival1y: boolean }
export type DevClass = '1' | '2a' | '2b' | '3' | 'none' | 'wait';
export interface DeviceVerdict { device: 'ICD' | 'CRT'; cls: DevClass; text: string }
export function devices(i: DeviceInput): DeviceVerdict[] {
  const out: DeviceVerdict[] = [];
  const ef = Math.round(fin(i.ef));
  const ny = Math.round(fin(i.nyha, 2));
  if (!i.survival1y) out.push({ device: 'ICD', cls: '3', text: 'Expected survival with good function < 1 year: an ICD is not recommended.' });
  else if (ny === 4) out.push({ device: 'ICD', cls: 'none', text: 'NYHA IV: no primary-prevention ICD unless the patient is a candidate for CRT, LVAD or transplant.' });
  else if (i.ischemic && fin(i.daysPostMI, 999) < 40) out.push({ device: 'ICD', cls: 'wait', text: `${Math.round(fin(i.daysPostMI))} days after MI: wait until ≥ 40 days and re-image LVEF on GDMT.` });
  else if (fin(i.gdmtMonths) < 3) out.push({ device: 'ICD', cls: 'wait', text: `${Math.round(fin(i.gdmtMonths))} months of GDMT: optimize GDMT first (traditionally about 3 months), then re-image; LVEF often improves.` });
  else if (ef <= 35 && ny >= 2 && ny <= 3) out.push({ device: 'ICD', cls: '1', text: `LVEF ${ef}% ≤ 35%, NYHA ${ny}, on GDMT, survival > 1 year expected: primary-prevention ICD (class 1), ischemic or nonischemic.` });
  else if (i.ischemic && ef < 30 && ny === 1) out.push({ device: 'ICD', cls: '1', text: `Ischemic, ≥ 40 days post-MI, LVEF ${ef}% < 30%, NYHA I: ICD (class 1).` });
  else out.push({ device: 'ICD', cls: 'none', text: `LVEF ${ef}% with NYHA ${ny}: no primary-prevention ICD criterion met.` });

  const q = Math.round(fin(i.qrs));
  if (ef > 35) out.push({ device: 'CRT', cls: 'none', text: `LVEF ${ef}% > 35%: CRT criteria not met (patients with LVEF 36-50% who will need > 40% ventricular pacing get physiologic pacing instead).` });
  else if (q < 120) out.push({ device: 'CRT', cls: '3', text: `QRS ${q} ms < 120 ms: CRT gives no benefit and is not recommended.` });
  else if (!i.sinus) out.push({ device: 'CRT', cls: '2a', text: 'Atrial fibrillation meeting the other CRT criteria: CRT can be beneficial (2a); aim for near-100% biventricular pacing (rate control or AV-junction ablation).' });
  else if (i.lbbb && q >= 150) {
    if (ny >= 2) out.push({ device: 'CRT', cls: '1', text: `LBBB, QRS ${q} ms ≥ 150, LVEF ≤ 35%, NYHA ${ny}, sinus: CRT (class 1, level A).` });
    else if (ef <= 30) out.push({ device: 'CRT', cls: '2b', text: 'LBBB ≥ 150 ms, NYHA I, LVEF ≤ 30%: CRT may be considered (2b).' });
    else out.push({ device: 'CRT', cls: 'none', text: 'NYHA I with LVEF 31-35%: no CRT recommendation.' });
  } else if (i.lbbb) out.push({ device: 'CRT', cls: ny >= 2 ? '2a' : 'none', text: ny >= 2 ? `LBBB, QRS ${q} ms (120-149): CRT is reasonable (2a); class 1 in select patients such as women.` : 'NYHA I: no CRT recommendation at this QRS.' });
  else if (q >= 150) out.push({ device: 'CRT', cls: ny >= 3 ? '2a' : ny === 2 ? '2b' : 'none', text: ny >= 3 ? `Non-LBBB, QRS ${q} ms ≥ 150, NYHA III-ambulatory IV: CRT can be useful (2a).` : ny === 2 ? 'Non-LBBB ≥ 150 ms, NYHA II: may be considered (2b).' : 'NYHA I: no CRT recommendation.' });
  else out.push({ device: 'CRT', cls: ny >= 3 ? '2b' : '3', text: ny >= 3 ? `Non-LBBB, QRS ${q} ms (120-149), NYHA III-IV: usefulness not well established (2b).` : 'Non-LBBB < 150 ms with NYHA I-II: CRT is not recommended (no benefit).' });
  return out;
}

/** One P-QRS-T complex in V1 or V6 for normal conduction, LBBB, RBBB or nonspecific IVCD. Points in [ms, mV]; deterministic. */
export type Morph = 'normal' | 'LBBB' | 'RBBB' | 'IVCD';
export function qrsWave(m: Morph, lead: 'V1' | 'V6', qrsMs: number): [number, number][] {
  const d = m === 'normal' ? 90 : clamp(qrsMs, 120, 200);
  const g = (c: number, w: number, a: number, t: number) => a * Math.exp(-((t - c) * (t - c)) / (2 * w * w));
  const pts: [number, number][] = [];
  for (let t = 0; t < 140; t += 5) pts.push([t, +g(70, 18, 0.12, t).toFixed(3)]);
  const t0 = 140;
  const shape = (x: number): number => {
    if (m === 'normal') return lead === 'V1' ? g(0.15, 0.08, 0.3, x) + g(0.5, 0.15, -1.0, x) : g(0.1, 0.05, -0.1, x) + g(0.45, 0.14, 1.4, x) + g(0.8, 0.08, -0.15, x);
    if (m === 'LBBB') return lead === 'V1' ? g(0.08, 0.05, 0.1, x) + g(0.5, 0.25, -1.3, x) : g(0.35, 0.14, 1.0, x) + g(0.68, 0.14, 1.1, x);
    if (m === 'RBBB') return lead === 'V1' ? g(0.15, 0.07, 0.45, x) + g(0.35, 0.07, -0.45, x) + g(0.75, 0.14, 1.2, x) : g(0.25, 0.1, 1.3, x) + g(0.72, 0.17, -0.45, x);
    return lead === 'V1' ? g(0.25, 0.12, 0.35, x) + g(0.65, 0.2, -0.7, x) : g(0.4, 0.22, 0.9, x) + g(0.85, 0.08, -0.2, x);
  };
  for (let t = t0; t <= t0 + d; t += 3) pts.push([t, +shape((t - t0) / d).toFixed(3)]);
  const stEnd = t0 + d;
  const tSign = m === 'LBBB' ? (lead === 'V1' ? 1 : -1) : m === 'RBBB' ? (lead === 'V1' ? -1 : 1) : lead === 'V1' ? -0.3 : 1;
  for (let t = stEnd + 10; t <= stEnd + 300; t += 10) pts.push([t, +g(stEnd + 150, 45, 0.3 * tSign, t).toFixed(3)]);
  return pts;
}

/* ───────────────────────── Diuretics */
export type Loop = 'furosemide' | 'bumetanide' | 'torsemide';
/** mg of furosemide equal to 1 mg of the drug (ADVOR protocol: 1 bumetanide = 40 furosemide = 20 torsemide). */
export const LOOP_FACTOR: Record<Loop, number> = { furosemide: 1, bumetanide: 40, torsemide: 2 };
export const furosemideEq = (drug: Loop, mgPerDay: number) => Math.max(0, fin(mgPerDay)) * LOOP_FACTOR[drug];
export function adhfDose(i: { naive: boolean; drug: Loop; mgPerDay: number; mult: number }) {
  if (i.naive) return { ivPerDay: 40, perDose: 40, text: 'Diuretic-naive: 20-40 mg IV furosemide, then reassess' };
  const m = clamp(i.mult, 1, 2.5);
  const fe = furosemideEq(i.drug, i.mgPerDay);
  const iv = fe * m;
  return { ivPerDay: iv, perDose: iv / 2, text: `${m} × home ${Math.round(fe)} mg furosemide-equivalent = ${Math.round(iv)} mg IV furosemide per day (${Math.round(iv / 2)} mg every 12 h)` };
}
export function diureticResponse(urineNa2h: number, uo6h: number) {
  const naOk = fin(urineNa2h) >= 50;
  const uoOk = fin(uo6h) >= 100;
  return { naOk, uoOk, adequate: naOk && uoOk };
}

/* ───────────────────────── Iron */
export const ironDeficient = (ferritin: number, tsat: number) => fin(ferritin, 999) < 100 || (fin(ferritin, 999) < 300 && fin(tsat, 99) < 20);
/** Ferric carboxymaltose HF dosing (Injectafer label Table 1): Day 1 and Week 6 doses in mg. */
export function fcmDose(kg: number, hb: number): { day1: number; week6: number } {
  const heavy = fin(kg) >= 70;
  const h = fin(hb, 12);
  if (h >= 15) return { day1: 0, week6: 0 };
  if (h < 10) return heavy ? { day1: 1000, week6: 1000 } : { day1: 1000, week6: 500 };
  if (h <= 14) return heavy ? { day1: 1000, week6: 500 } : { day1: 1000, week6: 0 };
  return { day1: 500, week6: 0 };
}
/** Ferric derisomaltose (Monoferric US label, IDA): 1000 mg if ≥ 50 kg, else 20 mg/kg. */
export const fdiDose = (kg: number) => (fin(kg) >= 50 ? 1000 : Math.round(20 * Math.max(0, fin(kg))));

/* ───────────────────────── Vasoactive drugs */
export type Agent = 'norepinephrine' | 'epinephrine' | 'dobutamine' | 'milrinone' | 'dopamine' | 'vasopressin';
export interface AgentInfo { name: string; unit: string; min: number; max: number; step: number; def: number; range: string }
export const AGENTS: Record<Agent, AgentInfo> = {
  norepinephrine: { name: 'Norepinephrine', unit: 'mcg/min', min: 2, max: 30, step: 1, def: 8, range: 'Label: start 8-12 mcg/min, maintenance 2-4 mcg/min, titrate to MAP' },
  epinephrine: { name: 'Epinephrine', unit: 'mcg/kg/min', min: 0.01, max: 0.5, step: 0.01, def: 0.05, range: 'Label (septic shock): 0.05-2 mcg/kg/min' },
  dobutamine: { name: 'Dobutamine', unit: 'mcg/kg/min', min: 1, max: 20, step: 0.5, def: 5, range: 'Label: usually 2-20 mcg/kg/min, start 0.5-1' },
  milrinone: { name: 'Milrinone', unit: 'mcg/kg/min', min: 0.125, max: 0.75, step: 0.0625, def: 0.375, range: 'Label: 0.375-0.75 mcg/kg/min; reduce in renal impairment' },
  dopamine: { name: 'Dopamine', unit: 'mcg/kg/min', min: 1, max: 20, step: 1, def: 5, range: 'SOAP II capped dopamine at 20 mcg/kg/min; dose bands are classic teaching' },
  vasopressin: { name: 'Vasopressin', unit: 'units/min', min: 0.01, max: 0.1, step: 0.01, def: 0.03, range: 'Label (post-cardiotomy shock): 0.03-0.1 units/min' },
};
export interface Receptors { a1: number; b1: number; b2: number; d: number; pde3: number; v1: number }
/** Schematic receptor activity (0-3) at a dose, for teaching direction of effect, not exact pharmacology. */
export function receptorProfile(a: Agent, dose: number): Receptors {
  const info = AGENTS[a];
  const f = clamp((fin(dose) - info.min) / Math.max(1e-9, info.max - info.min), 0, 1);
  const z: Receptors = { a1: 0, b1: 0, b2: 0, d: 0, pde3: 0, v1: 0 };
  switch (a) {
    case 'norepinephrine': return { ...z, a1: 1.5 + 1.5 * f, b1: 1 + 0.5 * f };
    case 'epinephrine': return { ...z, a1: 0.5 + 2.5 * f, b1: 2 + f, b2: 2 - 0.5 * f };
    case 'dobutamine': return { ...z, a1: 0.3 * f, b1: 1.5 + 1.5 * f, b2: 0.8 + 0.7 * f };
    case 'milrinone': return { ...z, pde3: 1.5 + 1.5 * f };
    case 'dopamine': {
      const d = clamp(dose, info.min, info.max);
      return { ...z, d: d <= 5 ? 2 : 1.5, b1: d <= 2 ? 0.3 : d <= 10 ? 1.5 + (d - 2) / 8 : 2.5, a1: d <= 5 ? 0 : d <= 10 ? 0.5 + (d - 5) / 10 : 1 + 2 * ((d - 10) / 10) };
    }
    case 'vasopressin': return { ...z, v1: 1 + 2 * f };
  }
  return z;
}
/** Net direction of effect (−2..+2) on HR, SVR, CO and myocardial O2 demand from receptor activity. */
export function effects(r: Receptors) {
  const hr = 0.5 * r.b1 + 0.2 * r.b2 + 0.15 * r.pde3 - 0.25 * r.v1 - 0.1 * r.a1;
  const svrE = 0.7 * r.a1 + 0.7 * r.v1 - 0.45 * r.b2 - 0.5 * r.pde3 - 0.1 * r.d;
  const co = 0.6 * r.b1 + 0.6 * r.pde3 + 0.15 * r.b2 - 0.15 * r.a1 - 0.2 * r.v1;
  const mvo2 = 0.6 * r.b1 + 0.3 * r.a1 + 0.25 * r.pde3 + 0.1 * r.b2;
  const s = (v: number) => clamp(Math.round(v), -2, 2);
  return { hr: s(hr), svr: s(svrE), co: s(co), mvo2: s(mvo2) };
}

/* ───────────────────────── Cockcroft-Gault (renal dosing of milrinone) */
export const cockcroftGault = (age: number, kg: number, scrMgDl: number, female: boolean) =>
  (fin(scrMgDl) > 0 ? ((140 - fin(age)) * fin(kg)) / (72 * fin(scrMgDl)) : 0) * (female ? 0.85 : 1);
/** Milrinone infusion cap by creatinine clearance (label table), mcg/kg/min; null if no renal cap applies (> 50 mL/min). */
export function milrinoneRenal(crcl: number): number | null {
  const t: [number, number][] = [[5, 0.2], [10, 0.23], [20, 0.28], [30, 0.33], [40, 0.38], [50, 0.43]];
  const c = fin(crcl, 100);
  if (c > 50) return null;
  // use the row at or below the patient's CrCl (the more conservative rate)
  let rate = 0.2;
  for (const [cut, r] of t) if (c >= cut) rate = r;
  return rate;
}

/* ───────────────────────── Self-tests: hand-worked numbers */
export const TESTS: SelfTest[] = [
  // H2FPEF: BMI 34 (2) + 2 drugs (1) + AF (3) + PASP 40 (1) + age 72 (1) + E/e' 12 (1) = 9
  ['hf H2FPEF all items = 9', h2fpef({ bmi: 34, meds2: true, af: true, pasp: 40, age: 72, ee: 12 }).total, 9, 0],
  // BMI 31 (2) + age 65 (1) = 3
  ['hf H2FPEF obese elder = 3', h2fpef({ bmi: 31, meds2: false, af: false, pasp: 30, age: 65, ee: 8 }).total, 3, 0],
  // CPO = 70 × 4 / 451 = 0.6208 W
  ['hf CPO 70×4/451', cpo(70, 4), 0.6208, 0.001],
  // PAPi = (40 − 20)/10 = 2.0
  ['hf PAPi (40−20)/10', papi(40, 20, 10), 2.0, 1e-9],
  // BSA (Mosteller) 175 cm 70 kg = √(175×70/3600) = 1.8447; CI = 4/1.8447 = 2.168
  ['hf CI 4 L/min, 175 cm 70 kg', cardiacIndex(4, bsaMosteller(175, 70)), 2.168, 0.002],
  // SVR = 80 × (70 − 10)/4 = 1200 dyn·s·cm⁻⁵
  ['hf SVR 80×(70−10)/4', svr(70, 10, 4), 1200, 1e-9],
  // MAP 100/60 = (100 + 120)/3 = 73.33
  ['hf MAP 100/60', mapOf(100, 60), 73.333, 0.01],
  // Bumetanide 2 mg/day = 80 mg furosemide; × 2.5 = 200 mg IV/day
  ['hf loop bumetanide 2 mg ×2.5', adhfDose({ naive: false, drug: 'bumetanide', mgPerDay: 2, mult: 2.5 }).ivPerDay, 200, 1e-9],
  // Torsemide 40 mg = 80 mg furosemide-equivalent
  ['hf torsemide 40 = furosemide 80', furosemideEq('torsemide', 40), 80, 1e-9],
  // FCM 65 kg, Hb 9 → 1000 + 500 = 1500 mg
  ['hf FCM 65 kg Hb 9 total', fcmDose(65, 9).day1 + fcmDose(65, 9).week6, 1500, 0],
  // FCM 80 kg, Hb 12 → 1000 + 500 = 1500 mg
  ['hf FCM 80 kg Hb 12 total', fcmDose(80, 12).day1 + fcmDose(80, 12).week6, 1500, 0],
  // FDI 40 kg → 20 × 40 = 800 mg
  ['hf FDI 40 kg = 800 mg', fdiDose(40), 800, 0],
  // Cockcroft-Gault 70 y, 72 kg, SCr 1.0, male = (70 × 72)/72 = 70 mL/min
  ['hf Cockcroft-Gault 70 y 72 kg', cockcroftGault(70, 72, 1.0, false), 70, 1e-9],
  // Milrinone at CrCl 25 → row at or below (20) → 0.28 mcg/kg/min
  ['hf milrinone CrCl 25 cap', milrinoneRenal(25) ?? 0, 0.28, 1e-9],
  // HFA-PEFF: septal e' 6 (major 2) + LAVI 36 sinus (major 2) + NT-proBNP 300 sinus (major 2) = 6
  ['hf HFA-PEFF 3 majors = 6', hfaPeff({ age: 70, septalE: 6, lateralE: 9, avgEe: 12, trv: 2.5, pasp: 30, gls: 18, lavi: 36, af: false, male: false, lvmi: 90, rwt: 0.4, wall: 10, ntpro: 300 }).total, 6, 0],
  // SCAI: lactate 3, one pressor, not worsening → C
  ['hf SCAI lactate 3 → C (3)', 'ABCDE'.indexOf(scaiStage({ sbp: 85, map: 60, hr: 110, drop30: false, lactate: 3, uo: 40, cool: false, mentation: false, supports: 1, worsening: false, cpr: false, ph: 7.32, comaAfterArrest: false }).stage), 2, 0],
];
