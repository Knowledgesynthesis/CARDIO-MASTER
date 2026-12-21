import type { SelfTest } from './types';

/* Domain vascular: hypertension, aortic disease, PAD. Pure functions only.
   Every rule here is checked in /mnt/project-files/cardio-work/verified-vascular.md. */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));
const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

/* ───────────── Blood pressure categories (2025 AHA/ACC; ESC 2024) */
export type BpCat = 'normal' | 'elevated' | 'stage1' | 'stage2';
export function bpCategory(sbp: number, dbp: number): BpCat {
  const s = fin(sbp), d = fin(dbp);
  if (s >= 140 || d >= 90) return 'stage2';
  if (s >= 130 || d >= 80) return 'stage1';
  if (s >= 120) return 'elevated';
  return 'normal';
}
export const BP_CAT_LABEL: Record<BpCat, string> = { normal: 'Normal', elevated: 'Elevated', stage1: 'Stage 1 hypertension', stage2: 'Stage 2 hypertension' };
/** >180 systolic or >120 diastolic: severe hypertension (an emergency only with acute target-organ damage). */
export const isSevere = (sbp: number, dbp: number) => fin(sbp) > 180 || fin(dbp) > 120;

export type EscCat = 'non-elevated' | 'elevated' | 'hypertension';
export function escCategory(sbp: number, dbp: number): EscCat {
  const s = fin(sbp), d = fin(dbp);
  if (s >= 140 || d >= 90) return 'hypertension';
  if (s >= 120 || d >= 70) return 'elevated';
  return 'non-elevated';
}

export interface TreatInput { sbp: number; dbp: number; cvd: boolean; diabetes: boolean; ckd: boolean; prevent10: number }
export interface TreatOut { start: 'now' | 'after-lifestyle' | 'lifestyle'; why: string; regimen: string; target: string }
/** 2025 AHA/ACC drug-start rule. */
export function treatDecision(p: TreatInput): TreatOut {
  const cat = bpCategory(p.sbp, p.dbp);
  const risk = fin(p.prevent10);
  const highRisk = p.cvd || p.diabetes || p.ckd || risk >= 7.5;
  const target = 'Below 130/80 mmHg, with encouragement toward systolic below 120';
  const raas = p.diabetes || p.ckd ? ' Choose an ACE inhibitor or ARB first when albuminuria is ≥30 mg/g or eGFR <60.' : '';
  if (cat === 'stage2') {
    return { start: 'now', target, why: 'Average BP ≥140/90 mmHg: drug therapy for every adult, plus lifestyle change.', regimen: 'Two first-line drugs of different classes, preferably in one single-pill combination (for example an ACE inhibitor or ARB with a dihydropyridine CCB or thiazide-type diuretic).' + raas };
  }
  if (cat === 'stage1') {
    if (highRisk) {
      const reason = p.cvd ? 'clinical CVD' : p.diabetes ? 'diabetes' : p.ckd ? 'CKD' : `PREVENT 10-year CVD risk ${r1(risk)}% (≥7.5%)`;
      return { start: 'now', target, why: `Stage 1 with ${reason}: start a drug now, plus lifestyle change.`, regimen: 'One first-line drug: thiazide-type diuretic, long-acting dihydropyridine CCB, ACE inhibitor or ARB.' + raas };
    }
    return { start: 'after-lifestyle', target, why: `Stage 1 with PREVENT risk ${r1(risk)}% (<7.5%): lifestyle for 3 to 6 months, then a drug if BP stays ≥130/80 mmHg.`, regimen: 'Lifestyle first; one first-line drug if BP stays high.' };
  }
  return {
    start: 'lifestyle',
    target: 'Below 120/80 mmHg',
    why: cat === 'elevated' ? 'Elevated BP: lifestyle change only; recheck BP.' : 'Normal BP: no drug.',
    regimen: 'Lifestyle: sodium <1500 mg/day ideal, potassium 3500-5000 mg/day, DASH pattern, 90-150 min/week aerobic exercise, weight loss, less alcohol.',
  };
}

