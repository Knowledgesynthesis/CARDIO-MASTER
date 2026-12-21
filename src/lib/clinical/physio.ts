import type { SelfTest } from './types';

/* Domain physio: pure math for the Wiggers diagram, PV loop, PAC trace, Guyton curves, JVP and phonocardiogram.
   No React. Every generator is deterministic for given inputs (seeded noise only). */

export const clampN = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
const safeDiv = (a: number, b: number) => (Math.abs(b) > 1e-9 && Number.isFinite(a) ? a / b : 0);
const g = (x: number, mu: number, s: number) => Math.exp(-((x - mu) ** 2) / (2 * s * s));

/* ─────────────────────────── bedside formulas */

/** Stroke volume (mL) from end-diastolic and end-systolic volumes. */
export const strokeVolume = (edv: number, esv: number) => Math.max(0, edv - esv);
/** Ejection fraction (%) */
export const ejectionFraction = (edv: number, esv: number) => (edv > 0 ? (strokeVolume(edv, esv) / edv) * 100 : 0);
/** Cardiac output (L/min) = HR × SV */
export const cardiacOutput = (hr: number, svMl: number) => (hr * svMl) / 1000;
/** MAP by the one-third rule (mmHg) */
export const mapThird = (sbp: number, dbp: number) => dbp + (sbp - dbp) / 3;
/** Heart-rate-corrected MAP (Razminia 2004): DBP + [0.33 + 0.0012·HR]·PP */
export const mapHr = (sbp: number, dbp: number, hr: number) => dbp + (0.33 + 0.0012 * hr) * (sbp - dbp);
/** Effective arterial elastance (mmHg/mL) = end-systolic pressure / SV; ESP ≈ 0.9 × SBP when not measured */
export const ea = (esp: number, sv: number) => safeDiv(esp, sv);
/** Vascular resistance in Wood units (mmHg·min/L) */
export const resistanceWU = (pIn: number, pOut: number, flowLmin: number) => safeDiv(pIn - pOut, flowLmin);
/** Wood units to dyn·s·cm⁻⁵ */
export const wuToDyn = (wu: number) => wu * 80;
/** O2 content (mL O2/dL) = 1.34·Hb·Sat + 0.003·PO2 (Hb g/dL, sat as fraction, PO2 mmHg) */
export const o2Content = (hb: number, sat: number, po2: number) => 1.34 * hb * sat + 0.003 * po2;
/** Fick cardiac output (L/min) = VO2 (mL/min) / [(CaO2 − CvO2) mL/dL × 10] */
export const fickCO = (vo2: number, caO2: number, cvO2: number) => safeDiv(vo2, (caO2 - cvO2) * 10);
/** O2 delivery (mL/min) = CaO2 (mL/dL) × CO (L/min) × 10 */
export const do2 = (caO2: number, co: number) => caO2 * co * 10;
/** Poiseuille: resistance ratio when radius changes by factor f (R ∝ 1/r⁴) */
export const poiseuilleRatio = (radiusFactor: number) => safeDiv(1, radiusFactor ** 4);
/** Laplace wall stress (relative units): P·r / (2h) */
export const wallStress = (p: number, r: number, h: number) => safeDiv(p * r, 2 * h);
/** Mosteller body surface area (m²) */
export const bsa = (heightCm: number, weightKg: number) => Math.sqrt(Math.max(0, heightCm * weightKg) / 3600);

/* ─────────────────────────── time-varying elastance model of the left heart */

export interface ModelIn {
  hr: number; // beats/min
  ees: number; // LV end-systolic elastance, mmHg/mL
  v0: number; // ESPVR volume intercept, mL
  edpA: number; // EDPVR scale, mmHg
  edpK: number; // EDPVR stiffness, 1/mL
  ppv: number; // pulmonary venous (filling) pressure, mmHg
  rSys: number; // systemic resistance, mmHg·s/mL
  cArt: number; // arterial compliance, mL/mmHg
  ava: number; // aortic valve area, cm²
  mva: number; // mitral valve area, cm²
  mrEro: number; // mitral regurgitant orifice, cm² (0 = none)
  arEro: number; // aortic regurgitant orifice, cm² (0 = none)
  laStiff: number; // LA passive elastance, mmHg/mL
  atrialKick: boolean; // false in AF
}

export const NORMAL: ModelIn = {
  hr: 70, ees: 2.3, v0: 10, edpA: 0.45, edpK: 0.025, ppv: 10, rSys: 1.0, cArt: 1.6,
  ava: 4, mva: 4.5, mrEro: 0, arEro: 0, laStiff: 0.13, atrialKick: true,
};

export interface ModelEvents { mvClose: number; avOpen: number; avClose: number; mvOpen: number; atrialStart: number; tPeakAo: number; rfEnd: number }
export interface ModelOut {
  t: number[]; plv: number[]; pao: number[]; pla: number[]; vlv: number[]; qmv: number[]; qav: number[]; eAct: number[]; aAct: number[];
  T: number; dt: number; events: ModelEvents;
  edv: number; esv: number; sv: number; fwdSv: number; ef: number; co: number;
  sbp: number; dbp: number; map: number; esp: number; esv0: number; lvedp: number; lvsp: number;
  laMean: number; laA: number; laV: number; meanGrad: number; peakGrad: number;
  sw: number; eaVal: number; ratio: number; regVol: number; regFrac: number;
}

