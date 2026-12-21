import type { SelfTest } from './types';

/* Domain `coronary`: pure math for chest pain, ACS and prevention tools.
   Every threshold is logged in /mnt/project-files/cardio-work/verified-coronary.md. */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));
const round = (v: number, dp = 1) => Math.round(fin(v) * 10 ** dp) / 10 ** dp;

/* ───────────────────────── hs-cTn ESC 0/1 h and 0/2 h algorithms (ng/L) */

export type AssayId = 'elecsys' | 'architect' | 'atellica' | 'access';
export type AlgoMode = '1h' | '2h';
export interface Cutoffs { veryLow: number; low: number; noDelta: number; high: number; delta: number }
export interface Assay { id: AssayId; name: string; maker: string; analyte: 'cTnT' | 'cTnI'; c1h: Cutoffs; c2h: Cutoffs }

/** ESC cut-offs (ESC 2023 supplementary table; read in Rubini Gimenez et al. Rev Esp Cardiol 2023 Table 1 and Restan 2025). */
export const ASSAYS: Assay[] = [
  { id: 'elecsys', name: 'hs-cTnT Elecsys', maker: 'Roche', analyte: 'cTnT', c1h: { veryLow: 5, low: 12, noDelta: 3, high: 52, delta: 5 }, c2h: { veryLow: 5, low: 14, noDelta: 4, high: 52, delta: 10 } },
  { id: 'architect', name: 'hs-cTnI Architect', maker: 'Abbott', analyte: 'cTnI', c1h: { veryLow: 4, low: 5, noDelta: 2, high: 64, delta: 6 }, c2h: { veryLow: 4, low: 6, noDelta: 2, high: 64, delta: 15 } },
  { id: 'atellica', name: 'hs-cTnI Centaur / Atellica', maker: 'Siemens', analyte: 'cTnI', c1h: { veryLow: 3, low: 6, noDelta: 3, high: 120, delta: 12 }, c2h: { veryLow: 3, low: 8, noDelta: 7, high: 120, delta: 20 } },
  { id: 'access', name: 'hs-cTnI Access', maker: 'Beckman Coulter', analyte: 'cTnI', c1h: { veryLow: 4, low: 5, noDelta: 4, high: 50, delta: 15 }, c2h: { veryLow: 4, low: 5, noDelta: 5, high: 50, delta: 20 } },
];
export const assayById = (id: AssayId) => ASSAYS.find((a) => a.id === id) ?? ASSAYS[0];

export type Zone = 'rule-out' | 'observe' | 'rule-in';
export interface AlgoResult { zone: Zone; delta: number; rule: string; usedSecond: boolean }

/**
 * ESC 0/1 h or 0/2 h triage. Rule-out: 0 h < very low (only if chest pain began > 3 h before) or 0 h < low with
 * absolute change < "no change" cut-off. Rule-in: 0 h >= high or absolute change >= delta cut-off. Otherwise observe.
 */
export function escAlgorithm(assay: Assay, mode: AlgoMode, c0: number, c1: number, onsetHours: number): AlgoResult {
  const c = mode === '1h' ? assay.c1h : assay.c2h;
  const a = Math.max(0, fin(c0));
  const b = Math.max(0, fin(c1));
  const d = Math.abs(b - a);
  const lbl = mode === '1h' ? '1 h' : '2 h';
  if (a >= c.high) return { zone: 'rule-in', delta: d, rule: `0 h value ${round(a)} ≥ ${c.high} ng/L (high cut-off)`, usedSecond: false };
  if (a < c.veryLow && onsetHours > 3) return { zone: 'rule-out', delta: d, rule: `0 h value ${round(a)} < ${c.veryLow} ng/L (very low) and chest pain began more than 3 h ago`, usedSecond: false };
  if (d >= c.delta) return { zone: 'rule-in', delta: d, rule: `0-${lbl} change ${round(d)} ≥ ${c.delta} ng/L`, usedSecond: true };
  if (a < c.low && d < c.noDelta) return { zone: 'rule-out', delta: d, rule: `0 h ${round(a)} < ${c.low} ng/L and 0-${lbl} change ${round(d)} < ${c.noDelta} ng/L`, usedSecond: true };
  return { zone: 'observe', delta: d, rule: `Neither rule-out nor rule-in criteria met (0 h ${round(a)} ng/L, change ${round(d)} ng/L)`, usedSecond: true };
}