/* ───────────── Measurement errors (Kallioinen 2017 systematic review; AHA 2019 statement) */
export interface MeasErr { key: string; label: string; lo: number; hi: number; note: string }
/** Effect on systolic BP in mmHg (range of significant effects reported). */
export const MEAS_ERRORS: MeasErr[] = [
  { key: 'talk', label: 'Talking during the reading', lo: 4, hi: 19, note: 'Talking raised SBP 4 to 19 mmHg.' },
  { key: 'bladder', label: 'Full bladder', lo: 4.2, hi: 33, note: 'Bladder distension raised SBP 4.2 to 33 mmHg.' },
  { key: 'smallCuff', label: 'Cuff too small for the arm', lo: 2.1, hi: 11.2, note: 'Undercuffing raised SBP 2.1 to 11.2 mmHg.' },
  { key: 'armLow', label: 'Arm hanging below heart level', lo: 3.7, hi: 23, note: 'Arm below heart level raised SBP 3.7 to 23 mmHg.' },
  { key: 'armFree', label: 'Arm unsupported (held up)', lo: 4.9, hi: 4.9, note: 'One study: SBP 4.9 mmHg higher.' },
  { key: 'legs', label: 'Legs crossed at the knee', lo: 2.5, hi: 14.9, note: 'Crossed legs raised SBP 2.5 to 14.9 mmHg.' },
  { key: 'rest', label: 'No 3-5 min seated rest', lo: 4.2, hi: 11.6, note: 'Insufficient rest raised SBP 4.2 to 11.6 mmHg.' },
  { key: 'caffeine', label: 'Coffee within 30 min', lo: 3, hi: 14, note: 'Recent caffeine raised SBP 3 to 14 mmHg.' },
  { key: 'back', label: 'Back unsupported', lo: 5, hi: 15, note: 'AHA 2019 statement: SBP 5 to 15 mmHg higher.' },
];
export function measurementBias(on: Record<string, boolean>) {
  let lo = 0, hi = 0;
  for (const e of MEAS_ERRORS) if (on[e.key]) { lo += e.lo; hi += e.hi; }
  return { lo: r1(lo), hi: r1(hi) };
}
export function cuffFor(armCm: number): string {
  const a = fin(armCm);
  if (a < 22) return 'Below adult range: pediatric-size cuff';
  if (a <= 26) return 'Small adult (12 × 22 cm bladder)';
  if (a <= 34) return 'Adult (16 × 30 cm)';
  if (a <= 44) return 'Large adult (16 × 36 cm)';
  if (a <= 52) return 'Extra-large adult (16 × 42 cm)';
  return 'Above 52 cm: thigh cuff';
}