/** Normalised ventricular activation 0..1 starting at QRS (t = 0). */
export function lvActivation(t: number, T: number) {
  const tp = 0.32 * Math.sqrt(T);
  const tr = 0.45 * tp;
  t -= EMD;
  if (t < 0) return 0;
  if (t < tp) return 0.5 * (1 - Math.cos((Math.PI * t) / tp));
  if (t < tp + tr) return 0.5 * (1 + Math.cos((Math.PI * (t - tp)) / tr));
  return 0;
}
/** Electromechanical delay from QRS onset to LV activation (s). */
export const EMD = 0.03;
export const prInterval = (T: number) => Math.min(0.16, 0.22 * T);
/** Atrial activation 0..1: begins one PR interval before QRS. */
export function laActivation(t: number, T: number) {
  const da = Math.min(0.18, 0.24 * T);
  const ta = T - prInterval(T);
  let x = (t - ta) % T;
  if (x < 0) x += T;
  return x < da ? Math.sin((Math.PI * x) / da) : 0;
}

/** Flow (mL/s) through an orifice: |ΔP| = Q²/(c·A)² + b·|Q|, solved for Q and signed. */
function orificeFlow(dp: number, area: number, c: number, b: number) {
  if (area <= 0) return 0;
  const a = 1 / (c * area) ** 2;
  const x = Math.abs(dp);
  return (Math.sign(dp) * (Math.sqrt(b * b + 4 * a * x) - b)) / (2 * a);
}

/** End-diastolic pressure-volume relation (mmHg). */
export const edpvr = (m: Pick<ModelIn, 'edpA' | 'edpK' | 'v0'>, v: number) => m.edpA * (Math.exp(m.edpK * (v - m.v0)) - 1);
const MV_C = 38; // Gorlin mitral constant (37.7)
const AV_C = 44.3; // Gorlin aortic constant
const REG_C = 50; // Bernoulli ΔP = 4v² (v m/s) → v = 50·√ΔP cm/s

export function sanitize(inp: Partial<ModelIn>): ModelIn {
  const m: ModelIn = { ...NORMAL, ...inp };
  return {
    ...m,
    hr: clampN(m.hr, 30, 200), ees: clampN(m.ees, 0.3, 8), v0: clampN(m.v0, 0, 40), edpA: clampN(m.edpA, 0.1, 2),
    edpK: clampN(m.edpK, 0.01, 0.08), ppv: clampN(m.ppv, 2, 40), rSys: clampN(m.rSys, 0.3, 3), cArt: clampN(m.cArt, 0.4, 4),
    ava: clampN(m.ava, 0.3, 4), mva: clampN(m.mva, 0.5, 6), mrEro: clampN(m.mrEro, 0, 1), arEro: clampN(m.arEro, 0, 1),
    laStiff: clampN(m.laStiff, 0.05, 1),
  };
}

/** Simulate the left heart to steady state (8 beats, Euler 0.2 ms, inertial aortic valve) and return the last beat. */
export function simulate(inp: Partial<ModelIn> = {}): ModelOut {
  const m = sanitize(inp);
  const T = 60 / m.hr;
  const dt = 0.0002;
  const nBeat = Math.round(T / dt);
  const beats = 8;
  const rPv = 0.03;
  const laEmaxAdd = m.atrialKick ? 0.28 : 0;
  const laV0 = 5;
  const zc = 0.035; // aortic characteristic impedance, mmHg·s/mL
  const L = 0.00025; // aortic inertance, mmHg·s²/mL
  const pSv = 5; // systemic venous pressure
  let vlv = 120, vla = 60, pc = 85, qav = 0, backVol = 0;
  let closedAv = true;
  const t: number[] = [], plvA: number[] = [], paoA: number[] = [], plaA: number[] = [], vlvA: number[] = [], qmvA: number[] = [], qavA: number[] = [], eA: number[] = [], aA: number[] = [];
  for (let b = 0; b < beats; b++) {
    const rec = b === beats - 1;
    for (let i = 0; i < nBeat; i++) {
      const tt = i * dt;
      const e = lvActivation(tt, T);
      const eat = m.atrialKick ? laActivation(tt, T) : 0;
      const plv = e * m.ees * (vlv - m.v0) + (1 - e) * edpvr(m, vlv);
      const pla = m.laStiff * (vla - laV0) + eat * laEmaxAdd * Math.min(vla - laV0, 55);
      const dpm = pla - plv;
      let qmv = 0;
      if (dpm > 0) qmv = orificeFlow(dpm, m.mva, MV_C, 0.002);
      else if (m.mrEro > 0) qmv = orificeFlow(dpm, m.mrEro, REG_C, 0.004);
      if (closedAv && plv > pc) closedAv = false;
      if (!closedAv) {
        const aq = 1 / (AV_C * m.ava) ** 2;
        const dq = (plv - pc - zc * qav - aq * qav * Math.abs(qav) - 0.001 * qav) / L;
        qav += dq * dt;
        if (qav < 0) {
          backVol += -qav * dt;
          if (backVol > 0.8) { closedAv = true; qav = 0; backVol = 0; }
        } else backVol = 0;
      }
      let qar = 0;
      if (closedAv && m.arEro > 0 && pc > plv) qar = orificeFlow(pc - plv, m.arEro, REG_C, 0.004);
      const qpv = m.ppv >= pla ? (m.ppv - pla) / rPv : (m.ppv - pla) / (4 * rPv); // backflow into the veins meets more impedance
      const qout = (pc - pSv) / m.rSys;
      const qIn = closedAv ? -qar : qav;
      vlv += (qmv - qIn) * dt;
      vla += (qpv - qmv) * dt;
      pc += ((qIn - qout) / m.cArt) * dt;
      if (vlv < m.v0 + 1) vlv = m.v0 + 1;
      if (vla < laV0 + 1) vla = laV0 + 1;
      if (rec && i % 5 === 0) {
        t.push(tt); plvA.push(plv); paoA.push(pc + zc * (closedAv ? 0 : qav)); plaA.push(pla); vlvA.push(vlv);
        qmvA.push(qmv); qavA.push(qIn); eA.push(e); aA.push(eat);
      }
    }
  }
  return analyse(m, T, dt * 5, t, plvA, paoA, plaA, vlvA, qmvA, qavA, eA, aA);
}

