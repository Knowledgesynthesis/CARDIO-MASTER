import type { SelfTest } from './types';

/* Domain vte: pure scoring, thresholds and ECG generation for DVT and PE tools.
   Every rule here is checked in /mnt/project-files/cardio-work/verified-vte.md. */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));

/* ───────────── Wells DVT (Wells 2003 NEJM; three-level from Wells 1997) */
export interface WellsDvtItem { key: string; label: string; pts: number }
export const WELLS_DVT_ITEMS: WellsDvtItem[] = [
  { key: 'cancer', label: 'Active cancer (treatment within 6 months or palliative)', pts: 1 },
  { key: 'paralysis', label: 'Paralysis, paresis or recent plaster immobilization of the leg', pts: 1 },
  { key: 'bedridden', label: 'Bedridden >3 days or major surgery within 12 weeks', pts: 1 },
  { key: 'tender', label: 'Localized tenderness along the deep venous system', pts: 1 },
  { key: 'wholeLeg', label: 'Entire leg swollen', pts: 1 },
  { key: 'calf3', label: 'Calf swelling ≥3 cm vs other side (10 cm below tibial tuberosity)', pts: 1 },
  { key: 'pitting', label: 'Pitting oedema confined to the symptomatic leg', pts: 1 },
  { key: 'collaterals', label: 'Collateral superficial veins (non-varicose)', pts: 1 },
  { key: 'prevDvt', label: 'Previously documented DVT', pts: 1 },
  { key: 'altDx', label: 'Alternative diagnosis at least as likely as DVT', pts: -2 },
];

export function wellsDvt(on: Record<string, boolean>) {
  const score = WELLS_DVT_ITEMS.reduce((s, it) => s + (on[it.key] ? it.pts : 0), 0);
  const two: 'likely' | 'unlikely' = score >= 2 ? 'likely' : 'unlikely';
  const three: 'low' | 'moderate' | 'high' = score >= 3 ? 'high' : score >= 1 ? 'moderate' : 'low';
  /** observed DVT prevalence by three-level group, Wells 1997 */
  const prev3 = three === 'high' ? 75 : three === 'moderate' ? 17 : 3;
  return { score, two, three, prev3 };
}

/* ───────────── Wells PE (Wells 2000 Thromb Haemost) */
export interface WellsPeInput { dvtSigns: boolean; peMostLikely: boolean; hr: number; immobSurgery: boolean; prevVte: boolean; hemoptysis: boolean; cancer: boolean }
export function wellsPe(x: WellsPeInput) {
  const parts: [string, number][] = [
    ['Clinical signs of DVT', x.dvtSigns ? 3 : 0],
    ['PE the most likely diagnosis', x.peMostLikely ? 3 : 0],
    ['Heart rate >100/min', fin(x.hr) > 100 ? 1.5 : 0],
    ['Immobilization or surgery in previous 4 weeks', x.immobSurgery ? 1.5 : 0],
    ['Previous DVT/PE', x.prevVte ? 1.5 : 0],
    ['Haemoptysis', x.hemoptysis ? 1 : 0],
    ['Malignancy', x.cancer ? 1 : 0],
  ];
  const score = parts.reduce((s, p) => s + p[1], 0);
  const three: 'low' | 'moderate' | 'high' = score > 6 ? 'high' : score >= 2 ? 'moderate' : 'low';
  const two: 'likely' | 'unlikely' = score > 4 ? 'likely' : 'unlikely';
  return { score, parts, three, two };
}

/* ───────────── Revised Geneva (Le Gal 2006) */
export interface GenevaInput { age: number; prevVte: boolean; surgeryFracture: boolean; cancer: boolean; unilateralPain: boolean; hemoptysis: boolean; hr: number; palpationEdema: boolean }
export function genevaRevised(x: GenevaInput) {
  const hr = fin(x.hr);
  const parts: [string, number][] = [
    ['Age >65 y', fin(x.age) > 65 ? 1 : 0],
    ['Previous DVT or PE', x.prevVte ? 3 : 0],
    ['Surgery or fracture within 1 month', x.surgeryFracture ? 2 : 0],
    ['Active malignancy', x.cancer ? 2 : 0],
    ['Unilateral lower-limb pain', x.unilateralPain ? 3 : 0],
    ['Haemoptysis', x.hemoptysis ? 2 : 0],
    [hr >= 95 ? 'Heart rate ≥95/min' : 'Heart rate 75-94/min', hr >= 95 ? 5 : hr >= 75 ? 3 : 0],
    ['Pain on deep-vein palpation and unilateral oedema', x.palpationEdema ? 4 : 0],
  ];
  const score = parts.reduce((s, p) => s + p[1], 0);
  const cat: 'low' | 'intermediate' | 'high' = score >= 11 ? 'high' : score >= 4 ? 'intermediate' : 'low';
  const prev = cat === 'high' ? 74 : cat === 'intermediate' ? 28 : 8;
  return { score, parts, cat, prev };
}

