import type { SelfTest } from './types';
import { dir, makeBeat, qtForRR, type BeatParams } from './ecg';

/* ═══════════════════════════════════════════════════════════════════════════════════════════
   PEDIATRIC CARDIOLOGY MATH (domain peds). Pure, deterministic, no React.
   Checked values: /mnt/project-files/cardio-work/verified-peds.md
   ═══════════════════════════════════════════════════════════════════════════════════════════ */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const clampN = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));
const r1 = (v: number) => Math.round(v * 10) / 10;

/* ───────────── body surface area */
/** Mosteller 1987: sqrt(height cm x weight kg / 3600), m2. */
export function bsaMosteller(heightCm: number, weightKg: number) {
  const h = clampN(heightCm, 20, 250), w = clampN(weightKg, 0.3, 250);
  return Math.sqrt((h * w) / 3600);
}
/** Haycock 1978: 0.024265 x W^0.5378 x H^0.3964, m2 (used by the PHN, Dallaire and Kobayashi coronary Z scores). */
export function bsaHaycock(heightCm: number, weightKg: number) {
  const h = clampN(heightCm, 20, 250), w = clampN(weightKg, 0.3, 250);
  return 0.024265 * Math.pow(w, 0.5378) * Math.pow(h, 0.3964);
}

/* ───────────── coronary Z scores: PHN (Lopez 2017), Z = (D / BSA^0.45 - mean) / SD, Haycock BSA */
export type Artery = 'LMCA' | 'LAD' | 'RCA';
export const PHN_CORONARY: Record<Artery, { alpha: number; mean: number; sd: number; name: string }> = {
  LMCA: { alpha: 0.45, mean: 2.95, sd: 0.57, name: 'Left main' },
  LAD: { alpha: 0.45, mean: 1.9, sd: 0.34, name: 'Proximal LAD' },
  RCA: { alpha: 0.45, mean: 2.32, sd: 0.55, name: 'Proximal RCA' },
};
export function coronaryZ(diamMm: number, bsa: number, a: Artery) {
  const p = PHN_CORONARY[a];
  const b = clampN(bsa, 0.05, 3);
  return (clampN(diamMm, 0, 30) / Math.pow(b, p.alpha) - p.mean) / p.sd;
}
/** Diameter (mm) that gives a chosen Z at a BSA (inverse of coronaryZ). */
export function coronaryDiamForZ(z: number, bsa: number, a: Artery) {
  const p = PHN_CORONARY[a];
  return (p.mean + z * p.sd) * Math.pow(clampN(bsa, 0.05, 3), p.alpha);
}

export type KdClass = 'none' | 'dilation' | 'small' | 'medium' | 'large';
/** AHA 2017 / 2024 classification by Z score and absolute luminal dimension. */
export function kdClass(z: number, mm: number): KdClass {
  if (z >= 10 || mm >= 8) return 'large';
  if (z >= 5) return 'medium';
  if (z >= 2.5) return 'small';
  if (z >= 2) return 'dilation';
  return 'none';
}
export const KD_CLASS_INFO: Record<KdClass, { label: string; level: number; rule: string; plan: string }> = {
  none: { label: 'No involvement', level: 1, rule: 'Z < 2', plan: 'Low-dose aspirin for 6 weeks; no cardiology follow-up after the first 1-2 weeks; no activity limits.' },
  dilation: { label: 'Dilation only', level: 2, rule: 'Z 2 to < 2.5', plan: 'Low-dose aspirin for 6 weeks; echo at 1-2 weeks and about 1 year.' },
  small: { label: 'Small aneurysm', level: 3, rule: 'Z ≥ 2.5 to < 5', plan: 'Low-dose aspirin while the aneurysm persists; echo within 1 week, at 6 weeks, 6 months and 12 months, then yearly.' },
  medium: { label: 'Medium aneurysm', level: 4, rule: 'Z ≥ 5 to < 10 and < 8 mm', plan: 'Low-dose aspirin, plus clopidogrel while the aneurysm is active or persists; β-blocker and statin may be considered; closer imaging and periodic testing for inducible ischemia.' },
  large: { label: 'Large or giant aneurysm', level: 5, rule: 'Z ≥ 10, or ≥ 8 mm', plan: 'Low-dose aspirin plus anticoagulation (warfarin INR 2.0-3.0, LMWH, or a DOAC); stress testing every 6-12 months while active; restrict contact sports.' },
};