function analyse(m: ModelIn, T: number, dt: number, t: number[], plv: number[], pao: number[], pla: number[], vlv: number[], qmv: number[], qav: number[], eAct: number[], aAct: number[]): ModelOut {
  const n = t.length;
  const edv = Math.max(...vlv);
  const esv = Math.min(...vlv);
  const sv = edv - esv;
  let fwd = 0, arReg = 0, mrReg = 0;
  for (let i = 0; i < n; i++) {
    if (qav[i] > 0) fwd += qav[i] * dt; else arReg += -qav[i] * dt;
    if (qmv[i] < 0) mrReg += -qmv[i] * dt;
  }
  const fwdSv = Math.max(0, fwd - arReg);
  const regVol = arReg + mrReg;
  const peakLv = Math.max(...plv);
  const tPeakLv = t[plv.indexOf(peakLv)];
  const findFirst = (pred: (i: number) => boolean, from = 0) => { for (let i = Math.max(0, from); i < n; i++) if (pred(i)) return i; return -1; };
  const iEmd = Math.max(0, findFirst((i) => t[i] >= EMD));
  const iMvClose = Math.max(iEmd, findFirst((i) => plv[i] > pla[i], iEmd));
  const iAvOpen = Math.max(iMvClose, findFirst((i) => qav[i] > 1, iMvClose));
  const iAvCloseRaw = findFirst((i) => t[i] > tPeakLv && qav[i] <= 0.5, iAvOpen);
  const iAvClose = iAvCloseRaw < 0 ? iAvOpen : iAvCloseRaw;
  const iMvOpenRaw = findFirst((i) => qmv[i] > 1, iAvClose);
  const iMvOpen = iMvOpenRaw < 0 ? iAvClose : iMvOpenRaw;
  const atrialStart = m.atrialKick ? T - prInterval(T) : T;
  let sbp = -Infinity, dbp = Infinity, sum = 0, iSbp = 0;
  for (let i = 0; i < n; i++) { if (pao[i] > sbp) { sbp = pao[i]; iSbp = i; } dbp = Math.min(dbp, pao[i]); sum += pao[i]; }
  const map = sum / n;
  let iEs = 0, best = -1;
  for (let i = 0; i < n; i++) { const el = plv[i] / Math.max(1, vlv[i] - m.v0); if (el > best) { best = el; iEs = i; } }
  const esp = plv[iEs];
  const lvedp = plv[iEmd];
  let laSum = 0, laA = 0, laV = 0;
  for (let i = 0; i < n; i++) {
    laSum += pla[i];
    if (aAct[i] > 0.05) laA = Math.max(laA, pla[i]);
    if (t[i] > t[iAvOpen] && t[i] < t[iMvOpen] + 0.06) laV = Math.max(laV, pla[i]);
  }
  let gSum = 0, gN = 0, gMax = 0;
  for (let i = 0; i < n; i++) if (qav[i] > 1) { const gr = plv[i] - pao[i]; gSum += gr; gN++; gMax = Math.max(gMax, gr); }
  let area = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += vlv[i] * plv[j] - vlv[j] * plv[i]; }
  let peakE = 0, iPeakE = iMvOpen;
  for (let i = iMvOpen; i < n; i++) { if (t[i] >= atrialStart) break; if (qmv[i] > peakE) { peakE = qmv[i]; iPeakE = i; } }
  const rf = findFirst((i) => qmv[i] < 0.3 * peakE || t[i] >= atrialStart, iPeakE);
  const eaVal = safeDiv(esp, sv);
  return {
    t, plv, pao, pla, vlv, qmv, qav, eAct, aAct, T, dt,
    events: {
      mvClose: t[iMvClose], avOpen: t[iAvOpen], avClose: t[iAvClose], mvOpen: t[iMvOpen], atrialStart,
      tPeakAo: Math.min(t[iSbp], t[iAvClose]), rfEnd: rf > 0 ? t[rf] : Math.min(atrialStart, t[iMvOpen] + 0.12),
    },
    edv, esv, sv, fwdSv, ef: edv > 0 ? (sv / edv) * 100 : 0, co: (fwdSv * 60) / T / 1000,
    sbp, dbp, map, esp, esv0: vlv[iEs], lvedp, lvsp: peakLv, laMean: laSum / n, laA: m.atrialKick ? laA : 0, laV,
    meanGrad: gN ? gSum / gN : 0, peakGrad: gMax, sw: Math.abs(area) / 2, eaVal, ratio: safeDiv(eaVal, m.ees),
    regVol, regFrac: sv > 0 ? (regVol / sv) * 100 : 0,
  };
}