/**
 * Schematic hs-cTn concentration after MI onset (hours): baseline plus a rise over the first hours and slow
 * clearance over days. Shape only, for teaching timing; not a validated kinetic model.
 */
export function troponinCurve(tHours: number, peak: number, baseline = 3): number {
  const t = fin(tHours);
  if (t <= 0) return baseline;
  const rise = 1 - Math.exp(-t / 4);
  const fall = Math.exp(-Math.max(0, t - 18) / 60);
  return baseline + Math.max(0, peak) * rise * rise * fall;
}

/* ───────────────────────── HEART score (Six 2008; Backus 2013) */

export interface HeartInput { history: number; ecg: number; age: number; risk: number; troponin: number }
export const heartAgePoints = (age: number) => (age >= 65 ? 2 : age >= 45 ? 1 : 0);
export function heartTotal(h: HeartInput) {
  return [h.history, h.ecg, h.age, h.risk, h.troponin].reduce((s, v) => s + clamp(Math.round(v), 0, 2), 0);
}
/** Six-week MACE in the prospective validation (Backus 2013, n = 2440) and the derivation endpoint rate (Six 2008). */
export function heartBand(total: number): { band: 'low' | 'moderate' | 'high'; mace: number; derivation: number } {
  if (total <= 3) return { band: 'low', mace: 1.7, derivation: 2.5 };
  if (total <= 6) return { band: 'moderate', mace: 16.6, derivation: 20.3 };
  return { band: 'high', mace: 50.1, derivation: 72.7 };
}

/* ───────────────────────── GRACE admission points (table read in a review; see verified file rows 37-38) */

export interface GraceInput { age: number; hr: number; sbp: number; creat: number; killip: 1 | 2 | 3 | 4; arrest: boolean; st: boolean; markers: boolean }
const band = (v: number, cuts: number[], pts: number[]) => { let i = 0; while (i < cuts.length && v >= cuts[i]) i++; return pts[i]; };
/** creat in µmol/L. */
export function gracePoints(g: GraceInput) {
  const items = {
    age: band(fin(g.age), [40, 50, 60, 70, 80], [0, 18, 36, 55, 73, 91]),
    hr: band(fin(g.hr), [70, 90, 110, 150, 200], [0, 7, 13, 23, 36, 46]),
    sbp: band(fin(g.sbp), [80, 100, 120, 140, 160, 200], [63, 58, 47, 37, 26, 11, 0]),
    creat: band(fin(g.creat), [35, 71, 106, 141, 177, 354], [2, 5, 8, 11, 14, 23, 31]),
    killip: [0, 21, 43, 64][clamp(g.killip, 1, 4) - 1],
    arrest: g.arrest ? 43 : 0,
    st: g.st ? 30 : 0,
    markers: g.markers ? 15 : 0,
  };
  const total = Object.values(items).reduce((s, v) => s + v, 0);
  return { items, total };
}
export const mgdlToUmol = (mg: number) => fin(mg) * 88.4;

/* ───────────────────────── renal function and dosing */

/** Cockcroft-Gault creatinine clearance (mL/min), actual body weight. */
export function cockcroftGault(age: number, weightKg: number, creatMgDl: number, female: boolean) {
  const cr = Math.max(0.2, fin(creatMgDl, 1));
  const v = ((140 - clamp(age, 18, 110)) * clamp(weightKg, 20, 300)) / (72 * cr);
  return Math.max(0, v * (female ? 0.85 : 1));
}