/* ───────────── Hypertensive emergency trajectory */
export type Emerg = 'none' | 'dissection' | 'acs' | 'edema' | 'ich' | 'stroke-lysis' | 'stroke-nolysis' | 'preeclampsia' | 'pheo' | 'encephalopathy' | 'aki';
export interface Milestone { t: number; sbp: number; label: string }
/** Target SBP path over 48 h (hours, mmHg) for a starting SBP. */
export function emergencyTargets(kind: Emerg, sbp0: number): Milestone[] {
  const s = clamp(sbp0, 120, 280);
  switch (kind) {
    case 'dissection':
      return [{ t: 0, sbp: s, label: 'Start' }, { t: 1, sbp: Math.min(s, 119), label: 'SBP <120 within 1 h (fast as tolerated)' }, { t: 48, sbp: Math.min(s, 115), label: 'Lowest BP that keeps perfusion' }];
    case 'acs':
    case 'edema':
      return [{ t: 0, sbp: s, label: 'Start' }, { t: 1, sbp: Math.min(s, 139), label: 'SBP <140 in hour 1' }, { t: 48, sbp: Math.min(s, 129), label: 'Then toward <130' }];
    case 'ich':
      return [{ t: 0, sbp: s, label: 'Start' }, { t: 1, sbp: Math.min(s, 139), label: 'SBP 130-139, not <130' }, { t: 48, sbp: Math.min(s, 135), label: 'Hold 130-139 for ≥7 days' }];
    case 'stroke-lysis':
      return [{ t: 0, sbp: s, label: 'Start' }, { t: 0.5, sbp: Math.min(s, 184), label: '<185/110 before lysis' }, { t: 24, sbp: Math.min(s, 179), label: '<180/105 for 24 h' }, { t: 48, sbp: Math.min(s, 179), label: 'Then individualize' }];
    case 'stroke-nolysis': {
      const t = s > 220 ? r1(s * 0.85) : s;
      return [{ t: 0, sbp: s, label: 'Start' }, { t: 24, sbp: t, label: s > 220 ? 'About 15% lower over 24 h' : 'Permissive: no lowering ≤220/120' }, { t: 48, sbp: t, label: 'Restart orals when stable' }];
    }
    case 'preeclampsia':
    case 'pheo':
      return [{ t: 0, sbp: s, label: 'Start' }, { t: 1, sbp: Math.min(s, 139), label: 'SBP <140 in hour 1' }, { t: 48, sbp: Math.min(s, 135), label: 'Maintain' }];
    default: {
      const h1 = Math.max(r1(s * 0.75), Math.min(s, 160));
      return [{ t: 0, sbp: s, label: 'Start' }, { t: 1, sbp: h1, label: 'Fall ≤25% in hour 1' }, { t: 6, sbp: Math.min(h1, 160), label: '160/100 by 2-6 h' }, { t: 48, sbp: Math.min(h1, 135), label: 'SBP 130-140 by 24-48 h' }];
    }
  }
}
/** Percent fall from a start value. */
export const pctDrop = (from: number, to: number) => (fin(from) > 0 ? r1(((fin(from) - fin(to)) / fin(from)) * 100) : 0);
/** Mean arterial pressure. */
export const map = (sbp: number, dbp: number) => r1((fin(sbp) + 2 * fin(dbp)) / 3);

/* ───────────── Primary aldosteronism ARR */
/** 1 ng/dL aldosterone = 27.7 pmol/L (Endocrine Society 2025: 10 ng/dL = 277 pmol/L). */
export const PMOL_PER_NGDL = 27.7;
export const aldoToNgdl = (v: number, unit: 'ngdl' | 'pmol') => r2(unit === 'pmol' ? fin(v) / PMOL_PER_NGDL : fin(v));
/** Renin as PRA (ng/mL/h); DRC (mU/L) divided by 8.2 (Endocrine Society 2025 pairs PRA ≤1 ng/mL/h with DRC ≤8.2 mU/L; assay-specific). */
export const reninToPra = (v: number, unit: 'pra' | 'drc', factor = 8.2) => r2(unit === 'drc' ? fin(v) / (factor > 0 ? factor : 8.2) : fin(v));
export function arr(aldoNgdl: number, pra: number) {
  const floored = fin(pra) < 0.1;
  const renin = Math.max(fin(pra), 0.1); // floor avoids division by zero and huge ratios from undetectable renin
  const ratio = r1(fin(aldoNgdl) / renin);
  const positive = ratio >= 30 && fin(aldoNgdl) >= 10 && fin(pra) < 1;
  return { ratio, positive, floored };
}