/** Cardiac-cycle phase at time tt of the beat (0 = QRS). */
export type PhaseKey = 'atrial' | 'ivc' | 'rapidEj' | 'reducedEj' | 'ivr' | 'rapidFill' | 'diastasis';
export const PHASE_NAMES: Record<PhaseKey, string> = {
  atrial: 'Atrial systole', ivc: 'Isovolumic contraction', rapidEj: 'Rapid ejection', reducedEj: 'Reduced ejection',
  ivr: 'Isovolumic relaxation', rapidFill: 'Rapid filling', diastasis: 'Reduced filling (diastasis)',
};
export function phaseAt(o: ModelOut, tt: number): PhaseKey {
  const e = o.events;
  if (tt >= e.atrialStart) return 'atrial';
  if (tt < e.mvClose) return e.atrialStart < o.T ? 'atrial' : 'diastasis';
  if (tt < e.avOpen) return 'ivc';
  if (tt < e.tPeakAo) return 'rapidEj';
  if (tt < e.avClose) return 'reducedEj';
  if (tt < e.mvOpen) return 'ivr';
  if (tt < e.rfEnd) return 'rapidFill';
  return 'diastasis';
}
/** Valve state at time tt. */
export function valvesAt(o: ModelOut, tt: number) {
  const e = o.events;
  return { mitralOpen: tt < e.mvClose || tt >= e.mvOpen, aorticOpen: tt >= e.avOpen && tt < e.avClose };
}
export const loopPoints = (o: ModelOut): [number, number][] => o.vlv.map((v, i) => [v, o.plv[i]] as [number, number]);
/** Value of a recorded series at time tt (nearest sample). */
export const sampleAt = (o: ModelOut, series: number[], tt: number) => series[Math.max(0, Math.min(series.length - 1, Math.round(tt / o.dt)))] ?? 0;

export type ModelPreset = 'normal' | 'as' | 'mr' | 'ar' | 'ms' | 'hfref' | 'hfpef' | 'tachy' | 'inotrope' | 'vasodilator' | 'af';
export const MODEL_PRESETS: Record<ModelPreset, { label: string; p: Partial<ModelIn> }> = {
  normal: { label: 'Normal', p: {} },
  as: { label: 'Aortic stenosis', p: { ava: 0.7, edpK: 0.03, ees: 3, rSys: 1.2 } },
  mr: { label: 'Acute severe MR', p: { mrEro: 0.4, laStiff: 0.9, ppv: 17 } },
  ar: { label: 'Chronic severe AR', p: { arEro: 0.3, edpK: 0.018, hr: 75 } },
  ms: { label: 'Mitral stenosis', p: { mva: 1.0, ppv: 22, laStiff: 0.08 } },
  hfref: { label: 'HFrEF', p: { ees: 0.8, ppv: 16, rSys: 1.2, v0: 25, edpK: 0.018 } },
  hfpef: { label: 'HFpEF', p: { edpK: 0.045, ees: 3.2, ppv: 18, rSys: 1.3, cArt: 1.1 } },
  tachy: { label: 'Tachycardia 150', p: { hr: 150 } },
  inotrope: { label: 'Inotrope', p: { ees: 3.6, hr: 85 } },
  vasodilator: { label: 'Vasodilator', p: { rSys: 0.7, cArt: 2 } },
  af: { label: 'AF (no atrial kick)', p: { atrialKick: false, hr: 95 } },
};

/* ─────────────────────────── synthetic ECG (mV) for a beat starting at QRS onset */
export function ecgAt(t: number, T: number, opts: { p?: boolean; wideQrs?: boolean } = {}) {
  const p = opts.p ?? true;
  const pr = prInterval(T);
  const qt = 0.38 * Math.sqrt(T / 0.857);
  let x = t % T;
  if (x < 0) x += T;
  const w = opts.wideQrs ? 2 : 1;
  const xx = x > T - 0.25 ? x - T : x;
  let v = 0;
  if (p) v += 0.15 * g(xx, -pr + 0.05, 0.022);
  v += -0.1 * g(xx, 0.008, 0.006 * w) + 1.1 * g(xx, 0.03 * w, 0.009 * w) - 0.25 * g(xx, 0.05 * w, 0.008 * w);
  v += 0.3 * g(x, qt - 0.07, 0.04);
  return v;
}

/* ─────────────────────────── seeded noise */
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let r = Math.imul(a ^ (a >>> 15), 1 | a);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/* ─────────────────────────── PAC (Swan-Ganz) pressure generator */