/** Enoxaparin per FDA label (DailyMed Lovenox), for NSTE-ACS or STEMI. */
export function enoxaparin(kind: 'nste' | 'stemi', age: number, weightKg: number, crcl: number) {
  const w = clamp(weightKg, 20, 300);
  const severeRenal = crcl < 30;
  if (kind === 'nste') {
    return severeRenal
      ? { bolus: 0, dose: round(w, 0), freq: 'once daily', note: 'CrCl < 30 mL/min: 1 mg/kg SC once daily' }
      : { bolus: 0, dose: round(w, 0), freq: 'every 12 h', note: '1 mg/kg SC every 12 h' };
  }
  if (age >= 75) {
    return severeRenal
      ? { bolus: 0, dose: round(w, 0), freq: 'once daily', note: 'Age ≥ 75 y and CrCl < 30 mL/min: no bolus, 1 mg/kg SC once daily' }
      : { bolus: 0, dose: round(Math.min(0.75 * w, 75), 0), freq: 'every 12 h', note: 'Age ≥ 75 y: no IV bolus; 0.75 mg/kg SC every 12 h (max 75 mg for the first 2 doses)' };
  }
  return severeRenal
    ? { bolus: 30, dose: round(w, 0), freq: 'once daily', note: 'CrCl < 30 mL/min: 30 mg IV bolus + 1 mg/kg SC, then 1 mg/kg SC once daily' }
    : { bolus: 30, dose: round(Math.min(w, 100), 0), freq: 'every 12 h', note: '30 mg IV bolus + 1 mg/kg SC, then 1 mg/kg SC every 12 h (max 100 mg for the first 2 doses)' };
}

/* ───────────────────────── antithrombotic plan builder */

export interface AtInput { age: number; weight: number; priorStrokeTia: boolean; priorIch: boolean; hbr: boolean; oac: boolean; cabgLikely: boolean; pci: boolean; activeBleed: boolean }
export interface AtItem { label: string; dose: string; why: string; tone: 'ok' | 'warn' | 'stop' | 'info' }
export type P2y12 = 'ticagrelor' | 'prasugrel' | 'clopidogrel' | 'defer';
export function antithromboticPlan(p: AtInput): { items: AtItem[]; p2y12: P2y12 } {
  const items: AtItem[] = [];
  if (p.activeBleed) {
    items.push({ label: 'Active bleeding', dose: 'Hold antiplatelets and anticoagulants', why: 'Active pathological bleeding contraindicates ticagrelor and prasugrel; control the bleed first.', tone: 'stop' });
    return { items, p2y12: 'defer' };
  }
  items.push({ label: 'Aspirin', dose: '162-325 mg chewed once, then 75-100 mg daily', why: p.oac ? 'With an oral anticoagulant, stop aspirin 1-4 weeks after PCI and continue the P2Y12 inhibitor (Class 1).' : 'Continue unless a single-antiplatelet strategy replaces it. Keep the dose at or below 100 mg/day with ticagrelor.', tone: 'ok' });
  let p2y12: P2y12 = 'ticagrelor';
  if (p.cabgLikely) {
    p2y12 = 'defer';
    items.push({ label: 'P2Y12 inhibitor', dose: 'Defer until the anatomy is known', why: 'Likely urgent CABG: do not start prasugrel; ticagrelor needs a 5-day stop and prasugrel 7 days before surgery.', tone: 'warn' });
  } else if (p.oac) {
    p2y12 = 'clopidogrel';
    items.push({ label: 'Clopidogrel', dose: '300-600 mg load, then 75 mg daily', why: 'Long-term oral anticoagulation: clopidogrel is the preferred P2Y12 partner; limit triple therapy to 1-4 weeks.', tone: 'ok' });
  } else if (p.priorIch) {
    p2y12 = 'clopidogrel';
    items.push({ label: 'Clopidogrel', dose: '300-600 mg load, then 75 mg daily', why: 'Prior intracranial hemorrhage contraindicates ticagrelor, and prasugrel is contraindicated after any stroke.', tone: 'warn' });
  } else {
    const prasugrelOk = p.pci && !p.priorStrokeTia && p.age < 75;
    items.push({ label: 'Ticagrelor', dose: '180 mg load, then 90 mg twice daily (60 mg twice daily after 1 year)', why: 'Preferred potent P2Y12 inhibitor; usable before angiography. Dyspnea in about 14%.', tone: 'ok' });
    if (prasugrelOk) {
      items.push({ label: 'or Prasugrel (PCI only)', dose: p.weight < 60 ? '60 mg load, then consider 5 mg daily (weight < 60 kg)' : '60 mg load, then 10 mg daily', why: 'Equal alternative once the anatomy is known and PCI is planned.', tone: 'info' });
    } else {
      const reasons = [p.priorStrokeTia && 'prior stroke or TIA (contraindicated)', p.age >= 75 && 'age ≥ 75 y (generally not recommended)', !p.pci && 'no PCI planned'].filter(Boolean).join(', ');
      items.push({ label: 'Prasugrel', dose: 'Avoid', why: `Not suitable: ${reasons}.`, tone: 'stop' });
    }
  }
  if (p2y12 !== 'defer') {
    items.push(p.hbr
      ? { label: 'Duration (high bleeding risk)', dose: 'Shorten DAPT and add a PPI', why: 'High bleeding risk: single antiplatelet therapy after 1 month may be reasonable (2b).', tone: 'warn' }
      : { label: 'Duration', dose: 'DAPT for at least 12 months by default', why: p2y12 === 'ticagrelor' ? 'To cut bleeding: after at least 1 month of DAPT, switch to ticagrelor monotherapy (Class 1 in 2025).' : 'De-escalation to a less potent P2Y12 inhibitor after 1 month may be reasonable (2b).', tone: 'ok' });
  }
  return { items, p2y12 };
}