/* ───────────── ADD-RS (ACC/AHA 2022 Table 24; ADvISED 2018) */
export const ADD_GROUPS: { key: 'cond' | 'pain' | 'exam'; label: string; items: string[] }[] = [
  { key: 'cond', label: 'High-risk conditions', items: ['Marfan syndrome or other connective tissue disease', 'Family history of aortic disease', 'Known aortic valve disease', 'Recent aortic manipulation', 'Known thoracic aortic aneurysm'] },
  { key: 'pain', label: 'High-risk pain features (chest, back or abdomen)', items: ['Abrupt onset', 'Severe intensity', 'Ripping or tearing quality'] },
  { key: 'exam', label: 'High-risk examination features', items: ['Pulse deficit or systolic BP differential', 'Focal neurologic deficit (with pain)', 'New murmur of aortic regurgitation (with pain)', 'Hypotension or shock'] },
];
/** One point per category with at least one feature: 0-3. */
export function addRs(sel: Record<string, boolean>) {
  let score = 0;
  for (const g of ADD_GROUPS) if (g.items.some((_, i) => sel[`${g.key}${i}`])) score += 1;
  return score;
}
export function advised(score: number, ddimerNgml: number | null): { tone: 'ok' | 'warn' | 'stop'; title: string; body: string } {
  if (score >= 2) return { tone: 'stop', title: `ADD-RS ${score} (high risk): image now`, body: 'Go straight to CT angiography, or bedside TEE if too unstable to travel. D-dimer cannot rule out at this level.' };
  if (ddimerNgml === null) return { tone: 'warn', title: `ADD-RS ${score}: add a D-dimer`, body: 'With ADD-RS 0 or 1, a D-dimer below 500 ng/mL rules out acute aortic syndrome (ADvISED failure rate 0.3%).' };
  if (ddimerNgml < 500) return { tone: 'ok', title: `ADD-RS ${score} and D-dimer <500 ng/mL: AAS ruled out`, body: score === 0 ? 'ADvISED, ADD-RS 0: 1 missed AAS in 294 (failure 0.3%, efficiency 15.9%).' : 'ADvISED, ADD-RS ≤1: 3 missed AAS in 924 (failure 0.3%, efficiency 49.9%).' };
  return { tone: 'stop', title: `ADD-RS ${score} with D-dimer ≥500 ng/mL: CT angiography`, body: 'D-dimer is 96.7% sensitive but only 64% specific for AAS, so a positive result means image.' };
}

/* ───────────── Dissection classification (Stanford, DeBakey, SVS/STS zones 0-11) */
/** entry = zone of the primary tear (-1 unknown); prox/dist = extent of the flap. */
export function classifyDissection(entry: number, prox: number, dist: number) {
  const p = clamp(Math.min(prox, dist), 0, 11), d = clamp(Math.max(prox, dist), 0, 11);
  const e = entry < 0 ? -1 : clamp(entry, 0, 11);
  const ascending = p === 0;
  const stanford = ascending ? 'A' : 'B';
  let debakey: string;
  if (e === 0) debakey = d === 0 ? 'II' : 'I';
  else if (e < 0) debakey = ascending ? 'I or II (entry not seen)' : 'III (entry not seen)';
  else if (e >= 3) debakey = ascending ? 'III with retrograde extension (Stanford A)' : d <= 5 ? 'IIIa' : 'IIIb';
  else debakey = ascending ? 'Arch entry with retrograde extension (Stanford A)' : 'Arch entry: "non-A non-B" (ESVS 2019)';
  const svs = e < 0 ? (ascending ? `I${d} (indeterminate entry)` : `B${p},${d}`) : e === 0 ? `A${d}` : `B${p},${d}`;
  return { stanford, debakey, svs, ascending };
}

/* ───────────── Aneurysm growth and thresholds */
export type Aortopathy = 'tav' | 'bav' | 'marfan' | 'lds' | 'turner' | 'aaa-m' | 'aaa-f';
export interface Meas { year: number; cm: number }
/** Growth per year between the first and last measurement. */
export function growthRate(ms: Meas[]) {
  const s = ms.filter((m) => Number.isFinite(m.year) && Number.isFinite(m.cm)).sort((a, b) => a.year - b.year);
  if (s.length < 2) return 0;
  const dt = s[s.length - 1].year - s[0].year;
  return dt > 0 ? r2((s[s.length - 1].cm - s[0].cm) / dt) : 0;
}
/** Class 1 diameter threshold in cm (Turner uses ASI instead: returns 0). */
export const repairThreshold = (k: Aortopathy) => ({ tav: 5.5, bav: 5.5, marfan: 5.0, lds: 4.5, turner: 0, 'aaa-m': 5.5, 'aaa-f': 5.0 })[k];
/** Aortic size index, cm/m². */
export const asi = (cm: number, bsa: number) => (fin(bsa) > 0 ? r2(fin(cm) / fin(bsa)) : 0);