export type PacStage = 'ra' | 'rv' | 'pa' | 'wedge';
export type PacVariant = 'normal' | 'tr' | 'mr' | 'rvmi' | 'tamponade' | 'pah';
export interface PacProfile { ra: [number, number, number]; rv: [number, number]; pa: [number, number]; wedge: [number, number, number]; note: string }
/** ra/wedge: [a peak, v peak, baseline]; rv: [systolic, end-diastolic]; pa: [systolic, diastolic]; mmHg. */
export const PAC_PROFILES: Record<PacVariant, PacProfile> = {
  normal: { ra: [6, 5, 3], rv: [25, 4], pa: [25, 10], wedge: [10, 11, 7], note: 'Normal: RA mean 2-6, RV 15-30/0-8, PA 15-30/4-12 (mean 8-20), PAWP up to 15 mmHg.' },
  tr: { ra: [10, 24, 9], rv: [32, 9], pa: [32, 12], wedge: [11, 12, 8], note: 'Severe tricuspid regurgitation: a tall c-v wave replaces the x descent and the RA trace starts to look ventricular.' },
  mr: { ra: [7, 6, 5], rv: [45, 6], pa: [45, 22], wedge: [22, 48, 18], note: 'Acute severe mitral regurgitation: giant v wave in the wedge, echoed on the PA downslope; mean PAWP overstates LVEDP.' },
  rvmi: { ra: [16, 15, 13], rv: [24, 13], pa: [22, 11], wedge: [10, 11, 8], note: 'RV infarction: RA pressure high and close to or above PAWP, narrow RV and PA pulse pressure, low output with clear lungs.' },
  tamponade: { ra: [19, 18, 18], rv: [30, 18], pa: [30, 19], wedge: [19, 19, 18], note: 'Tamponade: diastolic pressures equalise (RA ≈ RV diastolic ≈ PA diastolic ≈ PAWP) and the y descent is lost.' },
  pah: { ra: [12, 9, 7], rv: [75, 8], pa: [75, 35], wedge: [10, 11, 8], note: 'Pre-capillary PH: mPAP >20 mmHg with PAWP ≤15 and PVR >2 WU; a large a wave from a stiff, hypertrophied RV.' },
};

function atrialWave(x: number, a: number, vv: number, base: number, delay: number, tamp: boolean, cv: boolean) {
  const xs = (((x + delay) % 1) + 1) % 1;
  let p = base;
  p += (a - base) * (g(xs, 0.93, 0.035) + 0.6 * g(xs, -0.07, 0.035));
  if (!cv) p += 0.25 * Math.max(1, a - base) * g(xs, 0.06, 0.02); // c wave
  if (!cv) p -= Math.max(1.5, 0.3 * (a - base)) * g(xs, 0.22, 0.06); // x descent
  p += cv ? (vv - base) * g(xs, 0.3, 0.12) : (vv - base) * g(xs, 0.42, 0.045);
  if (!tamp) p -= Math.max(1.5, 0.3 * (vv - base)) * g(xs, 0.56, 0.05); // y descent
  return p;
}

/** Pressure (mmHg) of one beat at phase x (0..1, x = 0 at QRS). */
export function pacBeat(stage: PacStage, v: PacVariant, x: number) {
  const P = PAC_PROFILES[v];
  if (stage === 'ra') return atrialWave(x, P.ra[0], P.ra[1], P.ra[2], 0, v === 'tamponade', v === 'tr');
  if (stage === 'wedge') return atrialWave(x, P.wedge[0], P.wedge[1], P.wedge[2], -0.06, v === 'tamponade', false);
  if (stage === 'rv') {
    const [sys, edp] = P.rv;
    const low = v === 'tamponade' ? edp : Math.max(0, edp - 4);
    if (x < 0.02) return edp;
    if (x < 0.38) {
      const s = Math.sin((Math.PI * (x - 0.02)) / 0.36);
      return x < 0.2 ? edp + (sys - edp) * s : low + (sys - low) * s;
    }
    return low + (edp - low) * Math.min(1, (x - 0.38) / 0.55) + 0.3 * (edp - low + 2) * g(x, 0.92, 0.03);
  }
  const [sys, dia] = P.pa;
  const vEcho = v === 'mr' ? 8 * g(x, 0.48, 0.05) : 0;
  if (x < 0.06) return dia;
  const top = dia + (sys - dia) * Math.sin((Math.PI * 0.28) / 0.36);
  if (x < 0.34) return dia + (sys - dia) * Math.sin((Math.PI * (x - 0.06)) / 0.36);
  const notch = -2.5 * g(x, 0.37, 0.008) + 1.5 * g(x, 0.39, 0.012);
  return top + (dia - top) * ((x - 0.34) / 0.66) + notch + vEcho;
}