/* ───────────── PERC (Kline 2004/2008): only when gestalt pretest probability <15% */
export interface PercInput { age: number; hr: number; spo2: number; hemoptysis: boolean; estrogen: boolean; surgeryTrauma4w: boolean; prevVte: boolean; legSwelling: boolean }
export function perc(x: PercInput) {
  const fails: string[] = [];
  if (fin(x.age) >= 50) fails.push('Age ≥50');
  if (fin(x.hr) >= 100) fails.push('Pulse ≥100');
  if (fin(x.spo2, 100) < 95) fails.push('SaO2 <95%');
  if (x.hemoptysis) fails.push('Haemoptysis');
  if (x.estrogen) fails.push('Estrogen use');
  if (x.surgeryTrauma4w) fails.push('Surgery/trauma needing admission ≤4 weeks');
  if (x.prevVte) fails.push('Prior VTE');
  if (x.legSwelling) fails.push('Unilateral leg swelling');
  return { negative: fails.length === 0, fails };
}

/* ───────────── D-dimer thresholds (ng/mL FEU) */
export const DD_FIXED = 500;
/** ADJUST-PE: age × 10 ng/mL (µg/L) FEU for age >50 y; 500 at or below 50. */
export function ageAdjustedCutoff(age: number) {
  const a = clamp(age, 0, 120);
  return a > 50 ? a * 10 : DD_FIXED;
}
/** YEARS: 1000 ng/mL with no items, 500 with ≥1 item. */
export function yearsThreshold(items: number) {
  return fin(items) > 0 ? 500 : 1000;
}
export function yearsRuleOut(items: number, dd: number) {
  return fin(dd, Infinity) < yearsThreshold(items);
}
/** PEGeD: low C-PTP <1000, moderate <500, high: imaging (no D-dimer threshold). */
export function pegedThreshold(cptp: 'low' | 'moderate' | 'high'): number | null {
  return cptp === 'low' ? 1000 : cptp === 'moderate' ? 500 : null;
}
/** Approximate unit relation: FEU uses fibrinogen 340 kDa, DDU uses D-dimer 195 kDa. ASH advises against routine conversion. */
export const FEU_PER_DDU = 340 / 195;
export const dduToFeu = (ddu: number) => fin(ddu) * FEU_PER_DDU;
export const feuToDdu = (feu: number) => fin(feu) / FEU_PER_DDU;

/* ───────────── PESI and sPESI (Aujesky 2005; Jiménez 2010) */
export interface PesiInput { age: number; male: boolean; cancer: boolean; hf: boolean; lung: boolean; hr: number; sbp: number; rr: number; temp: number; ams: boolean; spo2: number }
export function pesi(x: PesiInput) {
  const age = Math.round(clamp(x.age, 0, 120));
  const parts: [string, number][] = [
    ['Age (1 point per year)', age],
    ['Male sex', x.male ? 10 : 0],
    ['Cancer', x.cancer ? 30 : 0],
    ['Chronic heart failure', x.hf ? 10 : 0],
    ['Chronic lung disease', x.lung ? 10 : 0],
    ['Pulse ≥110/min', fin(x.hr) >= 110 ? 20 : 0],
    ['Systolic BP <100 mmHg', fin(x.sbp, 120) < 100 ? 30 : 0],
    ['Respiratory rate >30/min', fin(x.rr) > 30 ? 20 : 0],
    ['Temperature <36 °C', fin(x.temp, 37) < 36 ? 20 : 0],
    ['Altered mental status', x.ams ? 60 : 0],
    ['SaO2 <90%', fin(x.spo2, 100) < 90 ? 20 : 0],
  ];
  const score = parts.reduce((s, p) => s + p[1], 0);
  const cls = score <= 65 ? 1 : score <= 85 ? 2 : score <= 105 ? 3 : score <= 125 ? 4 : 5;
  const mort = ['0-1.6%', '1.7-3.5%', '3.2-7.1%', '4.0-11.4%', '10.0-24.5%'][cls - 1];
  return { score, parts, cls, mort };
}
export function spesi(x: PesiInput) {
  const parts: [string, number][] = [
    ['Age >80 y', fin(x.age) > 80 ? 1 : 0],
    ['Cancer', x.cancer ? 1 : 0],
    ['Chronic cardiopulmonary disease (HF or lung)', x.hf || x.lung ? 1 : 0],
    ['Pulse ≥110/min', fin(x.hr) >= 110 ? 1 : 0],
    ['Systolic BP <100 mmHg', fin(x.sbp, 120) < 100 ? 1 : 0],
    ['SaO2 <90%', fin(x.spo2, 100) < 90 ? 1 : 0],
  ];
  const score = parts.reduce((s, p) => s + p[1], 0);
  return { score, parts, mort: score === 0 ? '1.0%' : '10.9%' };
}