/* ───────────── Anti-impulse simulator (teaching model of direction and order, not pharmacokinetics) */
export interface ImpulseStep { t: number; hr: number; sbp: number }
export function antiImpulse(hr0: number, sbp0: number, bbAt: number, vdAt: number, minutes = 60): ImpulseStep[] {
  const H = clamp(hr0, 40, 180), S = clamp(sbp0, 80, 260);
  let hr = H, sbp = S;
  const out: ImpulseStep[] = [];
  for (let t = 0; t <= minutes; t += 1) {
    const bb = bbAt >= 0 && t >= bbAt;
    const vd = vdAt >= 0 && t >= vdAt;
    const hrGoal = (bb ? Math.min(H, 70) : H) + (vd && !bb ? 22 : 0); // vasodilator alone: reflex tachycardia
    let sbpGoal = S;
    if (bb) sbpGoal = S - 15;
    if (vd) sbpGoal = bb ? Math.min(S, 112) : S - 30;
    hr += (hrGoal - hr) * 0.12;
    sbp += (sbpGoal - sbp) * 0.1;
    out.push({ t, hr: r1(clamp(hr, 40, 200)), sbp: r1(clamp(sbp, 70, 260)) });
  }
  return out;
}

/* ───────────── ABI and TBI (2024 ACC/AHA PAD) */
export interface LegP { dp: number; pt: number }
export function abi(leftArm: number, rightArm: number, leg: LegP) {
  const arm = Math.max(fin(leftArm), fin(rightArm));
  const ankle = Math.max(fin(leg.dp), fin(leg.pt));
  return arm > 0 ? r2(ankle / arm) : 0;
}
export type AbiBand = 'abnormal' | 'borderline' | 'normal' | 'noncompressible';
export function abiBand(v: number): AbiBand {
  if (v > 1.4) return 'noncompressible';
  if (v >= 1.0) return 'normal';
  if (v >= 0.91) return 'borderline';
  return 'abnormal';
}
export function tbi(toe: number, leftArm: number, rightArm: number) {
  const arm = Math.max(fin(leftArm), fin(rightArm));
  return arm > 0 ? r2(fin(toe) / arm) : 0;
}

/* ───────────── WIfI (SVS 2014; Global Vascular Guidelines 2019 Table 3.5) */
/** STAGE[W][I][fI]. W0 I1 fI2 is absent from the GVG text table; filled as stage 3 (see notConfirmed). */
const WIFI: number[][][] = [
  [[1, 1, 2, 3], [1, 2, 3, 4], [2, 2, 3, 4], [2, 3, 3, 4]],
  [[1, 1, 2, 3], [1, 2, 3, 4], [2, 3, 4, 4], [3, 3, 4, 4]],
  [[2, 2, 3, 4], [3, 3, 4, 4], [3, 4, 4, 4], [4, 4, 4, 4]],
  [[3, 3, 4, 4], [4, 4, 4, 4], [4, 4, 4, 4], [4, 4, 4, 4]],
];
export const wifiStage = (w: number, i: number, f: number) => WIFI[clamp(Math.round(w), 0, 3)][clamp(Math.round(i), 0, 3)][clamp(Math.round(f), 0, 3)];
/** Weighted mean 1-year major amputation, % (GVG 2019 Table 1.2). */
export const WIFI_AMP: Record<number, number> = { 1: 3.2, 2: 7.0, 3: 8.7, 4: 23.3 };
/** Ischemia grade: toe pressure wins when available (GVG Table 3.3). */
export function wifiIschemia(abiV: number, toe: number, useToe: boolean) {
  if (useToe) return toe >= 60 ? 0 : toe >= 40 ? 1 : toe >= 30 ? 2 : 3;
  return abiV >= 0.8 ? 0 : abiV >= 0.6 ? 1 : abiV >= 0.4 ? 2 : 3;
}