/** A continuous pull-back-style float trace: beats per stage in order RA, RV, PA, wedge up to stage index `upTo`. */
export function pacTrace(v: PacVariant, upTo: number, beatsPer = 3, hr = 75, fs = 200) {
  const stages: PacStage[] = ['ra', 'rv', 'pa', 'wedge'];
  const T = 60 / clampN(hr, 40, 150);
  const pts: { t: number; p: number; stage: PacStage }[] = [];
  const last = Math.max(0, Math.min(3, Math.round(upTo)));
  let t0 = 0;
  for (let s = 0; s <= last; s++) {
    for (let b = 0; b < beatsPer; b++) {
      const n = Math.round(T * fs);
      for (let i = 0; i < n; i++) pts.push({ t: t0 + i / fs, p: pacBeat(stages[s], v, i / n), stage: stages[s] });
      t0 += T;
    }
  }
  return { pts, T, total: t0 };
}
export function pacStats(v: PacVariant, stage: PacStage) {
  const n = 400;
  let mx = -Infinity, mn = Infinity, sum = 0;
  for (let i = 0; i < n; i++) { const p = pacBeat(stage, v, i / n); mx = Math.max(mx, p); mn = Math.min(mn, p); sum += p; }
  return { max: mx, min: mn, mean: sum / n };
}

/* ─────────────────────────── Guyton venous return and cardiac function curves */

export interface GuytonIn { contractility: number; msfp: number; rvr: number }
/** Cardiac function (Frank-Starling) curve: CO (L/min) against RAP (mmHg); `c` scales contractility. */
export const cardiacCurve = (rap: number, c: number) => Math.max(0, 13 * c * (1 - Math.exp(-(rap + 2) / 4)));
/** Venous return curve: (MSFP − RAP)/RVR, flat below RAP 0 where the great veins collapse. */
export const venousReturn = (rap: number, msfp: number, rvr: number) => Math.max(0, (msfp - Math.max(0, rap)) / Math.max(0.1, rvr));
/** Operating point where the two curves cross (bisection). */
export function guytonEq(p: GuytonIn) {
  let lo = -4, hi = Math.max(0.5, p.msfp);
  const f = (r: number) => cardiacCurve(r, p.contractility) - venousReturn(r, p.msfp, p.rvr);
  if (f(lo) >= 0) return { rap: lo, co: venousReturn(lo, p.msfp, p.rvr) };
  if (f(hi) <= 0) return { rap: hi, co: cardiacCurve(hi, p.contractility) };
  for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (f(mid) > 0) hi = mid; else lo = mid; }
  const rap = (lo + hi) / 2;
  return { rap, co: cardiacCurve(rap, p.contractility) };
}

/* ─────────────────────────── JVP waveform */
export type JvpKey = 'normal' | 'af' | 'chb' | 'tr' | 'constriction' | 'tamponade';
/** Schematic JVP height (cm above the sternal angle) at time t (s); T is the ventricular cycle length. */
export function jvpAt(k: JvpKey, t: number, T: number, inspiration = false) {
  const base = k === 'constriction' || k === 'tamponade' ? 6 : k === 'tr' ? 5 : 1.5;
  const insp = inspiration ? (k === 'constriction' ? 1.5 : k === 'tamponade' ? -0.4 : -0.8) : 0;
  const x = (((t % T) + T) % T) / T;
  let h = base + insp;
  if (k === 'chb') {
    const Ta = T * 0.62;
    const xa = (((t % Ta) + Ta) % Ta) / Ta;
    const inSys = x > 0.03 && x < 0.38;
    h += (inSys ? 4.2 : 1.2) * g(xa, 0.5, 0.07);
  } else if (k !== 'af') {
    h += 1.4 * (g(x, 0.93, 0.035) + 0.6 * g(x, -0.07, 0.035));
  }
  if (k === 'tr') {
    h += 4 * g(x, 0.3, 0.11) - 2.2 * g(x, 0.56, 0.05);
    return h;
  }
  h += 0.4 * g(x, 0.06, 0.02); // c
  h -= (k === 'af' ? 0.4 : k === 'constriction' ? 2.2 : k === 'tamponade' ? 1.8 : 1.0) * g(x, 0.24, 0.07); // x
  h += 1.0 * g(x, 0.42, 0.05); // v
  if (k === 'constriction') h -= 3.0 * g(x, 0.53, 0.025); // steep, brief y (Friedreich)
  else if (k !== 'tamponade') h -= 1.1 * g(x, 0.56, 0.05);
  return h;
}

/* ─────────────────────────── phonocardiogram */
export type Lesion = 'normal' | 'as' | 'hcm' | 'mr' | 'mvp' | 'vsd' | 'ar' | 'ms' | 'asd' | 'pda' | 'ps' | 'stills';
export interface PcgOpts { lesion: Lesion; inspiration: boolean; s3: boolean; s4: boolean; hr: number }
export interface PcgEvent { name: string; t: number }
export interface PcgOut { T: number; a2: number; p2: number; events: PcgEvent[]; envelope: (t: number) => number; signal: (t: number) => number; pitch: number }