/* ───────────────────────── STEMI reperfusion clock */

export interface StemiInput { onsetToFmc: number; pciCapable: boolean; transferMin: number; doorInDoorOut: number; lyticContra: boolean; shock: boolean }
export type Strategy = 'primary-pci' | 'lysis' | 'transfer-pci' | 'late';
export function stemiDecision(s: StemiInput): { fmcToDevice: number; target: number; strategy: Strategy; why: string } {
  const fmcToDevice = s.pciCapable ? clamp(s.transferMin, 0, 600) : clamp(s.doorInDoorOut, 0, 300) + clamp(s.transferMin, 0, 600);
  const target = s.pciCapable ? 90 : 120;
  const late = s.onsetToFmc > 12 * 60;
  if (s.shock) return { fmcToDevice, target, strategy: s.pciCapable ? 'primary-pci' : 'transfer-pci', why: 'Cardiogenic shock: emergency angiography and culprit-vessel PCI whatever the delay; move the patient to a PCI center with shock expertise.' };
  if (late) return { fmcToDevice, target, strategy: 'late', why: 'More than 12 h since onset and no shock: fibrinolysis is not given; angiography depends on ongoing ischemia, instability or arrhythmia.' };
  if (fmcToDevice <= target) return { fmcToDevice, target, strategy: s.pciCapable ? 'primary-pci' : 'transfer-pci', why: `Anticipated first-medical-contact-to-device time of ${fmcToDevice} min meets the ${target}-min goal: primary PCI.` };
  if (s.lyticContra) return { fmcToDevice, target, strategy: 'transfer-pci', why: `PCI delay of ${fmcToDevice} min exceeds ${target} min, but fibrinolysis is contraindicated: transfer for primary PCI anyway.` };
  return { fmcToDevice, target, strategy: 'lysis', why: `Anticipated delay of ${fmcToDevice} min exceeds ${target} min: give fibrinolysis now (door-to-needle within 30 min), then transfer for angiography 2-24 h after successful lysis, or rescue PCI if it fails.` };
}

/* ───────────────────────── PREVENT 10-year base equations (Khan 2024) */