/* ───────────── Self-tests (hand-worked) */
const legR = { dp: 110, pt: 100 };
const legL = { dp: 70, pt: 84 };
const tr = treatDecision({ sbp: 134, dbp: 82, cvd: false, diabetes: false, ckd: false, prevent10: 8.1 });
const tr2 = treatDecision({ sbp: 134, dbp: 82, cvd: false, diabetes: false, ckd: false, prevent10: 4 });
const meas: Meas[] = [{ year: 2022, cm: 4.6 }, { year: 2024, cm: 5.2 }];
const clsA = classifyDissection(0, 0, 9);
const clsB = classifyDissection(3, 3, 9);
const traj = emergencyTargets('none', 220);
const ar = arr(aldoToNgdl(554, 'pmol'), 0.4);

export const TESTS: SelfTest[] = [
  ['vascular: ABI right = 110/140 = 0.79', abi(140, 132, legR), 0.79, 0.005],
  ['vascular: ABI left = 84/140 = 0.60', abi(140, 132, legL), 0.6, 0.005],
  ['vascular: ABI 0.95 is borderline -> 1', abiBand(0.95) === 'borderline' ? 1 : 0, 1, 0],
  ['vascular: ABI 1.45 is noncompressible -> 1', abiBand(1.45) === 'noncompressible' ? 1 : 0, 1, 0],
  ['vascular: TBI = 63/140 = 0.45', tbi(63, 140, 128), 0.45, 0.005],
  ['vascular: ADD-RS Marfan + tearing pain + pulse deficit = 3', addRs({ cond0: true, pain2: true, exam0: true }), 3, 0],
  ['vascular: ADD-RS two pain features = 1', addRs({ pain0: true, pain1: true }), 1, 0],
  ['vascular: growth 4.6 -> 5.2 cm over 2 y = 0.30 cm/y', growthRate(meas), 0.3, 0.001],
  ['vascular: 25% fall from SBP 220 = 165 at 1 h', traj[1].sbp, 165, 0.1],
  ['vascular: percent drop 200 -> 150 = 25%', pctDrop(200, 150), 25, 0.01],
  ['vascular: MAP 180/110 = 133.3', map(180, 110), 133.3, 0.05],
  ['vascular: aldosterone 554 pmol/L = 20 ng/dL', aldoToNgdl(554, 'pmol'), 20, 0.01],
  ['vascular: ARR 20 ng/dL / PRA 0.4 = 50', ar.ratio, 50, 0.1],
  ['vascular: ARR 50 with aldosterone 20 is screen-positive -> 1', ar.positive ? 1 : 0, 1, 0],
  ['vascular: stage 1 + PREVENT 8.1% starts now -> 1', tr.start === 'now' ? 1 : 0, 1, 0],
  ['vascular: stage 1 + PREVENT 4% lifestyle first -> 1', tr2.start === 'after-lifestyle' ? 1 : 0, 1, 0],
  ['vascular: WIfI W1 I2 fI1 = stage 3', wifiStage(1, 2, 1), 3, 0],
  ['vascular: WIfI W2 I3 fI0 = stage 4', wifiStage(2, 3, 0), 4, 0],
  ['vascular: entry zone 0 to zone 9 is DeBakey I -> 1', clsA.debakey === 'I' ? 1 : 0, 1, 0],
  ['vascular: entry zone 3 to zone 9 is Stanford B -> 1', clsB.stanford === 'B' ? 1 : 0, 1, 0],
  ['vascular: Turner ASI 3.0 cm / 1.2 m2 = 2.5', asi(3.0, 1.2), 2.5, 0.001],
];