/* ───────────── Kawasaki: incomplete algorithm and dosing */
export interface IncompleteLabs { anemia: boolean; plt450: boolean; alb3: boolean; altHigh: boolean; wbc15: boolean; pyuria: boolean }
export function supplementalCount(l: IncompleteLabs) {
  return [l.anemia, l.plt450, l.alb3, l.altHigh, l.wbc15, l.pyuria].filter(Boolean).length;
}
/** IVIG 2 g/kg; returns grams and mL of a 10% (100 mg/mL) product. */
export function ivigDose(weightKg: number) {
  const g = 2 * clampN(weightKg, 0, 150);
  return { g, mL10: g * 10 };
}
/** Aspirin: mg/day range and per-dose (q6h) for a mg/kg/day range. */
export function aspirinDose(weightKg: number, lo: number, hi: number) {
  const w = clampN(weightKg, 0, 150);
  return { dayLo: w * lo, dayHi: w * hi, doseLo: (w * lo) / 4, doseHi: (w * hi) / 4 };
}
/** Add whole months to an ISO date (yyyy-mm-dd); clamps the day to the month end. '' if the date is invalid. */
export function addMonths(iso: string, months: number) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return '';
  const y = +m[1], mo = +m[2] - 1, d = +m[3];
  if (y < 1900 || y > 2200 || mo < 0 || mo > 11 || d < 1 || d > 31) return '';
  const t = new Date(Date.UTC(y, mo + Math.round(months), 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
}
/** Son score (North America, 2024 AHA update): age < 6 mo 1, Asian race 1, Z > 2 on first echo 2, CRP > 13 mg/dL 1. */
export function sonScore(i: { under6mo: boolean; asian: boolean; zOver2: boolean; crpOver13: boolean }) {
  return (i.under6mo ? 1 : 0) + (i.asian ? 1 : 0) + (i.zOver2 ? 2 : 0) + (i.crpOver13 ? 1 : 0);
}

/* ───────────── oximetry run */
/** Flamm: mixed venous = (3 x SVC + 1 x IVC) / 4. */
export const flamm = (svc: number, ivc: number) => (3 * clampN(svc, 0, 100) + clampN(ivc, 0, 100)) / 4;
/** Qp:Qs = (SaO2 - SvO2) / (SpvO2 - SpaO2). Guarded: denominator <= 0.5 returns 99 (flagged in the UI). */
export function qpqs(sao2: number, svo2: number, spvo2: number, spao2: number) {
  const den = clampN(spvo2, 0, 100) - clampN(spao2, 0, 100);
  const num = clampN(sao2, 0, 100) - clampN(svo2, 0, 100);
  if (den <= 0.5) return 99;
  return clampN(num / den, 0, 99);
}
export interface OxRun { svc: number; ivc: number; ra: number; rv: number; pa: number; pv: number; lv: number; ao: number }
export interface StepUp { level: 'atrial' | 'ventricular' | 'great artery'; from: string; to: string; delta: number; threshold: number; lesion: string }
/** Step-ups (Antman 1980 mean-value criteria): atrial >= 7%, ventricular >= 5%, great artery >= 5%. */
export function stepUps(r: OxRun): StepUp[] {
  const mv = flamm(r.svc, r.ivc);
  const out: StepUp[] = [];
  if (r.ra - mv >= 7) out.push({ level: 'atrial', from: 'mixed venous', to: 'RA', delta: r.ra - mv, threshold: 7, lesion: 'ASD (secundum, primum or sinus venosus) or partial anomalous pulmonary venous return' });
  if (r.rv - r.ra >= 5) out.push({ level: 'ventricular', from: 'RA', to: 'RV', delta: r.rv - r.ra, threshold: 5, lesion: 'VSD' });
  if (r.pa - r.rv >= 5) out.push({ level: 'great artery', from: 'RV', to: 'PA', delta: r.pa - r.rv, threshold: 5, lesion: 'Patent ductus arteriosus (or aortopulmonary window)' });
  return out;
}

/* ───────────── CCHD pulse-oximetry screen (2020 revision, AAP-endorsed; CDC) */
export type CchdResult = { verdict: 'pass' | 'repeat' | 'fail'; rule: string };
export function cchdScreen(hand: number, foot: number, attempt: 1 | 2): CchdResult {
  const h = Math.round(clampN(hand, 50, 100)), f = Math.round(clampN(foot, 50, 100));
  const diff = Math.abs(h - f);
  if (h < 90 || f < 90) return { verdict: 'fail', rule: `A reading below 90% (${h < 90 ? `hand ${h}%` : `foot ${f}%`}) fails at any attempt.` };
  if (h >= 95 && f >= 95 && diff <= 3) return { verdict: 'pass', rule: `Both ≥ 95% and the hand-foot difference is ${diff}% (≤ 3%).` };
  const why = h < 95 || f < 95 ? `${h < 95 ? `hand ${h}%` : `foot ${f}%`} is 90-94%` : `the hand-foot difference of ${diff}% is > 3%`;
  if (attempt === 1) return { verdict: 'repeat', rule: `Neither pass nor fail: ${why}. Repeat once, 1 hour later.` };
  return { verdict: 'fail', rule: `Still abnormal on the repeat: ${why}. Two abnormal measures 1 hour apart = fail.` };
}

/* ───────────── PALS 2025 doses */
export function adenosineDoses(weightKg: number) {
  const w = clampN(weightKg, 0, 150);
  return { first: Math.min(0.1 * w, 6), second: Math.min(0.2 * w, 12), firstCapped: 0.1 * w > 6, secondCapped: 0.2 * w > 12 };
}
export function cardioversionJ(weightKg: number) {
  const w = clampN(weightKg, 0, 150);
  return { lo: 0.5 * w, hi: 1 * w, next: 2 * w };
}
/** Probable sinus tachycardia vs SVT (PALS 2025 features). */
export function svtClues(i: { infant: boolean; rate: number; pWaves: boolean; variableRR: boolean; abrupt: boolean; historyCause: boolean }) {
  const reasons: string[] = [];
  let svt = 0;
  const cut = i.infant ? 220 : 180;
  if (i.rate >= cut) { svt++; reasons.push(`rate ${i.rate}/min ≥ ${cut}/min (${i.infant ? 'infant' : 'child'})`); } else reasons.push(`rate ${i.rate}/min < ${cut}/min favours sinus`);
  if (!i.pWaves) { svt++; reasons.push('P waves absent or abnormal'); } else reasons.push('normal P waves favour sinus');
  if (!i.variableRR) { svt++; reasons.push('fixed RR (no beat-to-beat variability)'); } else reasons.push('variable RR favours sinus');
  if (i.abrupt) { svt++; reasons.push('abrupt onset or rate change'); }
  if (i.historyCause) reasons.push('a compatible cause (fever, pain, dehydration, blood loss) favours sinus');
  const verdict: 'svt' | 'sinus' = svt >= 3 || (svt >= 2 && !i.historyCause) ? 'svt' : 'sinus';
  return { svt, verdict, reasons };
}

/* ───────────── AAP 2017 blood pressure */
export const BP_SCREEN: Record<'m' | 'f', [number, number][]> = {
  // index 0 = age 1 ... index 11 = age 12; age >= 13 uses 120/80
  m: [[98, 52], [100, 55], [101, 58], [102, 60], [103, 63], [105, 66], [106, 68], [107, 69], [107, 70], [108, 72], [110, 74], [113, 75]],
  f: [[98, 54], [101, 58], [102, 60], [103, 62], [104, 64], [105, 67], [106, 68], [107, 69], [108, 71], [109, 72], [111, 74], [114, 75]],
};
export function bpScreenValue(age: number, sex: 'm' | 'f'): [number, number] {
  const a = Math.round(clampN(age, 1, 18));
  if (a >= 13) return [120, 80];
  return BP_SCREEN[sex][a - 1];
}
export type BpCat = 'normal' | 'elevated' | 'stage1' | 'stage2';
export const BP_LABEL: Record<BpCat, string> = { normal: 'Normal', elevated: 'Elevated BP', stage1: 'Stage 1 hypertension', stage2: 'Stage 2 hypertension' };
const rank: Record<BpCat, number> = { normal: 0, elevated: 1, stage1: 2, stage2: 3 };
/** Category for one pressure given its 90th and 95th percentiles (age 1-<13) or the adult cut-offs (age >= 13). */
function catOne(v: number, kind: 'sbp' | 'dbp', age: number, p90: number, p95: number): { cat: BpCat; why: string } {
  if (age >= 13) {
    if (kind === 'sbp') {
      if (v >= 140) return { cat: 'stage2', why: `SBP ${v} ≥ 140` };
      if (v >= 130) return { cat: 'stage1', why: `SBP ${v} is 130-139` };
      if (v >= 120) return { cat: 'elevated', why: `SBP ${v} is 120-129` };
      return { cat: 'normal', why: `SBP ${v} < 120` };
    }
    if (v >= 90) return { cat: 'stage2', why: `DBP ${v} ≥ 90` };
    if (v >= 80) return { cat: 'stage1', why: `DBP ${v} is 80-89` };
    return { cat: 'normal', why: `DBP ${v} < 80` };
  }
  const cap = kind === 'sbp' ? [120, 130, 140] : [80, 80, 90];
  const lab = kind === 'sbp' ? 'SBP' : 'DBP';
  const s2 = Math.min(p95 + 12, cap[2]);
  const s1 = Math.min(p95, cap[1]);
  const el = Math.min(p90, cap[0]);
  if (v >= s2) return { cat: 'stage2', why: `${lab} ${v} ≥ ${s2} (lower of 95th + 12 = ${p95 + 12} and ${cap[2]})` };
  if (v >= s1) return { cat: 'stage1', why: `${lab} ${v} ≥ ${s1} (lower of 95th = ${p95} and ${cap[1]})` };
  if (v >= el) return { cat: 'elevated', why: `${lab} ${v} ≥ ${el} (lower of 90th = ${p90} and ${cap[0]})` };
  return { cat: 'normal', why: `${lab} ${v} < 90th percentile (${p90})` };
}
export function bpCategory(i: { age: number; sbp: number; dbp: number; s90: number; s95: number; d90: number; d95: number }) {
  const a = clampN(i.age, 1, 18);
  const s90 = Math.round(clampN(i.s90, 60, 160)), d90 = Math.round(clampN(i.d90, 30, 110));
  const s = catOne(Math.round(clampN(i.sbp, 40, 250)), 'sbp', a, s90, Math.round(clampN(Math.max(i.s95, s90), 60, 170)));
  const d = catOne(Math.round(clampN(i.dbp, 20, 160)), 'dbp', a, d90, Math.round(clampN(Math.max(i.d95, d90), 30, 120)));
  const worst = rank[s.cat] >= rank[d.cat] ? s : d;
  return { cat: worst.cat, sbp: s, dbp: d };
}


/* ───────────── AAP 2017 Tables 4 (boys) and 5 (girls), ages 1-12: columns are height percentiles 5, 10, 25, 50, 75, 90, 95 */
export const BP_HT_PCT = [5, 10, 25, 50, 75, 90, 95] as const;
export interface BpRow { heightCm: number[]; sbp90: number[]; sbp95: number[]; dbp90: number[]; dbp95: number[] }
export const AAP_BP: Record<'m' | 'f', Record<number, BpRow>> = {
  m: {
    1: { heightCm: [77.2, 78.3, 80.2, 82.4, 84.6, 86.7, 87.9], sbp90: [98, 99, 99, 100, 100, 101, 101], sbp95: [102, 102, 103, 103, 104, 105, 105], dbp90: [52, 52, 53, 53, 54, 54, 54], dbp95: [54, 54, 55, 55, 56, 57, 57] },
    2: { heightCm: [86.1, 87.4, 89.6, 92.1, 94.7, 97.1, 98.5], sbp90: [100, 100, 101, 102, 103, 103, 104], sbp95: [104, 105, 105, 106, 107, 107, 108], dbp90: [55, 55, 56, 56, 57, 58, 58], dbp95: [57, 58, 58, 59, 60, 61, 61] },
    3: { heightCm: [92.5, 93.9, 96.3, 99.0, 101.8, 104.3, 105.8], sbp90: [101, 102, 102, 103, 104, 105, 105], sbp95: [106, 106, 107, 107, 108, 109, 109], dbp90: [58, 58, 59, 59, 60, 61, 61], dbp95: [60, 61, 61, 62, 63, 64, 64] },
    4: { heightCm: [98.5, 100.2, 102.9, 105.9, 108.9, 111.5, 113.2], sbp90: [102, 103, 104, 105, 105, 106, 107], sbp95: [107, 107, 108, 108, 109, 110, 110], dbp90: [60, 61, 62, 62, 63, 64, 64], dbp95: [63, 64, 65, 66, 67, 67, 68] },
    5: { heightCm: [104.4, 106.2, 109.1, 112.4, 115.7, 118.6, 120.3], sbp90: [103, 104, 105, 106, 107, 108, 108], sbp95: [107, 108, 109, 109, 110, 111, 112], dbp90: [63, 64, 65, 65, 66, 67, 67], dbp95: [66, 67, 68, 69, 70, 70, 71] },
    6: { heightCm: [110.3, 112.2, 115.3, 118.9, 122.4, 125.6, 127.5], sbp90: [105, 105, 106, 107, 109, 110, 110], sbp95: [108, 109, 110, 111, 112, 113, 114], dbp90: [66, 66, 67, 68, 68, 69, 69], dbp95: [69, 70, 70, 71, 72, 72, 73] },
    7: { heightCm: [116.1, 118.0, 121.4, 125.1, 128.9, 132.4, 134.5], sbp90: [106, 107, 108, 109, 110, 111, 111], sbp95: [110, 110, 111, 112, 114, 115, 116], dbp90: [68, 68, 69, 70, 70, 71, 71], dbp95: [71, 71, 72, 73, 73, 74, 74] },
    8: { heightCm: [121.4, 123.5, 127.0, 131.0, 135.1, 138.8, 141.0], sbp90: [107, 108, 109, 110, 111, 112, 112], sbp95: [111, 112, 112, 114, 115, 116, 117], dbp90: [69, 70, 70, 71, 72, 72, 73], dbp95: [72, 73, 73, 74, 75, 75, 75] },
    9: { heightCm: [126.0, 128.3, 132.1, 136.3, 140.7, 144.7, 147.1], sbp90: [107, 108, 109, 110, 112, 113, 114], sbp95: [112, 112, 113, 115, 116, 118, 119], dbp90: [70, 71, 72, 73, 74, 74, 74], dbp95: [74, 74, 75, 76, 76, 77, 77] },
    10: { heightCm: [130.2, 132.7, 136.7, 141.3, 145.9, 150.1, 152.7], sbp90: [108, 109, 111, 112, 113, 115, 116], sbp95: [112, 113, 114, 116, 118, 120, 121], dbp90: [72, 73, 74, 74, 75, 75, 76], dbp95: [76, 76, 77, 77, 78, 78, 78] },
    11: { heightCm: [134.7, 137.3, 141.5, 146.4, 151.3, 155.8, 158.6], sbp90: [110, 111, 112, 114, 116, 117, 118], sbp95: [114, 114, 116, 118, 120, 123, 124], dbp90: [74, 74, 75, 75, 75, 76, 76], dbp95: [77, 78, 78, 78, 78, 78, 78] },
    12: { heightCm: [140.3, 143.0, 147.5, 152.7, 157.9, 162.6, 165.5], sbp90: [113, 114, 115, 117, 119, 121, 122], sbp95: [116, 117, 118, 121, 124, 126, 128], dbp90: [75, 75, 75, 75, 75, 76, 76], dbp95: [78, 78, 78, 78, 78, 79, 79] },
  },
  f: {
    1: { heightCm: [75.4, 76.6, 78.6, 80.8, 83.0, 84.9, 86.1], sbp90: [98, 99, 99, 100, 101, 102, 102], sbp95: [101, 102, 102, 103, 104, 105, 105], dbp90: [54, 55, 56, 56, 57, 58, 58], dbp95: [59, 59, 60, 60, 61, 62, 62] },
    2: { heightCm: [84.9, 86.3, 88.6, 91.1, 93.7, 96.0, 97.4], sbp90: [101, 101, 102, 103, 104, 105, 106], sbp95: [104, 105, 106, 106, 107, 108, 109], dbp90: [58, 58, 59, 60, 61, 62, 62], dbp95: [62, 63, 63, 64, 65, 66, 66] },
    3: { heightCm: [91.0, 92.4, 94.9, 97.6, 100.5, 103.1, 104.6], sbp90: [102, 103, 104, 104, 105, 106, 107], sbp95: [106, 106, 107, 108, 109, 110, 110], dbp90: [60, 61, 61, 62, 63, 64, 65], dbp95: [64, 65, 65, 66, 67, 68, 69] },
    4: { heightCm: [97.2, 98.8, 101.4, 104.5, 107.6, 110.5, 112.2], sbp90: [103, 104, 105, 106, 107, 108, 108], sbp95: [107, 108, 109, 109, 110, 111, 112], dbp90: [62, 63, 64, 65, 66, 67, 67], dbp95: [66, 67, 68, 69, 70, 70, 71] },
    5: { heightCm: [103.6, 105.3, 108.2, 111.5, 114.9, 118.1, 120.0], sbp90: [104, 105, 106, 107, 108, 109, 110], sbp95: [108, 109, 109, 110, 111, 112, 113], dbp90: [64, 65, 66, 67, 68, 69, 70], dbp95: [68, 69, 70, 71, 72, 73, 73] },
    6: { heightCm: [110.0, 111.8, 114.9, 118.4, 122.1, 125.6, 127.7], sbp90: [105, 106, 107, 108, 109, 110, 111], sbp95: [109, 109, 110, 111, 112, 113, 114], dbp90: [67, 67, 68, 69, 70, 71, 71], dbp95: [70, 71, 72, 72, 73, 74, 74] },
    7: { heightCm: [115.9, 117.8, 121.1, 124.9, 128.8, 132.5, 134.7], sbp90: [106, 106, 107, 109, 110, 111, 112], sbp95: [109, 110, 111, 112, 113, 114, 115], dbp90: [68, 68, 69, 70, 71, 72, 72], dbp95: [72, 72, 73, 73, 74, 74, 75] },
    8: { heightCm: [121.0, 123.0, 126.5, 130.6, 134.7, 138.5, 140.9], sbp90: [107, 107, 108, 110, 111, 112, 113], sbp95: [110, 111, 112, 113, 115, 116, 117], dbp90: [69, 70, 71, 72, 72, 73, 73], dbp95: [72, 73, 74, 74, 75, 75, 75] },
    9: { heightCm: [125.3, 127.6, 131.3, 135.6, 140.1, 144.1, 146.6], sbp90: [108, 108, 109, 111, 112, 113, 114], sbp95: [112, 112, 113, 114, 116, 117, 118], dbp90: [71, 71, 72, 73, 73, 73, 73], dbp95: [74, 74, 75, 75, 75, 75, 75] },
    10: { heightCm: [129.7, 132.2, 136.3, 141.0, 145.8, 150.2, 152.8], sbp90: [109, 110, 111, 112, 113, 115, 116], sbp95: [113, 114, 114, 116, 117, 119, 120], dbp90: [72, 73, 73, 73, 73, 73, 73], dbp95: [75, 75, 76, 76, 76, 76, 76] },
    11: { heightCm: [135.6, 138.3, 142.8, 147.8, 152.8, 157.3, 160.0], sbp90: [111, 112, 113, 114, 116, 118, 120], sbp95: [115, 116, 117, 118, 120, 123, 124], dbp90: [74, 74, 74, 74, 74, 75, 75], dbp95: [76, 77, 77, 77, 77, 77, 77] },
    12: { heightCm: [142.8, 145.5, 149.9, 154.8, 159.6, 163.8, 166.4], sbp90: [114, 115, 116, 118, 120, 122, 122], sbp95: [118, 119, 120, 122, 124, 125, 126], dbp90: [75, 75, 75, 75, 76, 76, 76], dbp95: [78, 78, 78, 78, 79, 79, 79] },
  },
};
/** 90th and 95th BP percentiles for age 1-12, sex and height-percentile column (0-6). */
export function aapPercentiles(age: number, sex: 'm' | 'f', col: number) {
  const a = Math.round(clampN(age, 1, 12));
  const c = Math.round(clampN(col, 0, 6));
  const r = AAP_BP[sex][a];
  return { s90: r.sbp90[c], s95: r.sbp95[c], d90: r.dbp90[c], d95: r.dbp95[c], heightCm: r.heightCm[c] };
}

/* ───────────── pediatric ECG normal values: Rijnbeek 2001 [2nd, median, 98th] */
export const ECG_AGE_GROUPS = ['0-1 mo', '1-3 mo', '3-6 mo', '6-12 mo', '1-3 y', '3-5 y', '5-8 y', '8-12 y', '12-16 y'] as const;
export type Tri = [number, number, number];
export interface EcgNorm { hr: Tri; pr: Tri; qrs: Tri; qtc: Tri; axis: Tri }
export const ECG_NORMS: Record<'m' | 'f', EcgNorm[]> = {
  m: [
    { hr: [129, 160, 192], pr: [77, 99, 120], qrs: [50, 67, 85], qtc: [378, 413, 448], axis: [75, 97, 140] },
    { hr: [126, 152, 187], pr: [85, 98, 120], qrs: [52, 64, 77], qtc: [396, 419, 458], axis: [37, 87, 138] },
    { hr: [112, 134, 165], pr: [87, 106, 134], qrs: [54, 66, 85], qtc: [391, 422, 453], axis: [-6, 66, 107] },
    { hr: [106, 128, 194], pr: [82, 114, 141], qrs: [52, 69, 86], qtc: [379, 411, 449], axis: [14, 68, 122] },
    { hr: [97, 119, 155], pr: [86, 118, 151], qrs: [54, 71, 88], qtc: [383, 412, 455], axis: [-4, 64, 118] },
    { hr: [73, 98, 123], pr: [98, 121, 152], qrs: [58, 75, 92], qtc: [377, 412, 448], axis: [7, 70, 112] },
    { hr: [62, 88, 113], pr: [99, 129, 160], qrs: [63, 80, 98], qtc: [371, 411, 443], axis: [-10, 70, 112] },
    { hr: [55, 78, 101], pr: [105, 134, 174], qrs: [67, 85, 103], qtc: [373, 411, 440], axis: [-21, 70, 114] },
    { hr: [48, 73, 99], pr: [107, 139, 178], qrs: [78, 91, 111], qtc: [362, 407, 449], axis: [-9, 65, 112] },
  ],
  f: [
    { hr: [136, 155, 216], pr: [91, 101, 121], qrs: [54, 67, 79], qtc: [379, 420, 462], axis: [63, 110, 155] },
    { hr: [126, 154, 200], pr: [78, 99, 133], qrs: [48, 63, 77], qtc: [381, 424, 454], axis: [39, 80, 121] },
    { hr: [122, 139, 191], pr: [84, 106, 127], qrs: [50, 64, 78], qtc: [386, 418, 448], axis: [17, 70, 108] },
    { hr: [106, 134, 187], pr: [88, 109, 133], qrs: [52, 64, 80], qtc: [381, 414, 446], axis: [1, 67, 102] },
    { hr: [95, 128, 178], pr: [78, 113, 147], qrs: [54, 68, 85], qtc: [381, 417, 447], axis: [2, 69, 121] },
    { hr: [78, 101, 124], pr: [99, 123, 153], qrs: [58, 71, 88], qtc: [388, 415, 442], axis: [3, 69, 106] },
    { hr: [68, 89, 115], pr: [92, 124, 156], qrs: [59, 77, 95], qtc: [375, 409, 449], axis: [27, 74, 117] },
    { hr: [58, 80, 110], pr: [103, 129, 163], qrs: [66, 82, 99], qtc: [365, 410, 447], axis: [5, 66, 117] },
    { hr: [54, 76, 107], pr: [106, 135, 176], qrs: [72, 87, 106], qtc: [370, 414, 457], axis: [5, 66, 101] },
  ],
};
/** Boys, R and S in V1 and R in V6: [median, 98th] in mV (Rijnbeek 2001). */
export const V_AMPS: { rV1: [number, number]; sV1: [number, number]; rV6: [number, number] }[] = [
  { rV1: [1.1, 2.05], sV1: [0.74, 1.41], rV6: [1.0, 1.78] },
  { rV1: [1.23, 2.07], sV1: [0.63, 1.57], rV6: [1.55, 2.23] },
  { rV1: [1.32, 2.2], sV1: [0.69, 2.02], rV6: [1.65, 2.73] },
  { rV1: [1.12, 2.14], sV1: [0.69, 1.88], rV6: [1.7, 2.79] },
  { rV1: [1.08, 2.11], sV1: [0.95, 2.27], rV6: [1.79, 2.96] },
  { rV1: [0.95, 1.78], sV1: [1.09, 2.11], rV6: [1.94, 3.14] },
  { rV1: [0.63, 1.48], sV1: [1.15, 2.29], rV6: [1.97, 2.98] },
  { rV1: [0.54, 1.14], sV1: [1.3, 2.46], rV6: [2.18, 3.24] },
  { rV1: [0.48, 1.18], sV1: [1.3, 2.44], rV6: [2.02, 3.05] },
];
/** Age in months -> Rijnbeek group index. */
export function ecgGroup(ageMonths: number) {
  const m = clampN(ageMonths, 0, 16 * 12);
  if (m < 1) return 0;
  if (m < 3) return 1;
  if (m < 6) return 2;
  if (m < 12) return 3;
  if (m < 36) return 4;
  if (m < 60) return 5;
  if (m < 96) return 6;
  if (m < 144) return 7;
  return 8;
}
export function normFlag(v: number, t: Tri): 'low' | 'normal' | 'high' {
  if (v < t[0]) return 'low';
  if (v > t[2]) return 'high';
  return 'normal';
}
/** Teaching beat for an age, built from two ventricular lobes: an early anterior-rightward RV lobe (R in V1, S in V6)
 *  and a later posterior-leftward LV lobe (S in V1, R in V6), sized to the Rijnbeek median R V1 and S V1 for the age;
 *  the LV lobe's frontal angle is solved so the frontal QRS axis equals the median axis. Median rate, PR, QRS and QTc.
 *  T in V1: upright in the first week, inverted from 1 week through childhood, flat/upright by adolescence.
 *  rvh = right-ventricular hypertrophy: tall R V1 (above the 98th centile), right axis, upright T in V1 after day 7. */
export function pedsBeat(ageDays: number, sex: 'm' | 'f' = 'm', rvh = false): { beat: BeatParams; rate: number; axis: number } {
  const g = ecgGroup(clampN(ageDays, 0, 6000) / 30.44);
  const n = ECG_NORMS[sex][g];
  const rate = n.hr[1];
  const rr = 60000 / rate;
  const amp = V_AMPS[g];
  const target = rvh ? Math.max(n.axis[1], 130) : n.axis[1];
  const rvDir = dir(120, 0.8);
  const aRv = rvh ? (amp.rV1[1] + 0.5) / 1.02 : amp.rV1[0] / 1.02;
  const wRv = 0.52, wLv = 0.58;
  let th = 30, aLv = 1;
  for (let k = 0; k < 4; k++) {
    // S in V1 = 1.2 * |V1 . lvDir| * aLv
    const lv = dir(th, -0.5);
    const dV1 = Math.abs(-0.4226 * lv[0] + 0.9063 * lv[2]);
    aLv = (rvh ? amp.sV1[0] * 0.6 : amp.sV1[0]) / (1.2 * Math.max(0.2, dV1));
    // solve frontal angle of the LV lobe so atan2(sum y, sum x) = target
    let best = th, err = 1e9;
    for (let t = -60; t <= 150; t += 1) {
      const l = dir(t, -0.5);
      const x = rvDir[0] * aRv * wRv + l[0] * aLv * wLv, y = rvDir[1] * aRv * wRv + l[1] * aLv * wLv;
      const a = (Math.atan2(y, x) * 180) / Math.PI;
      const e = Math.abs(a - target);
      if (e < err) { err = e; best = t; }
    }
    th = best;
  }
  const firstWeek = ageDays < 7;
  const adolescent = g >= 8;
  const tZ = rvh ? 0.6 : firstWeek ? 0.55 : adolescent ? 0.12 : -0.55;
  const beat = makeBeat({
    pr: n.pr[1], pDur: Math.min(90, Math.max(55, n.pr[1] * 0.6)), qrs: n.qrs[1], qt: qtForRR(n.qtc[1], rr),
    axis: target, septal: 0, terminal: 0, pAxis: 60, raP: rvh ? 1.4 : 1,
    qrsLobes: [
      { w: 'qrs', s: 0, p: 0.12, e: 0.26, amp: 0.12, dir: dir(target + 120, 0.6) },
      { w: 'qrs', s: 0.06, p: 0.32, e: 0.58, amp: aRv, dir: rvDir },
      { w: 'qrs', s: 0.34, p: 0.62, e: 0.92, amp: aLv, dir: dir(th, -0.5) },
    ],
    tAmp: 0.3, tAxis: rvh ? 80 : 50, tZ,
  });
  return { beat, rate, axis: target };
}

/* ───────────── teaching model: tet spell (RVOT vs SVR balance) */
/** Share of right-ventricular output crossing the VSD to the aorta, from RVOT resistance and SVR (arbitrary units).
 *  Teaching model only: the ratio of the two resistances sets where desaturated blood goes. */
export function tetShunt(rvot: number, svr: number) {
  const R = clampN(rvot, 0.2, 10), S = clampN(svr, 0.5, 10);
  const frac = R / (R + S);
  const sat = r1(98 * (1 - frac * 0.9) + 55 * frac * 0.9);
  return { rlFrac: frac, qpRel: 1 - frac, sat: clampN(sat, 30, 98) };
}

/* ───────────── self-tests (hand-worked) */
export const TESTS: SelfTest[] = [
  // AAP 2017 Table 4: boy 10 y at the 50th height percentile, 95th BP percentile SBP 116 mmHg
  ['peds AAP 2017 boy 10 y, 50th height, SBP 95th', aapPercentiles(10, 'm', 3).s95, 116, 0],
  // Flamm: (3 x 70 + 76) / 4 = 286 / 4 = 71.5
  ['peds Flamm mixed venous (SVC 70, IVC 76)', flamm(70, 76), 71.5, 0.01],
  // Qp:Qs = (97 - 70) / (98 - 85) = 27 / 13 = 2.077
  ['peds Qp:Qs (Ao 97, MV 70, PV 98, PA 85)', qpqs(97, 70, 98, 85), 2.077, 0.005],
  // Mosteller: sqrt(110 x 19 / 3600) = sqrt(0.58056) = 0.7619
  ['peds BSA Mosteller 110 cm 19 kg', bsaMosteller(110, 19), 0.7619, 0.0005],
  // Haycock: 0.024265 x 13^0.5378 x 90^0.3964 = 0.024265 x 3.9736 x 5.9523 = 0.5739
  ['peds BSA Haycock 90 cm 13 kg', bsaHaycock(90, 13), 0.5739, 0.001],
  // PHN LAD Z: 0.5739^0.45 = 0.7788; 2.5 / 0.7788 = 3.210; (3.210 - 1.90) / 0.34 = 3.85 (published Lopez value 3.85)
  ['peds PHN LAD Z (2.5 mm, 13 kg, 90 cm)', coronaryZ(2.5, bsaHaycock(90, 13), 'LAD'), 3.85, 0.02],
  // IVIG 2 g/kg x 18 kg = 36 g
  ['peds IVIG dose 18 kg (g)', ivigDose(18).g, 36, 0.001],
  // Adenosine 0.1 mg/kg x 72 kg = 7.2 -> capped at 6 mg
  ['peds adenosine first dose 72 kg (max 6)', adenosineDoses(72).first, 6, 0.001],
  // Adenosine second 0.2 mg/kg x 15 kg = 3 mg
  ['peds adenosine second dose 15 kg', adenosineDoses(15).second, 3, 0.001],
  // Supplemental labs: anemia + albumin + pyuria = 3
  ['peds KD supplemental lab count', supplementalCount({ anemia: true, plt450: false, alb3: true, altHigh: false, wbc15: false, pyuria: true }), 3, 0],
  // Son score: age < 6 mo (1) + Z > 2 (2) = 3
  ['peds Son score', sonScore({ under6mo: true, asian: false, zOver2: true, crpOver13: false }), 3, 0],
];