export interface PreventInput { female: boolean; age: number; tc: number; hdl: number; sbp: number; bpTx: boolean; statin: boolean; dm: boolean; smoker: boolean; egfr: number; bmi: number }
export type PreventOutcome = 'cvd' | 'ascvd' | 'hf';
// order: const, age, nonHDL, HDL, sbp<110, sbp>=110, dm, smoke, egfr<60, egfr>=60, bptx, statin, bptx*sbp, statin*nonHDL, age*nonHDL, age*HDL, age*sbp, age*dm, age*smoke, age*egfr
const PC: Record<'f_cvd' | 'm_cvd' | 'f_ascvd' | 'm_ascvd', number[]> = {
  f_cvd: [-3.307728, 0.7939329, 0.0305239, -0.1606857, -0.2394003, 0.360078, 0.8667604, 0.5360739, 0.6045917, 0.0433769, 0.3151672, -0.1477655, -0.0663612, 0.1197879, -0.0819715, 0.0306769, -0.0946348, -0.27057, -0.078715, -0.1637806],
  m_cvd: [-3.031168, 0.7688528, 0.0736174, -0.0954431, -0.4347345, 0.3362658, 0.7692857, 0.4386871, 0.5378979, 0.0164827, 0.288879, -0.1337349, -0.0475924, 0.150273, -0.0517874, 0.0191169, -0.1049477, -0.2251948, -0.0895067, -0.1543702],
  f_ascvd: [-3.819975, 0.719883, 0.1176967, -0.151185, -0.0835358, 0.3592852, 0.8348585, 0.4831078, 0.4864619, 0.0397779, 0.2265309, -0.0592374, -0.0395762, 0.0844423, -0.0567839, 0.0325692, -0.1035985, -0.2417542, -0.0791142, -0.1671492],
  m_ascvd: [-3.500655, 0.7099847, 0.1658663, -0.1144285, -0.2837212, 0.3239977, 0.7189597, 0.3956973, 0.3690075, 0.0203619, 0.2036522, -0.0865581, -0.0322916, 0.114563, -0.0300005, 0.0232747, -0.0927024, -0.2018525, -0.0970527, -0.1217081],
};
// order: const, age, sbp<110, sbp>=110, dm, smoke, bmi<30, bmi>=30, egfr<60, egfr>=60, bptx, bptx*sbp, age*sbp, age*dm, age*smoke, age*bmi, age*egfr
// Female HF reproduces the paper's worked examples; male HF coefficients are not confirmed (verified file row 28).
const HFC: Record<'f' | 'm', number[]> = {
  f: [-4.310409, 0.8998235, -0.4559771, 0.3576505, 1.038346, 0.583916, -0.0072294, 0.2997706, 0.7451638, 0.0557087, 0.3534442, -0.0981511, -0.0946663, -0.3581041, -0.1159453, -0.003878, -0.1884289],
  m: [-3.946391, 0.8972642, -0.6811466, 0.3634461, 0.923776, 0.5023736, -0.0485841, 0.3726929, 0.6926917, 0.0251827, 0.2980922, -0.0497731, -0.1289201, -0.3040924, -0.1401688, -0.0182831, -0.1713885],
};

export interface Term { label: string; logit: number }
/** 10-year risk (%) and the log-odds contribution of each input group. Inputs are clamped to the model's ranges. */
export function prevent10(p: PreventInput, outcome: PreventOutcome): { risk: number; terms: Term[] } {
  const age = clamp(p.age, 30, 79);
  const tc = clamp(p.tc, 130, 320);
  const hdl = clamp(p.hdl, 20, 100);
  const sbp = clamp(p.sbp, 90, 200);
  const egfr = clamp(p.egfr, 15, 140);
  const bmi = clamp(p.bmi, 18.5, 39.9);
  const a = (age - 55) / 10;
  const nh = (tc - hdl) * 0.02586 - 3.5;
  const h = (hdl * 0.02586 - 1.3) / 0.3;
  const s1 = (Math.min(sbp, 110) - 110) / 20;
  const s2 = (Math.max(sbp, 110) - 130) / 20;
  const b1 = (Math.min(bmi, 30) - 25) / 5;
  const b2 = (Math.max(bmi, 30) - 30) / 5;
  const e1 = (Math.min(egfr, 60) - 60) / -15;
  const e2 = (Math.max(egfr, 60) - 90) / -15;
  const dm = p.dm ? 1 : 0, sm = p.smoker ? 1 : 0, bt = p.bpTx ? 1 : 0, st = p.statin ? 1 : 0;
  let terms: Term[];
  if (outcome === 'hf') {
    const c = HFC[p.female ? 'f' : 'm'];
    terms = [
      { label: 'Baseline (intercept)', logit: c[0] },
      { label: 'Age', logit: c[1] * a },
      { label: 'Systolic BP and its treatment', logit: c[2] * s1 + c[3] * s2 + c[10] * bt + c[11] * bt * s2 + c[12] * a * s2 },
      { label: 'Diabetes', logit: c[4] * dm + c[13] * a * dm },
      { label: 'Current smoking', logit: c[5] * sm + c[14] * a * sm },
      { label: 'BMI', logit: c[6] * b1 + c[7] * b2 + c[15] * a * b2 },
      { label: 'eGFR', logit: c[8] * e1 + c[9] * e2 + c[16] * a * e1 },
    ];
  } else {
    const c = PC[`${p.female ? 'f' : 'm'}_${outcome}` as keyof typeof PC];
    terms = [
      { label: 'Baseline (intercept)', logit: c[0] },
      { label: 'Age', logit: c[1] * a },
      { label: 'Non-HDL cholesterol and statin', logit: c[2] * nh + c[11] * st + c[13] * st * nh + c[14] * a * nh },
      { label: 'HDL cholesterol', logit: c[3] * h + c[15] * a * h },
      { label: 'Systolic BP and its treatment', logit: c[4] * s1 + c[5] * s2 + c[10] * bt + c[12] * bt * s2 + c[16] * a * s2 },
      { label: 'Diabetes', logit: c[6] * dm + c[17] * a * dm },
      { label: 'Current smoking', logit: c[7] * sm + c[18] * a * sm },
      { label: 'eGFR', logit: c[8] * e1 + c[9] * e2 + c[19] * a * e1 },
    ];
  }
  const x = terms.reduce((s, t) => s + t.logit, 0);
  return { risk: (100 * Math.exp(x)) / (1 + Math.exp(x)), terms };
}