/** Schematic timing (s from QRS) of S1, A2, P2, extra sounds and the murmur envelope for a lesion. */
export function phonocardiogram(o: PcgOpts): PcgOut {
  const T = 60 / clampN(o.hr, 40, 160);
  const s1 = 0.05;
  const ejEnd = 0.05 + 0.3 * Math.sqrt(T / 0.857);
  let a2 = ejEnd;
  let split = o.inspiration ? 0.04 : 0.01;
  if (o.lesion === 'asd') split = 0.05; // fixed
  if (o.lesion === 'ps') split = o.inspiration ? 0.08 : 0.06; // wide
  if (o.lesion === 'as') { a2 = ejEnd + 0.05; split = o.inspiration ? 0.004 : -0.035; } // paradoxical
  const p2 = a2 + split;
  const s2End = Math.max(a2, p2);
  const ev: PcgEvent[] = [{ name: 'S1', t: s1 }];
  if (Math.abs(split) > 0.008) { ev.push({ name: 'A2', t: a2 }, { name: 'P2', t: p2 }); } else ev.push({ name: 'S2', t: a2 });
  if (o.lesion === 'ms') ev.push({ name: 'OS', t: a2 + 0.06 });
  if (o.lesion === 'mvp') ev.push({ name: 'Click', t: s1 + 0.55 * (ejEnd - s1) });
  if (o.lesion === 'ps' || o.lesion === 'as') ev.push({ name: 'EC', t: s1 + 0.045 });
  // at fast rates S3 and S4 crowd together (summation); keep both inside the beat
  if (o.s3) ev.push({ name: 'S3', t: Math.min(s2End + 0.16, T - 0.03) });
  if (o.s4) ev.push({ name: 'S4', t: Math.max(T - 0.07, s2End + 0.05) });
  const sysStart = s1 + 0.03;
  const box = (t: number, a: number, b: number) => (t > a && t < b ? 1 : 0);
  const diamond = (t: number, a: number, b: number, peakAt: number) => {
    if (t <= a || t >= b) return 0;
    const pk = a + (b - a) * peakAt;
    return t < pk ? (t - a) / (pk - a) : (b - t) / (b - pk);
  };
  const decresc = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : 1 - (t - a) / (b - a));
  const clickT = s1 + 0.55 * (ejEnd - s1);
  const envelope = (tIn: number): number => {
    const t = ((tIn % T) + T) % T;
    switch (o.lesion) {
      case 'as': return 0.9 * diamond(t, sysStart + 0.03, a2 - 0.01, 0.62);
      case 'hcm': return 0.8 * diamond(t, sysStart + 0.03, a2 - 0.01, 0.55);
      case 'mr': return 0.6 * box(t, s1 + 0.012, a2 + 0.005);
      case 'vsd': return 0.75 * box(t, s1 + 0.012, a2 - 0.004);
      case 'mvp': return 0.6 * diamond(t, clickT + 0.012, a2, 0.75);
      case 'ar': return 0.55 * decresc(t, a2 + 0.004, a2 + 0.6 * (T - a2));
      case 'ms': {
        const os = a2 + 0.06;
        const rumble = 0.45 * decresc(t, os + 0.012, os + 0.4 * (T - os)) + 0.12 * box(t, os + 0.012, T - 0.1);
        const pre = 0.5 * diamond(t, T - 0.13, T, 0.98) + 0.5 * box(t, -1, s1 - 0.002);
        return Math.max(rumble, pre);
      }
      case 'asd': return 0.35 * diamond(t, sysStart, a2 - 0.02, 0.45);
      case 'pda': {
        const x = t < a2 ? (t - s1) / (a2 - s1) : 1 - (t - a2) / (T - a2 + s1);
        return 0.7 * Math.max(0.15, Math.min(1, x));
      }
      case 'ps': return 0.75 * diamond(t, sysStart + 0.045, p2 - 0.01, 0.6);
      case 'stills': return 0.35 * diamond(t, sysStart, sysStart + 0.6 * (a2 - sysStart), 0.4);
      default: return 0;
    }
  };
  const pitch = o.lesion === 'ms' ? 90 : o.lesion === 'ar' || o.lesion === 'mr' ? 420 : o.lesion === 'stills' ? 150 : 280;
  const rng = mulberry(17);
  const noise = Array.from({ length: 4096 }, () => rng() * 2 - 1);
  const burst = (t: number, at: number, f: number, amp: number, dur: number) => (t >= at && t < at + dur ? amp * Math.sin(2 * Math.PI * f * (t - at)) * Math.exp(-(t - at) / (dur / 4)) : 0);
  const signal = (tIn: number) => {
    const t = ((tIn % T) + T) % T;
    let s = 0;
    for (const e of ev) {
      const low = e.name === 'S3' || e.name === 'S4';
      const amp = e.name === 'S1' ? (o.lesion === 'ms' ? 1.2 : 1) : e.name === 'A2' || e.name === 'S2' ? (o.lesion === 'as' ? 0.35 : 0.9) : e.name === 'P2' ? 0.6 : low ? 0.5 : 0.7;
      const f = low ? 40 : e.name === 'S1' ? 60 : e.name === 'OS' || e.name === 'Click' || e.name === 'EC' ? 140 : 90;
      s += burst(t, e.t, f, amp, low ? 0.06 : 0.04);
    }
    const en = envelope(t);
    if (en > 0) s += en * 0.5 * noise[Math.floor(t * pitch * 4) % noise.length];
    return s;
  };
  return { T, a2, p2, events: ev.sort((a, b) => a.t - b.t), envelope, signal, pitch };
}