/* ───────────── ESC 2019 early-mortality risk class */
export type EscClass = 'high' | 'intermediate-high' | 'intermediate-low' | 'low';
export function escClass(x: { unstable: boolean; pesiClass: number; spesi: number; rvDys: boolean; tropPos: boolean }): { cls: EscClass; why: string } {
  if (x.unstable) return { cls: 'high', why: 'Haemodynamic instability (arrest, obstructive shock or persistent SBP <90 mmHg) defines high risk; no score or troponin needed.' };
  const elevated = x.pesiClass >= 3 || x.spesi >= 1;
  if (x.rvDys && x.tropPos) return { cls: 'intermediate-high', why: `Both RV dysfunction on TTE/CTPA and an elevated troponin${elevated ? '.' : ' (ESC places low-score patients with these findings in the intermediate group).'}` };
  if (elevated || x.rvDys || x.tropPos) return { cls: 'intermediate-low', why: elevated ? 'PESI III-V or sPESI ≥1 with at most one of RV dysfunction or elevated troponin.' : 'Low score but RV dysfunction or troponin abnormal: ESC places these patients in the intermediate group.' };
  return { cls: 'low', why: 'PESI I-II or sPESI 0, with normal RV and troponin (if measured).' };
}

/* ───────────── 2026 AHA/ACC acute PE clinical categories (definitions from guideline summaries; see verified file) */
export interface AhaInput {
  symptomatic: boolean; elevatedScore: boolean; rvDys: boolean; biomarker: boolean;
  transientHypotension: boolean; hypoperfusion: boolean; persistentHypotension: boolean; arrestOrRefractory: boolean;
  spo2: number; rr: number;
}
export function ahaCategory(x: AhaInput): { cat: string; label: string; why: string; resp: boolean } {
  const resp = fin(x.spo2, 100) < 90 || fin(x.rr) > 30;
  const R = (c: string) => (resp && /^[CDE]/.test(c) ? `${c}R` : c);
  if (x.arrestOrRefractory) return { cat: R('E2'), label: 'Cardiopulmonary failure: refractory shock or arrest', why: 'Refractory cardiogenic shock or cardiac arrest from PE.', resp };
  if (x.persistentHypotension) return { cat: R('E1'), label: 'Cardiopulmonary failure: persistent hypotension', why: 'Recurrent or persistent hypotension with cardiogenic shock (the old "massive" PE; ESC high risk).', resp };
  if (x.hypoperfusion) return { cat: R('D2'), label: 'Incipient failure: normotensive shock', why: 'Normal BP but hypoperfusion: lactate >2 mmol/L, acute kidney injury, urine <720 mL/24 h or CI <2.2 L/min/m².', resp };
  if (x.transientHypotension) return { cat: R('D1'), label: 'Incipient failure: transient hypotension', why: 'Transient hypotension or syncope that recovered.', resp };
  const n = (x.rvDys ? 1 : 0) + (x.biomarker ? 1 : 0);
  if (x.elevatedScore || n > 0) {
    const c = n === 2 ? 'C3' : n === 1 ? 'C2' : 'C1';
    const why = n === 2 ? 'Both RV dysfunction on imaging and an abnormal biomarker.' : n === 1 ? 'One of RV dysfunction or an abnormal biomarker.' : 'Elevated severity score with normal RV and biomarkers.';
    return { cat: R(c), label: 'Symptomatic, elevated severity', why, resp };
  }
  if (x.symptomatic) return { cat: 'B', label: 'Symptomatic, low severity score', why: 'Symptoms with PESI ≤85 / sPESI 0 / Hestia 0 and normal RV and biomarkers.', resp };
  return { cat: 'A', label: 'Asymptomatic, incidental PE', why: 'Incidental PE found on imaging done for another reason, with no symptoms.', resp };
}