/** 2026 ACC/AHA 10-year PREVENT-ASCVD categories. */
export function preventCategory(ascvd: number): { label: string; tone: 'ok' | 'info' | 'warn' | 'stop'; plan: string } {
  if (ascvd < 3) return { label: 'Low (< 3%)', tone: 'ok', plan: 'Lifestyle. A moderate-intensity statin may be considered if LDL-C is 160-189 mg/dL or the 30-year risk is ≥ 10%.' };
  if (ascvd < 5) return { label: 'Borderline (3 to < 5%)', tone: 'info', plan: 'Weigh risk enhancers; if treating, a moderate-intensity statin with LDL-C goal < 100 mg/dL.' };
  if (ascvd < 10) return { label: 'Intermediate (5 to < 10%)', tone: 'warn', plan: 'Moderate- to high-intensity statin, LDL-C goal < 100 mg/dL; CAC can reclassify when the decision is uncertain.' };
  return { label: 'High (≥ 10%)', tone: 'stop', plan: 'High-intensity statin, LDL-C goal < 70 mg/dL (non-HDL-C < 100 mg/dL); add ezetimibe if not at goal.' };
}

/* ───────────────────────── LDL-C lowering arithmetic */

export const LDL_STEPS = {
  moderate: { label: 'Moderate-intensity statin', pct: 30, range: '30-49%' },
  high: { label: 'High-intensity statin', pct: 50, range: '≥ 50%' },
  ezetimibe: { label: 'Ezetimibe 10 mg', pct: 23, range: 'about 23% (IMPROVE-IT)' },
  pcsk9: { label: 'PCSK9 antibody', pct: 59, range: 'about 59% (FOURIER)' },
  inclisiran: { label: 'Inclisiran', pct: 50, range: 'about 50% (ORION-10/11)' },
  bempedoic: { label: 'Bempedoic acid', pct: 21, range: 'about 21% (CLEAR Outcomes)' },
} as const;
export type LdlStep = keyof typeof LDL_STEPS;
/** Apply successive proportional reductions to an LDL-C. */
export function applyLdlSteps(ldl: number, steps: LdlStep[]): number[] {
  const out: number[] = [];
  let v = Math.max(0, fin(ldl));
  for (const s of steps) { v = v * (1 - LDL_STEPS[s].pct / 100); out.push(v); }
  return out;
}
/** Percent further lowering needed to reach a goal. */
export const neededPct = (current: number, goal: number) => (current > goal && current > 0 ? (100 * (current - goal)) / current : 0);

/* ───────────────────────── Dutch Lipid Clinic Network score (Nordestgaard 2013 Table 1) */