/* ─────────────────────────── shock profile classifier */
export interface ShockIn { cvp: number; pcwp: number; ci: number; svr: number; svo2: number }
export type ShockKey = 'normal' | 'hypovolemic' | 'cardiogenic' | 'distributive' | 'obstructive-rv' | 'tamponade' | 'mixed';
export function classifyShock(x: ShockIn): { key: ShockKey; label: string; reasons: string[] } {
  const lowCI = x.ci < 2.2, highCI = x.ci >= 3.5;
  const highCvp = x.cvp > 10, lowCvp = x.cvp < 5;
  const highW = x.pcwp > 18, lowW = x.pcwp < 8;
  const lowSvr = x.svr < 800, highSvr = x.svr > 1200;
  const r: string[] = [];
  r.push(`CI ${x.ci.toFixed(1)} L/min/m² (${lowCI ? 'low' : highCI ? 'high' : 'normal'})`);
  r.push(`CVP ${Math.round(x.cvp)} and PCWP ${Math.round(x.pcwp)} mmHg`);
  r.push(`SVR ${Math.round(x.svr)} dyn·s·cm⁻⁵ (${lowSvr ? 'low' : highSvr ? 'high' : 'normal'}); SvO2 ${Math.round(x.svo2)}%`);
  if (!lowCI && lowSvr) return { key: 'distributive', label: 'Distributive (vasodilatory) profile', reasons: [...r, 'Low SVR with normal or high output, low-normal filling pressures and a high SvO2: the tissues are not extracting, or flow bypasses them (sepsis, anaphylaxis, neurogenic).'] };
  if (lowCI && highCvp && x.pcwp >= 15 && Math.abs(x.cvp - x.pcwp) <= 4) return { key: 'tamponade', label: 'Equalised filling pressures: tamponade (or constriction) physiology', reasons: [...r, 'Low output with high and nearly equal CVP and PCWP: the pericardium sets one diastolic pressure for every chamber. Confirm with echo and look for pulsus paradoxus.'] };
  if (lowCI && highCvp && !highW && x.cvp >= x.pcwp - 2) return { key: 'obstructive-rv', label: 'Right-sided obstructive or RV-failure profile', reasons: [...r, 'High CVP with a normal or low PCWP and low output: the problem is between the right atrium and the left heart (massive PE, RV infarction, severe pulmonary hypertension). Do not diurese an RV infarct: its high venous pressure is compensatory.'] };
  if (lowCI && highW) return { key: 'cardiogenic', label: 'Cardiogenic (cold and wet) profile', reasons: [...r, 'Low output with high left-sided filling pressure and high SVR; low SvO2 from high extraction. Treat the pump and the cause.'] };
  if (lowCI && (lowCvp || lowW) && !lowSvr) return { key: 'hypovolemic', label: 'Hypovolemic (cold and dry) profile', reasons: [...r, 'Low output with low filling pressures, high SVR and low SvO2: the ventricle is empty, not weak. Give volume or blood and stop the loss.'] };
  if (lowCI) return { key: 'mixed', label: 'Low output, mixed or evolving picture', reasons: [...r, 'The numbers do not fit one classic pattern. Shock is often mixed (for example septic cardiomyopathy): re-examine, repeat measurements and image the heart.'] };
  return { key: 'normal', label: 'No shock profile', reasons: [...r, 'Output, filling pressures and resistance are within or near normal ranges.'] };
}

/* ─────────────────────────── self-tests (hand-worked) */
const caO2 = o2Content(15, 0.98, 95); // 1.34·15·0.98 = 19.698; + 0.003·95 = 0.285 → 19.983
const cvO2 = o2Content(15, 0.73, 40); // 14.673 + 0.12 = 14.793
const normal = simulate();
export const TESTS: SelfTest[] = [
  ['physio SV 120-50', strokeVolume(120, 50), 70, 0.001],
  ['physio EF 70/120', ejectionFraction(120, 50), 58.33, 0.01],
  ['physio CO 70 bpm x 70 mL', cardiacOutput(70, 70), 4.9, 0.001],
  ['physio Ea 108/70', ea(108, 70), 1.543, 0.001],
  ['physio MAP 120/80 one-third', mapThird(120, 80), 93.33, 0.01],
  ['physio MAP HR-corrected 120/80 HR 100', mapHr(120, 80, 100), 98, 0.001],
  ['physio SVR WU (93-5)/5', resistanceWU(93, 5, 5), 17.6, 0.001],
  ['physio SVR dyn 17.6 WU', wuToDyn(17.6), 1408, 0.001],
  ['physio PVR (20-10)/5 WU', resistanceWU(20, 10, 5), 2, 0.001],
  ['physio CaO2 Hb15 98% PaO2 95', caO2, 19.983, 0.001],
  ['physio Fick CO 250 mL/min', fickCO(250, caO2, cvO2), 4.817, 0.002],
  ['physio DO2 CaO2 20 CO 5', do2(20, 5), 1000, 0.001],
  ['physio Poiseuille halve radius', poiseuilleRatio(0.5), 16, 0.001],
  ['physio Laplace 120 mmHg r3 h1', wallStress(120, 3, 1), 180, 0.001],
  ['physio venous return (8-0)/1.6', venousReturn(0, 8, 1.6), 5, 0.001],
  ['physio model normal EF in 52-72%', clampN(normal.ef, 52, 72), normal.ef, 0.001],
  ['physio model normal SBP 100-140', clampN(normal.sbp, 100, 140), normal.sbp, 0.001],
];