/* ───────────── Synthetic ECG for the PE ECG tool (deterministic sum-of-Gaussians beats) */
export interface PeEcgFeatures { hr: number; s1q3t3: boolean; rbbb: 'none' | 'incomplete' | 'complete'; twiV1V4: boolean; steAvr: boolean; rad: boolean; af: boolean }
export const ECG_LEADS = ['I', 'II', 'III', 'aVR', 'V1', 'V2', 'V3', 'V4'] as const;
export type EcgLead = (typeof ECG_LEADS)[number];
interface Wave { c: number; w: number; a: number }
const g = (t: number, wv: Wave) => wv.a * Math.exp(-((t - wv.c) ** 2) / (2 * wv.w * wv.w));

/** Beat components for a lead, time in s from P onset. Amplitudes in mV. */
export function beatWaves(lead: EcgLead, f: PeEcgFeatures): Wave[] {
  const wide = f.rbbb === 'complete' ? 1.6 : f.rbbb === 'incomplete' ? 1.2 : 1;
  const qrs = 0.2;
  const p: Wave = { c: 0.08, w: 0.022, a: f.af ? 0 : lead === 'aVR' ? -0.1 : lead === 'V1' ? 0.06 : 0.12 };
  const axisI = f.rad ? -0.35 : 0.6;
  const axisIII = f.rad ? 1.0 : 0.45;
  let R = 0, Q = 0, S = 0, Tamp = 0.25, Rp = 0;
  switch (lead) {
    case 'I': R = Math.max(0.15, axisI); S = f.s1q3t3 || f.rad ? 0.45 : 0.05; Tamp = 0.25; break;
    case 'II': R = 1.0; S = 0.1; Tamp = 0.3; break;
    case 'III': R = axisIII; Q = f.s1q3t3 ? 0.25 : 0; S = 0.05; Tamp = f.s1q3t3 ? -0.22 : 0.15; break;
    case 'aVR': R = 0.1; S = 0.8; Tamp = -0.2; break;
    case 'V1': R = 0.2; S = f.rbbb === 'none' ? 0.9 : 0.3; Rp = f.rbbb === 'complete' ? 0.8 : f.rbbb === 'incomplete' ? 0.35 : 0; Tamp = f.twiV1V4 || f.rbbb !== 'none' ? -0.25 : 0.1; break;
    case 'V2': R = 0.45; S = 1.1; Tamp = f.twiV1V4 ? -0.3 : 0.4; break;
    case 'V3': R = 0.8; S = 0.7; Tamp = f.twiV1V4 ? -0.25 : 0.4; break;
    case 'V4': R = 1.2; S = 0.4; Tamp = f.twiV1V4 ? -0.18 : 0.35; break;
  }
  if (f.rbbb !== 'none' && (lead === 'I' || lead === 'V4')) S = Math.max(S, 0.35);
  const waves: Wave[] = [
    p,
    { c: qrs - 0.025 * wide, w: 0.008, a: -Q },
    { c: qrs, w: 0.011 * wide, a: R },
    { c: qrs + 0.03 * wide, w: 0.012 * wide, a: -S },
    { c: qrs + 0.06 * wide, w: 0.012 * wide, a: Rp },
    { c: qrs + 0.24 + 0.03 * (wide - 1), w: 0.045, a: Tamp },
  ];
  if (lead === 'aVR' && f.steAvr) waves.push({ c: qrs + 0.13, w: 0.06, a: 0.12 });
  return waves;
}