export interface DlcnInput { family: 0 | 1 | 2; clinical: 0 | 1 | 2; exam: 0 | 4 | 6; ldlMgDl: number; mutation: boolean }
export const dlcnLdlPoints = (mg: number) => (mg > 325 ? 8 : mg >= 251 ? 5 : mg >= 191 ? 3 : mg >= 155 ? 1 : 0);
export function dlcn(d: DlcnInput) {
  const total = d.family + d.clinical + d.exam + dlcnLdlPoints(fin(d.ldlMgDl)) + (d.mutation ? 8 : 0);
  const label = total > 8 ? 'Definite FH' : total >= 6 ? 'Probable FH' : total >= 3 ? 'Possible FH' : 'Unlikely FH';
  return { total, label };
}

/* ───────────────────────── self-tests (hand-worked) */

const ex: PreventInput = { female: true, age: 50, tc: 240, hdl: 55, sbp: 160, bpTx: true, statin: false, dm: false, smoker: false, egfr: 90, bmi: 35 };
const zoneNum = (z: Zone) => (z === 'rule-out' ? 0 : z === 'observe' ? 1 : 2);

export const TESTS: SelfTest[] = [
  // HEART: highly suspicious history 2, ST depression 2, age 67 -> 2, 1-2 risk factors -> 1, troponin normal 0 = 7
  ['HEART total 2+2+2+1+0', heartTotal({ history: 2, ecg: 2, age: heartAgePoints(67), risk: 1, troponin: 0 }), 7, 0],
  // GRACE: age 72 (73) + HR 95 (13) + SBP 105 (47) + creat 1.3 mg/dL = 114.9 umol/L (11) + Killip II (21) + ST (30) + markers (15) = 210
  ['GRACE points sum', gracePoints({ age: 72, hr: 95, sbp: 105, creat: mgdlToUmol(1.3), killip: 2, arrest: false, st: true, markers: true }).total, 210, 0],
  // PREVENT paper worked example (Khan 2024): 10-y CVD 5.4%, ASCVD 3.6%, HF 2.5%; smoker CVD 9.3%
  ['PREVENT example 10-y CVD', prevent10(ex, 'cvd').risk, 5.4, 0.06],
  ['PREVENT example 10-y ASCVD', prevent10(ex, 'ascvd').risk, 3.6, 0.06],
  ['PREVENT example 10-y HF', prevent10(ex, 'hf').risk, 2.5, 0.06],
  ['PREVENT example smoker 10-y CVD', prevent10({ ...ex, smoker: true }, 'cvd').risk, 9.3, 0.06],
  // Cockcroft-Gault: (140-80) x 60 / (72 x 1.2) = 41.67; woman x 0.85 = 35.42
  ['Cockcroft-Gault woman 80 y 60 kg Cr 1.2', cockcroftGault(80, 60, 1.2, true), 35.42, 0.05],
  // LDL 190 -> high-intensity (x 0.50) = 95 -> ezetimibe (x 0.77) = 73.15
  ['LDL 190 after high statin + ezetimibe', applyLdlSteps(190, ['high', 'ezetimibe'])[1], 73.15, 0.01],
  // Dutch: family 2 + clinical 2 + xanthoma 6 + LDL 260 mg/dL (5) = 15 -> definite
  ['Dutch Lipid Clinic score', dlcn({ family: 2, clinical: 2, exam: 6, ldlMgDl: 260, mutation: false }).total, 15, 0],
  // ESC 0/1 h Elecsys: 10 -> 11 rule-out (0); 30 -> 36 rule-in by delta (2); 20 -> 22 observe (1)
  ['ESC 0/1 h Elecsys 10 -> 11 rule-out', zoneNum(escAlgorithm(ASSAYS[0], '1h', 10, 11, 5).zone), 0, 0],
  ['ESC 0/1 h Elecsys 30 -> 36 rule-in', zoneNum(escAlgorithm(ASSAYS[0], '1h', 30, 36, 5).zone), 2, 0],
  ['ESC 0/1 h Elecsys 20 -> 22 observe', zoneNum(escAlgorithm(ASSAYS[0], '1h', 20, 22, 5).zone), 1, 0],
  // Enoxaparin STEMI age 80, 70 kg, CrCl 50: 0.75 x 70 = 52.5 -> 53 mg every 12 h
  ['Enoxaparin STEMI age >= 75 dose', enoxaparin('stemi', 80, 70, 50).dose, 53, 0],
];