/** Deterministic seeded generator (Park-Miller) for the AF rhythm. */
function rng(seed: number) {
  let s = Math.floor(fin(seed, 1)) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Samples a lead over `dur` seconds at `fs` Hz. AF: irregular RR, fibrillatory baseline, no P. */
export function ecgLead(lead: EcgLead, f: PeEcgFeatures, dur = 2.5, fs = 250): [number, number][] {
  const hr = clamp(f.hr, 40, 180);
  const rr = 60 / hr;
  const rand = rng(17); // same seed for every lead: one rhythm across leads
  const D = clamp(dur, 0.5, 10);
  const F = clamp(fs, 50, 1000);
  const starts: number[] = [];
  let t = 0.05;
  while (t < D) { starts.push(t); t += f.af ? rr * (0.7 + 0.6 * rand()) : rr; }
  const waves = beatWaves(lead, f);
  const n = Math.max(2, Math.floor(D * F));
  const li = ECG_LEADS.indexOf(lead);
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const tt = i / F;
    let v = 0;
    for (const s of starts) {
      const dt = tt - s;
      if (dt < -0.1 || dt > 0.75) continue;
      for (const w of waves) v += g(dt, w);
    }
    if (f.af) v += 0.04 * Math.sin(2 * Math.PI * 6.3 * tt + li) + 0.02 * Math.sin(2 * Math.PI * 8.9 * tt);
    out.push([tt, v]);
  }
  return out;
}

/** Pooled prevalence (%) of ECG findings in acute PE and odds ratio for collapse/death (Shopp 2015). */
export const PE_ECG_STATS: { key: string; label: string; prev: number; or: number | null }[] = [
  { key: 'tachy', label: 'Sinus tachycardia >100/min', prev: 38, or: 4.46 },
  { key: 'twiV1', label: 'T inversion in V1', prev: 38, or: null },
  { key: 'steAvr', label: 'ST elevation in aVR', prev: 36, or: 5.24 },
  { key: 'twiV1V4', label: 'T inversion V1-V4', prev: 29, or: 1.69 },
  { key: 's1q3t3', label: 'S1Q3T3', prev: 24, or: 2.06 },
  { key: 'af', label: 'Atrial fibrillation', prev: 15, or: 1.75 },
  { key: 'irbbb', label: 'Incomplete RBBB', prev: 12, or: null },
  { key: 'crbbb', label: 'Complete RBBB', prev: 10, or: 2.67 },
];

/* ───────────── hand-worked checks */
const wd = wellsDvt({ cancer: true, wholeLeg: true, calf3: true, altDx: false });
const wd2 = wellsDvt({ tender: true, pitting: true, altDx: true });
const wp = wellsPe({ dvtSigns: false, peMostLikely: true, hr: 110, immobSurgery: false, prevVte: true, hemoptysis: false, cancer: false });
const gv = genevaRevised({ age: 70, prevVte: false, surgeryFracture: true, cancer: false, unilateralPain: true, hemoptysis: false, hr: 98, palpationEdema: false });
const pInput: PesiInput = { age: 70, male: true, cancer: false, hf: false, lung: false, hr: 115, sbp: 95, rr: 22, temp: 37, ams: false, spo2: 93 };
const pz = pesi(pInput);
const sp = spesi({ ...pInput, age: 82, lung: true });

export const TESTS: SelfTest[] = [
  ['vte: Wells DVT cancer + whole leg + calf 3 cm = 3', wd.score, 3, 0],
  ['vte: Wells DVT 2 items − alternative dx = 0', wd2.score, 0, 0],
  ['vte: Wells PE PE-likely 3 + HR 1.5 + prior VTE 1.5 = 6', wp.score, 6, 0],
  ['vte: Wells PE 6 is "likely" (>4) -> 1', wp.two === 'likely' ? 1 : 0, 1, 0],
  ['vte: revised Geneva 70 y + surgery + pain + HR 98 = 11', gv.score, 11, 0],
  ['vte: PESI 70 y male, HR 115, SBP 95 = 130', pz.score, 130, 0],
  ['vte: PESI 130 is class V', pz.cls, 5, 0],
  ['vte: sPESI age 82 + lung + HR 115 + SBP 95 = 4', sp.score, 4, 0],
  ['vte: YEARS threshold with 0 items = 1000', yearsThreshold(0), 1000, 0],
  ['vte: YEARS threshold with 2 items = 500', yearsThreshold(2), 500, 0],
  ['vte: YEARS 0 items, D-dimer 800 rules out -> 1', yearsRuleOut(0, 800) ? 1 : 0, 1, 0],
  ['vte: age-adjusted cut-off at 72 y = 720 ng/mL', ageAdjustedCutoff(72), 720, 0],
  ['vte: age-adjusted cut-off at 45 y = 500 ng/mL', ageAdjustedCutoff(45), 500, 0],
  ['vte: 500 ng/mL DDU ≈ 872 ng/mL FEU', dduToFeu(500), 871.8, 0.2],
];
