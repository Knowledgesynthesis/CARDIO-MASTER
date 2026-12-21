import type { SelfTest } from './types';

/* ═══════════════════════════════════════════════════════════════════════════════════════════
   ECG GENERATOR AND ECG MATH (domain ecg). Pure, deterministic, no React. API is STABLE:
   the rhythm, coronary and peds domains import from here. Add, never rename.

   MODEL
   One cardiac dipole H(t) = [x, y, z] in mV: x = patient's LEFT, y = INFERIOR, z = ANTERIOR.
   Frontal angles follow the hexaxial convention (0 deg = lead I, +90 = aVF, -90 = superior).
   H(t) is a sum of smooth finite "lobes" (half-cosine rise and fall), each with a direction.
   Each electrode SITE sees a potential = gain * (H . siteDirection) (+ optional near-field
   "local" lobes on precordial sites); leads are differences of the potentials the CABLES read,
   so Einthoven (I + III = II), Goldberger and Wilson's terminal are exact, the 12 leads stay
   consistent with the axis, and electrode reversals (Wiring) reproduce their real signatures.
   Limb leads are scaled so that lead I = H.x exactly.

   TIME: in beat()/ventricular functions t = 0 is QRS ONSET; the P wave starts at t = -pr.
   Waves end exactly where their parameters say (finite support), so measured intervals equal
   the parameters: PR = pr, QRS = qrs, QT = qt (QRS onset to T end).

   EXPORTED API
   Types:   Vec3, Lead, Site, PrecordialSite, Lobe, Win, BeatParams, Wiring, RhythmSpec,
            StripEvent, StripSpec, Background, Pt ([tMs, mV]), BeatMeasure
   Consts:  LEADS (12, standard order), LIMB_LEADS, PRECORDIAL_LEADS, LEAD_ANGLE (frontal deg of
            each limb lead), NORMAL_WIRING, DEFAULT_BEAT, PVC_BEAT, PACED_BEAT
   Vectors: dir(frontalDeg, anterior), scale(v,k), add(a,b), dot(a,b), normAngle, clamp
   Beat:    makeBeat(overrides) -> BeatParams (shallow merge over DEFAULT_BEAT)
            defaultQrsLobes(p), atrialVector(p, tFromPOnset), ventricularVector(p, tFromQrsOnset)
            beatVector(p, t), sitePotentials(H, p?, t?), leadsFromSites(phi, wiring?),
            leadsFromVector(H, wiring?, p?, t?) -> Record<Lead, mV>
            beat(p, lead, tMs, wiring?) -> mV   (single beat, t = 0 at QRS onset)
            beatLeads(p, tMs, wiring?) -> Record<Lead, mV>
            beatTrace(p, lead, {from,to,dt,wiring}) -> Pt[]   (one isolated beat)
            measureBeat(p, lead, wiring?) -> BeatMeasure (R, S, Q, net, area, ST at J and J+60, T, P)
   Rhythm:  rhythmEvents(spec, durationMs, seed) -> StripSpec  (sinus, af, flutter, AV blocks,
            junctional, svt, vt, vf, torsades, asystole, paced, ectopy, pause; see RhythmSpec)
            stripFromSpec(strip, lead, durationMs, dt?, wiring?) -> Pt[]
            strip(spec | StripSpec, lead, durationMs, seed?, dt?, wiring?) -> Pt[]
            twelveLead(spec | StripSpec, durationMs, seed?, dt?, wiring?) -> Record<Lead, Pt[]>
            qtForRR(qtcMs, rrMs) (Fridericia inverse), rng(seed) (mulberry32)
            Build your own StripSpec: { base: makeBeat(...), events: [{kind:'P', t}, {kind:'V', t, params}], background }
   Drawing: tracePath(pts, {x0, y0, pxPerMs, pxPerMv, t0?, clipMv?}) -> SVG path string
   Math:    rateFromRR, rateFromBoxes (300 rule, 1500 rule), sixSecondRate,
            qtcBazett, qtcFridericia, qtcFramingham, qtcHodges, qtcAll,
            axisFromIaVF (exact Einthoven), axisQuick (atan2 of the raw nets), axisLabel,
            sokolowLyon, cornellVoltage, cornellProduct, romhiltEstes, sgarbossaPoints,
            smithRatio, smithModifiedSgarbossa, kEcgStage, potassiumBeat
   ═══════════════════════════════════════════════════════════════════════════════════════════ */

export type Vec3 = [number, number, number];
export type Pt = [number, number];
export type Lead = 'I' | 'II' | 'III' | 'aVR' | 'aVL' | 'aVF' | 'V1' | 'V2' | 'V3' | 'V4' | 'V5' | 'V6';
export type Site = 'RA' | 'LA' | 'LL' | 'RL' | 'V1' | 'V2' | 'V3' | 'V4' | 'V5' | 'V6';
export type PrecordialSite = 'V1' | 'V2' | 'V3' | 'V4' | 'V5' | 'V6';

export const LEADS: Lead[] = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
export const LIMB_LEADS: Lead[] = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF'];
export const PRECORDIAL_LEADS: PrecordialSite[] = ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
/** Frontal angle (deg) of each limb lead's positive pole in the hexaxial system. */
export const LEAD_ANGLE: Record<'I' | 'II' | 'III' | 'aVR' | 'aVL' | 'aVF', number> = { I: 0, II: 60, III: 120, aVR: -150, aVL: -30, aVF: 90 };

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/* ───────────── vectors */
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const scale = (v: Vec3, k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** Unit vector from a frontal angle (deg, hexaxial) and an anterior component z in [-1, 1]. */
export function dir(frontalDeg: number, anterior = 0): Vec3 {
  const z = clamp(anterior, -1, 1);
  const c = Math.sqrt(1 - z * z);
  return [Math.cos(rad(fin(frontalDeg))) * c, Math.sin(rad(fin(frontalDeg))) * c, z];
}
/** Normalize an angle to (-180, 180]. */
export function normAngle(a: number) {
  let x = fin(a) % 360;
  if (x > 180) x -= 360;
  if (x <= -180) x += 360;
  return x;
}

/* ───────────── electrode sites (directions and gains) */
const SQ3 = Math.sqrt(3);
const SITE_DIR: Record<Site, Vec3> = {
  RA: dir(-150), LA: dir(-30), LL: dir(90), RL: dir(90), // right leg sits at the leg potential (= LL)
  V1: [Math.cos(rad(115)), 0, Math.sin(rad(115))],
  V2: [Math.cos(rad(95)), 0, Math.sin(rad(95))],
  V3: [Math.cos(rad(70)), 0.05, Math.sin(rad(70))],
  V4: [Math.cos(rad(45)), 0.15, Math.sin(rad(45))],
  V5: [Math.cos(rad(28)), 0.15, Math.sin(rad(28))],
  V6: [1, 0.15, 0],
};
const SITE_GAIN: Record<Site, number> = { RA: 1 / SQ3, LA: 1 / SQ3, LL: 1 / SQ3, RL: 1 / SQ3, V1: 1.2, V2: 2.4, V3: 2.4, V4: 2.6, V5: 2.6, V6: 1.6 };

/** Which body site each cable is attached to. NORMAL_WIRING is identity. */
export interface Wiring { RA: Site; LA: Site; LL: Site; V1: Site; V2: Site; V3: Site; V4: Site; V5: Site; V6: Site }
export const NORMAL_WIRING: Wiring = { RA: 'RA', LA: 'LA', LL: 'LL', V1: 'V1', V2: 'V2', V3: 'V3', V4: 'V4', V5: 'V5', V6: 'V6' };

/* ───────────── lobes and beat parameters */
/** Time window of a lobe: fraction of P duration from P onset ('p'), of QRS duration from QRS onset
 *  ('qrs'), of the J-point-to-T-end span from the J point ('st'), or absolute ms from QRS onset ('ms'). */
export type Win = 'p' | 'qrs' | 'st' | 'ms';
/** A smooth bump: 0 at s, peak amp at p, 0 at e (half-cosine flanks). shape 'ramp' = linear rise (delta wave).
 *  For local (near-field) lobes dir is ignored and amp is the signed voltage at that site. */
export interface Lobe { w: Win; s: number; p: number; e: number; amp: number; dir: Vec3; shape?: 'bump' | 'ramp' }

export interface BeatParams {
  /** P onset to QRS onset, ms */ pr: number;
  /** P-wave duration, ms */ pDur: number;
  /** P scale (1 normal, 0 absent) */ pAmp: number;
  /** frontal P axis, deg (-90 = retrograde) */ pAxis: number;
  /** left-atrial (terminal, posterior) P force, 1 normal; >1 = left atrial abnormality */ laP: number;
  /** right-atrial (early, anterior-inferior) P force, 1 normal; >1 = right atrial abnormality */ raP: number;
  /** QRS duration, ms */ qrs: number;
  /** QT interval (QRS onset to T end), ms */ qt: number;
  /** frontal axis of the main QRS vector, deg */ axis: number;
  /** anterior component of the main QRS vector (-1..1); normal about -0.35 (posterior) */ zQrs: number;
  /** main QRS lobe amplitude, mV */ qrsAmp: number;
  /** septal (initial, rightward-anterior) lobe amplitude, mV; 0 removes septal q waves */ septal: number;
  /** terminal (basal, posterior-superior) lobe amplitude, mV */ terminal: number;
  /** replaces septal/main/terminal when given */ qrsLobes?: Lobe[];
  /** added to the dipole in any window */ extra?: Lobe[];
  /** ST deviation vector at the J point, mV; holds through the ST segment and fades by T end */ st: Vec3;
  /** PR-segment deviation vector, mV (pericarditis: PR depression in II, elevation in aVR) */ prSeg: Vec3;
  /** T amplitude, mV (negative inverts) */ tAmp: number;
  /** frontal T axis, deg */ tAxis: number;
  /** anterior component of T vector */ tZ: number;
  /** where T peaks within its own span (0..1); 0.62 normal, 0.5 symmetric (peaked) */ tPeak: number;
  /** fraction of the J-to-T-end span that the T occupies (0.3 narrow/peaked .. 0.85 broad) */ tWidth: number;
  /** U amplitude, mV */ uAmp: number;
  /** near-field lobes at precordial sites (Brugada, epsilon, Wellens, de Winter) */ local?: Partial<Record<PrecordialSite, Lobe[]>>;
  /** ventricular pacing spike before the QRS (1 = present) */ vSpike?: number;
  /** atrial pacing spike before the P (1 = present) */ aSpike?: number;
}

export const DEFAULT_BEAT: BeatParams = {
  pr: 160, pDur: 100, pAmp: 1, pAxis: 60, laP: 1, raP: 1,
  qrs: 90, qt: 380, axis: 60, zQrs: -0.35, qrsAmp: 1.3, septal: 0.15, terminal: 0.22,
  st: [0, 0, 0], prSeg: [0, 0, 0],
  tAmp: 0.35, tAxis: 45, tZ: 0.25, tPeak: 0.62, tWidth: 0.72, uAmp: 0.03,
};
export function makeBeat(o: Partial<BeatParams> = {}): BeatParams {
  return { ...DEFAULT_BEAT, ...o };
}

/** Premature ventricular beat: wide, no P, discordant T. Use with ventricular events. */
export const PVC_BEAT: Partial<BeatParams> = {
  pAmp: 0, qrs: 160, qt: 440, septal: 0, terminal: 0, qrsLobes: [
    { w: 'qrs', s: 0, p: 0.45, e: 1, amp: 1.9, dir: dir(-80, 0.6) },
  ], tAmp: -0.6, tAxis: 100, tZ: -0.6, st: [0, 0, 0], tWidth: 0.8,
};
/** RV apical pacing: spike, wide LBBB-like QRS with superior axis. */
export const PACED_BEAT: Partial<BeatParams> = {
  pAmp: 0, qrs: 160, qt: 440, septal: 0, terminal: 0, vSpike: 1, qrsLobes: [
    { w: 'qrs', s: 0, p: 0.5, e: 1, amp: 1.6, dir: dir(-70, -0.7) },
  ], tAmp: 0.5, tAxis: 110, tZ: 0.6, tWidth: 0.8,
};

/* ───────────── bump math */
function bump(t: number, s: number, p: number, e: number, shape: 'bump' | 'ramp' = 'bump') {
  if (!(t > s && t < e) || e <= s) return 0;
  const pp = Math.min(e - 1e-6, Math.max(s + 1e-6, p));
  if (t <= pp) return shape === 'ramp' ? (t - s) / (pp - s) : 0.5 * (1 - Math.cos((Math.PI * (t - s)) / (pp - s)));
  return 0.5 * (1 + Math.cos((Math.PI * (t - pp)) / (e - pp)));
}
/** Map a lobe's window to absolute ms (QRS-onset time base). */
function lobeTimes(l: Lobe, p: BeatParams): [number, number, number] {
  const jt = Math.max(20, p.qt - p.qrs);
  switch (l.w) {
    case 'p': return [-p.pr + l.s * p.pDur, -p.pr + l.p * p.pDur, -p.pr + l.e * p.pDur];
    case 'qrs': return [l.s * p.qrs, l.p * p.qrs, l.e * p.qrs];
    case 'st': return [p.qrs + l.s * jt, p.qrs + l.p * jt, p.qrs + l.e * jt];
    default: return [l.s, l.p, l.e];
  }
}
function lobeAt(l: Lobe, p: BeatParams, t: number) {
  const [s, pk, e] = lobeTimes(l, p);
  return l.amp * bump(t, s, pk, e, l.shape);
}

/** Default QRS: septal (rightward-anterior), main (axis, posterior), terminal (basal, superior-right). */
export function defaultQrsLobes(p: BeatParams): Lobe[] {
  return [
    { w: 'qrs', s: 0, p: 0.17, e: 0.38, amp: p.septal, dir: dir(p.axis + 120, 0.6) },
    { w: 'qrs', s: 0.12, p: 0.46, e: 0.78, amp: p.qrsAmp, dir: dir(p.axis, p.zQrs) },
    { w: 'qrs', s: 0.55, p: 0.8, e: 1, amp: p.terminal, dir: dir(p.axis - 150, -0.6) },
  ];
}
function pLobes(p: BeatParams): Lobe[] {
  const a = p.pAmp;
  return [
    { w: 'p', s: 0, p: 0.35, e: 0.7, amp: 0.11 * a * p.raP, dir: dir(p.pAxis + 15, 0.5) },
    { w: 'p', s: 0.3, p: 0.65, e: 1, amp: 0.09 * a * p.laP, dir: dir(p.pAxis - 30, -0.6) },
  ];
}

/** Atrial dipole (P wave and PR-segment shift), t in ms from P onset. */
export function atrialVector(p: BeatParams, tFromPOnset: number): Vec3 {
  const t = tFromPOnset - p.pr; // QRS-onset time base
  let v: Vec3 = [0, 0, 0];
  if (p.pAmp !== 0) for (const l of pLobes(p)) v = add(v, scale(l.dir, lobeAt(l, p, t)));
  if (p.prSeg[0] || p.prSeg[1] || p.prSeg[2]) {
    const s = -p.pr + p.pDur * 0.8;
    const k = bump(t, s, s + Math.max(10, (p.pr - p.pDur) * 0.5), 2);
    v = add(v, scale(p.prSeg, k));
  }
  for (const l of p.extra ?? []) if (l.w === 'p') v = add(v, scale(l.dir, lobeAt(l, p, t)));
  return v;
}

/** Ventricular dipole (QRS, ST, T, U), t in ms from QRS onset. */
export function ventricularVector(p: BeatParams, t: number): Vec3 {
  let v: Vec3 = [0, 0, 0];
  if (t < -60 || t > p.qt + 260) return v;
  for (const l of p.qrsLobes ?? defaultQrsLobes(p)) v = add(v, scale(l.dir, lobeAt(l, p, t)));
  const jt = Math.max(20, p.qt - p.qrs);
  const tw = clamp(p.tWidth, 0.2, 0.95);
  const tStart = p.qt - tw * jt;
  const tPk = tStart + clamp(p.tPeak, 0.2, 0.8) * (p.qt - tStart);
  if (p.st[0] || p.st[1] || p.st[2]) {
    let k = 0;
    if (t > p.qrs * 0.75 && t <= p.qrs) k = (t - p.qrs * 0.75) / (p.qrs * 0.25);
    else if (t > p.qrs && t <= tPk) k = 1;
    else if (t > tPk && t < p.qt) k = 0.5 * (1 + Math.cos((Math.PI * (t - tPk)) / (p.qt - tPk)));
    v = add(v, scale(p.st, k));
  }
  if (p.tAmp) v = add(v, scale(dir(p.tAxis, p.tZ), p.tAmp * bump(t, tStart, tPk, p.qt)));
  if (p.uAmp) v = add(v, scale(dir(p.tAxis, 0.6), p.uAmp * bump(t, p.qt + 20, p.qt + 80, p.qt + 160)));
  for (const l of p.extra ?? []) if (l.w !== 'p') v = add(v, scale(l.dir, lobeAt(l, p, t)));
  return v;
}

/** Near-field additions at precordial sites, t from QRS onset. */
function localAt(p: BeatParams | undefined, site: PrecordialSite, t: number) {
  const ls = p?.local?.[site];
  if (!ls || !p) return 0;
  let s = 0;
  for (const l of ls) s += lobeAt(l, p, t);
  return s;
}

const SITES = Object.keys(SITE_DIR) as Site[];
/** Potential at every body site for dipole H (+ local lobes of beat p at time t from QRS onset). */
export function sitePotentials(H: Vec3, p?: BeatParams, t = 0): Record<Site, number> {
  const out = {} as Record<Site, number>;
  for (const s of SITES) out[s] = SITE_GAIN[s] * dot(H, SITE_DIR[s]) + (s[0] === 'V' ? localAt(p, s as PrecordialSite, t) : 0);
  return out;
}

/** The 12 leads from site potentials read through a wiring (cables -> sites). */
export function leadsFromSites(phi: Record<Site, number>, w: Wiring = NORMAL_WIRING): Record<Lead, number> {
  const ra = phi[w.RA], la = phi[w.LA], ll = phi[w.LL];
  const wct = (ra + la + ll) / 3;
  return {
    I: la - ra, II: ll - ra, III: ll - la,
    aVR: ra - (la + ll) / 2, aVL: la - (ra + ll) / 2, aVF: ll - (ra + la) / 2,
    V1: phi[w.V1] - wct, V2: phi[w.V2] - wct, V3: phi[w.V3] - wct, V4: phi[w.V4] - wct, V5: phi[w.V5] - wct, V6: phi[w.V6] - wct,
  };
}
export function leadsFromVector(H: Vec3, w: Wiring = NORMAL_WIRING, p?: BeatParams, t = 0) {
  return leadsFromSites(sitePotentials(H, p, t), w);
}

/** Whole-beat dipole at t from QRS onset (P + QRS-T). */
export function beatVector(p: BeatParams, t: number): Vec3 {
  return add(atrialVector(p, t + p.pr), ventricularVector(p, t));
}
/** All 12 leads of one beat at t (ms from QRS onset). Pacing spikes are 2 ms wide. */
export function beatLeads(p: BeatParams, t: number, w: Wiring = NORMAL_WIRING): Record<Lead, number> {
  const out = leadsFromVector(beatVector(p, t), w, p, t);
  if (p.vSpike && t >= -3 && t < -1) LEADS.forEach((l) => { out[l] += l === 'aVR' ? -1.2 : 1.6; });
  if (p.aSpike && t >= -p.pr - 3 && t < -p.pr - 1) LEADS.forEach((l) => { out[l] += 1.2; });
  return out;
}
/** One lead of one beat at t (ms from QRS onset; P starts at -pr). */
export function beat(p: BeatParams, lead: Lead, t: number, w: Wiring = NORMAL_WIRING): number {
  return beatLeads(p, t, w)[lead];
}
/** Sampled trace of one isolated beat. Default window: P onset - 40 ms to T end + 120 ms. */
export function beatTrace(p: BeatParams, lead: Lead, o: { from?: number; to?: number; dt?: number; wiring?: Wiring } = {}): Pt[] {
  const from = o.from ?? -p.pr - 40, to = o.to ?? p.qt + 120, dt = Math.max(0.5, o.dt ?? 2);
  const pts: Pt[] = [];
  for (let t = from; t <= to; t += dt) pts.push([t, beat(p, lead, t, o.wiring)]);
  return pts;
}

export interface BeatMeasure {
  /** tallest positive QRS deflection, mV */ r: number;
  /** deepest negative QRS deflection, mV (<= 0) */ s: number;
  /** initial negative deflection before any R (first 40 ms), mV (<= 0) */ q: number;
  /** R + S (net deflection, mV) */ net: number;
  /** QRS area, mV*ms (signed) */ area: number;
  /** ST level at the J point (QRS end), mV */ stJ: number;
  /** ST level 60 ms after J, mV */ stJ60: number;
  /** T peak (largest absolute value in the T window), signed mV */ t: number;
  /** P peak (largest absolute), signed mV */ p: number;
  /** ms from QRS onset to the R peak (R-peak time, "intrinsicoid deflection") */ rPeakTime: number;
}
/** Measure one lead of one beat by sampling at 1 ms. */
export function measureBeat(p: BeatParams, lead: Lead, w: Wiring = NORMAL_WIRING): BeatMeasure {
  let r = 0, s = 0, q = 0, area = 0, rPeakTime = 0, sawR = false;
  for (let t = 0; t <= p.qrs; t += 1) {
    const v = beat(p, lead, t, w);
    area += v;
    if (v > r) { r = v; rPeakTime = t; }
    if (v < s) s = v;
    if (v > 0.05) sawR = true;
    if (!sawR && t <= 40 && v < q) q = v;
  }
  const stJ = beat(p, lead, p.qrs, w);
  const stJ60 = beat(p, lead, p.qrs + 60, w);
  let tPk = 0;
  for (let t = p.qrs + 20; t <= p.qt; t += 2) { const v = beat(p, lead, t, w); if (Math.abs(v) > Math.abs(tPk)) tPk = v; }
  let pPk = 0;
  for (let t = -p.pr; t <= -p.pr + p.pDur; t += 2) { const v = beat(p, lead, t, w); if (Math.abs(v) > Math.abs(pPk)) pPk = v; }
  return { r, s, q, net: r + s, area, stJ, stJ60, t: tPk, p: pPk, rPeakTime };
}

/* ───────────── rhythms */
/** Seeded PRNG (mulberry32), returns () => [0,1). */
export function rng(seed: number) {
  let a = (Math.floor(fin(seed, 1)) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** QT for a given RR from a target QTc, by the Fridericia relation QT = QTc * RR^(1/3) (RR in s). */
export function qtForRR(qtcMs: number, rrMs: number) {
  return clamp(qtcMs, 250, 700) * Math.cbrt(clamp(rrMs, 200, 4000) / 1000);
}

/** One drawn event. 'P' = atrial depolarization with P onset at t; 'V' = QRS onset at t. params override the base beat. */
export interface StripEvent { kind: 'P' | 'V'; t: number; params?: Partial<BeatParams>; label?: string }
/** Continuous activity drawn under the events. */
export type Background =
  | { kind: 'af'; amp: number; seed: number }
  | { kind: 'flutter'; rate: number; amp: number }
  | { kind: 'vf'; amp: number; seed: number; rate?: number }
  | { kind: 'torsades'; rate: number; amp: number; periodMs: number }
  | { kind: 'noise'; amp: number; seed: number }
  | { kind: 'wander'; amp: number; periodMs: number };
export interface StripSpec { base: BeatParams; events: StripEvent[]; background?: Background[] }

/** Rhythm recipes. Rates in /min, times in ms. */
export type RhythmSpec =
  | { kind: 'sinus'; rate: number; jitter?: number; beat?: Partial<BeatParams>; qtc?: number }
  | { kind: 'af'; rate: number; beat?: Partial<BeatParams>; fAmp?: number }
  | { kind: 'flutter'; atrialRate?: number; conduction: number | 'variable'; beat?: Partial<BeatParams> }
  | { kind: 'mobitz1'; atrialRate: number; conducted: number; prStart?: number; beat?: Partial<BeatParams> }
  | { kind: 'mobitz2'; atrialRate: number; conducted: number; pr?: number; beat?: Partial<BeatParams> }
  | { kind: 'chb'; atrialRate: number; ventRate: number; escape: 'junctional' | 'ventricular'; beat?: Partial<BeatParams> }
  | { kind: 'junctional'; rate: number; retroP?: boolean; beat?: Partial<BeatParams> }
  | { kind: 'svt'; rate: number; beat?: Partial<BeatParams> }
  | { kind: 'vt'; rate: number; beat?: Partial<BeatParams> }
  | { kind: 'vf'; amp?: number }
  | { kind: 'torsades'; rate?: number }
  | { kind: 'asystole'; pWaves?: number }
  | { kind: 'paced'; rate: number; mode: 'VVI' | 'AAI' | 'DDD'; beat?: Partial<BeatParams> }
  | { kind: 'ectopy'; rate: number; every: number; type: 'PVC' | 'PAC'; beat?: Partial<BeatParams> }
  | { kind: 'pause'; rate: number; pauseAfter: number; pauseMs: number; beat?: Partial<BeatParams> };

/** Build the events of a rhythm (deterministic for a seed). mobitz1/mobitz2 'conducted' = conducted beats per cycle
 *  (3 means 4:3); flutter 'conduction' = atrial waves per QRS (2 means 2:1). */
export function rhythmEvents(spec: RhythmSpec, durationMs: number, seed = 1): StripSpec {
  const R = rng(seed);
  const dur = clamp(durationMs, 500, 60000);
  const ev: StripEvent[] = [];
  const gauss = () => (R() + R() + R() - 1.5) * 1.15;
  const rrOf = (r: number) => 60000 / clamp(r, 10, 400);
  switch (spec.kind) {
    case 'sinus': {
      const base = makeBeat(spec.beat);
      let t = Math.max(base.pr + 40, 120 + R() * 200);
      while (t < dur + 400) {
        const rr = Math.max(250, rrOf(spec.rate) + (spec.jitter ?? 0) * gauss());
        ev.push({ kind: 'P', t: t - base.pr }, { kind: 'V', t, params: spec.beat?.qt ? undefined : { qt: qtForRR(spec.qtc ?? 410, rr) } });
        t += rr;
      }
      return { base, events: ev };
    }
    case 'pause': {
      const base = makeBeat(spec.beat);
      let t = base.pr + 60, n = 0;
      while (t < dur + 400) {
        ev.push({ kind: 'P', t: t - base.pr }, { kind: 'V', t });
        n += 1;
        t += rrOf(spec.rate) + (n === spec.pauseAfter ? spec.pauseMs : 0);
      }
      return { base, events: ev };
    }
    case 'ectopy': {
      const base = makeBeat(spec.beat);
      const rr = rrOf(spec.rate);
      const every = Math.max(2, Math.round(spec.every));
      let t = base.pr + 60, n = 0;
      while (t < dur + 400) {
        n += 1;
        if (n % every === 0) {
          const tE = t - rr * 0.35;
          if (spec.type === 'PVC') {
            ev.push({ kind: 'V', t: tE, params: PVC_BEAT, label: 'PVC' });
            t += rr; // full compensatory pause: the sinus P falls in the refractory period
          } else {
            ev.push({ kind: 'P', t: tE - base.pr, params: { pAxis: 20, pAmp: 0.8 }, label: 'PAC' }, { kind: 'V', t: tE });
            t = tE + rr; // sinus node reset: pause less than compensatory
          }
          continue;
        }
        ev.push({ kind: 'P', t: t - base.pr }, { kind: 'V', t });
        t += rr;
      }
      return { base, events: ev };
    }
    case 'af': {
      const base = makeBeat({ ...spec.beat, pAmp: 0 });
      let t = 100 + R() * 300;
      const mean = rrOf(spec.rate);
      while (t < dur + 400) {
        ev.push({ kind: 'V', t });
        t += Math.max(280, mean * (0.55 + R() * 0.9));
      }
      return { base, events: ev, background: [{ kind: 'af', amp: spec.fAmp ?? 0.06, seed: seed + 7 }] };
    }
    case 'flutter': {
      const ar = clamp(spec.atrialRate ?? 300, 240, 350);
      const base = makeBeat({ ...spec.beat, pAmp: 0 });
      const fl = 60000 / ar;
      let k = 1;
      for (let i = 1; i * fl < dur + 400; i += k) {
        ev.push({ kind: 'V', t: i * fl + 0.6 * fl });
        k = spec.conduction === 'variable' ? [2, 4, 3, 2, 4][Math.floor(R() * 5)] : clamp(Math.round(spec.conduction), 1, 8);
      }
      return { base, events: ev, background: [{ kind: 'flutter', rate: ar, amp: 0.15 }] };
    }
    case 'mobitz1': {
      const base = makeBeat(spec.beat);
      const pp = rrOf(spec.atrialRate);
      const n = clamp(Math.round(spec.conducted), 2, 8);
      const pr0 = spec.prStart ?? 180;
      let i = 0;
      for (let t = 200; t < dur + 400; t += pp, i += 1) {
        const k = i % (n + 1);
        ev.push({ kind: 'P', t });
        if (k < n) {
          const pr = pr0 + 190 * (1 - Math.pow(0.5, k)); // decreasing increments: +95, +48, +24 ...
          ev.push({ kind: 'V', t: t + pr, params: { pr } });
        }
      }
      return { base, events: ev };
    }
    case 'mobitz2': {
      const base = makeBeat({ qrs: 130, ...spec.beat, pr: spec.pr ?? 170 });
      const pp = rrOf(spec.atrialRate);
      const n = clamp(Math.round(spec.conducted), 1, 8);
      let i = 0;
      for (let t = 200; t < dur + 400; t += pp, i += 1) {
        ev.push({ kind: 'P', t });
        if (i % (n + 1) < n) ev.push({ kind: 'V', t: t + base.pr });
      }
      return { base, events: ev };
    }
    case 'chb': {
      const vv = rrOf(spec.ventRate);
      const esc: Partial<BeatParams> = spec.escape === 'ventricular' ? { ...PVC_BEAT, qrs: 150, qt: qtForRR(430, vv) } : { pAmp: 0, qt: qtForRR(430, vv) };
      const base = makeBeat({ ...spec.beat });
      const pp = rrOf(spec.atrialRate);
      for (let t = 90; t < dur + 400; t += pp) ev.push({ kind: 'P', t });
      for (let t = 330; t < dur + 400; t += vv) ev.push({ kind: 'V', t, params: esc });
      return { base, events: ev };
    }
    case 'junctional': {
      const base = makeBeat({ ...spec.beat });
      const rr = rrOf(spec.rate);
      for (let t = 200; t < dur + 400; t += rr) {
        ev.push({ kind: 'V', t, params: { pAmp: 0, qt: qtForRR(420, rr) } });
        if (spec.retroP) ev.push({ kind: 'P', t: t + base.qrs + 20, params: { pAxis: -90, pAmp: 0.9 } });
      }
      return { base, events: ev };
    }
    case 'svt': {
      const base = makeBeat({ ...spec.beat, pAmp: 0 });
      const rr = rrOf(spec.rate);
      const pseudo: Partial<BeatParams> = { qt: qtForRR(420, rr), extra: [{ w: 'ms', s: base.qrs - 10, p: base.qrs + 15, e: base.qrs + 45, amp: 0.12, dir: dir(-90, 0.6) }] };
      for (let t = 150; t < dur + 400; t += rr) ev.push({ kind: 'V', t, params: pseudo }); // AVNRT: pseudo r' V1, pseudo S in II
      return { base, events: ev };
    }
    case 'vt': {
      const base = makeBeat({ ...PVC_BEAT, qrs: 170, ...spec.beat });
      const rr = rrOf(spec.rate);
      for (let t = 120; t < dur + 400; t += rr) ev.push({ kind: 'V', t, params: { qt: Math.max(base.qrs + 120, Math.min(rr - 30, 360)) } });
      return { base, events: ev };
    }
    case 'vf':
      return { base: makeBeat({ pAmp: 0 }), events: [], background: [{ kind: 'vf', amp: spec.amp ?? 0.5, seed: seed + 3 }] };
    case 'torsades':
      return { base: makeBeat({ pAmp: 0 }), events: [], background: [{ kind: 'torsades', rate: spec.rate ?? 240, amp: 1.2, periodMs: 2200 }] };
    case 'asystole': {
      const base = makeBeat({});
      const n = spec.pWaves ?? 0;
      if (n > 0) for (let t = 300; t < dur; t += rrOf(n)) ev.push({ kind: 'P', t });
      return { base, events: ev, background: [{ kind: 'wander', amp: 0.04, periodMs: 3000 }] };
    }
    case 'paced': {
      const rr = rrOf(spec.rate);
      const modeP: Partial<BeatParams> = spec.mode === 'AAI' ? { aSpike: 1 } : spec.mode === 'DDD' ? { ...PACED_BEAT, aSpike: 1, pAmp: 1, pr: 160 } : PACED_BEAT;
      const base = makeBeat({ ...modeP, ...spec.beat });
      for (let t = 250; t < dur + 400; t += rr) {
        if (spec.mode !== 'VVI') ev.push({ kind: 'P', t: t - base.pr });
        ev.push({ kind: 'V', t, params: { qt: qtForRR(450, rr) } });
      }
      return { base, events: ev };
    }
  }
  return { base: makeBeat(), events: ev };
}

function backgroundVector(b: Background, t: number): Vec3 {
  switch (b.kind) {
    case 'af': {
      const R = rng(b.seed);
      let x = 0, y = 0, z = 0;
      for (let i = 0; i < 5; i += 1) {
        const f = 5.5 + R() * 3.5, ph = R() * 6.283, a = (0.5 + R()) / 3;
        const s = a * Math.sin(2 * Math.PI * f * (t / 1000) + ph);
        x += s * (R() - 0.5); y += s * (0.4 + R() * 0.4); z += s * (0.6 + R() * 0.4);
      }
      return scale([x, y, z], b.amp * 1.3);
    }
    case 'flutter': {
      const per = 60000 / b.rate;
      const u = (((t % per) + per) % per) / per;
      const saw = u < 0.75 ? 0.5 - u / 0.75 : (u - 0.75) / 0.25 - 0.5; // slow descent, quick return
      return scale(dir(-90, 0.45), -b.amp * saw * 2.2);
    }
    case 'vf': {
      const R = rng(b.seed);
      let v: Vec3 = [0, 0, 0];
      for (let i = 0; i < 6; i += 1) {
        const f = ((b.rate ?? 300) / 60) * (0.6 + R() * 0.8), ph = R() * 6.283;
        const env = 0.6 + 0.4 * Math.sin(2 * Math.PI * (0.3 + R() * 0.4) * (t / 1000) + R() * 6);
        v = add(v, scale(dir(R() * 360, R() * 2 - 1), (b.amp / 2) * env * Math.sin(2 * Math.PI * f * (t / 1000) + ph)));
      }
      return v;
    }
    case 'torsades': {
      const f = b.rate / 60;
      const env = Math.abs(Math.sin((Math.PI * t) / b.periodMs)) * 0.85 + 0.15;
      const turn = (2 * Math.PI * t) / (2 * b.periodMs);
      const d: Vec3 = [Math.cos(turn) * 0.7, Math.sin(turn) * 0.7 + 0.3, -0.3];
      return scale(d, b.amp * env * Math.sin(2 * Math.PI * f * (t / 1000)));
    }
    case 'noise': {
      const R = rng(b.seed * 100003 + Math.floor(t / 4));
      return [b.amp * (R() - 0.5), b.amp * (R() - 0.5), b.amp * (R() - 0.5)];
    }
    case 'wander':
      return scale([0.3, 1, 0.2], b.amp * Math.sin((2 * Math.PI * t) / b.periodMs));
  }
  return [0, 0, 0];
}

/** All 12 leads of a strip at time t. */
function stripLeadsAt(sp: StripSpec, t: number, w: Wiring): Record<Lead, number> {
  const out = Object.fromEntries(LEADS.map((l) => [l, 0])) as Record<Lead, number>;
  let H: Vec3 = [0, 0, 0];
  for (const b of sp.background ?? []) H = add(H, backgroundVector(b, t));
  const bump12 = (k: number) => LEADS.forEach((l) => { out[l] += l === 'aVR' ? -0.75 * k : k; });
  for (const e of sp.events) {
    const p = e.params ? { ...sp.base, ...e.params } : sp.base;
    if (e.kind === 'P') {
      const tp = t - e.t;
      if (tp < -5 || tp > p.pr + 10) continue;
      if (p.aSpike && tp >= -3 && tp < -1) bump12(1.2);
      if (p.pAmp === 0) continue;
      H = add(H, atrialVector(p, tp));
    } else {
      const tv = t - e.t;
      if (tv < -10 || tv > p.qt + 200) continue;
      if (p.local) { const loc = leadsFromVector([0, 0, 0], w, p, tv); LEADS.forEach((l) => { out[l] += loc[l]; }); }
      H = add(H, ventricularVector(p, tv));
      if (p.vSpike && tv >= -3 && tv < -1) bump12(1.6);
    }
  }
  const lv = leadsFromVector(H, w);
  LEADS.forEach((l) => { out[l] += lv[l]; });
  return out;
}

function toStrip(spec: RhythmSpec | StripSpec, durationMs: number, seed: number): StripSpec {
  return 'events' in spec ? spec : rhythmEvents(spec, durationMs, seed);
}
/** Sampled trace of an event strip in one lead. */
export function stripFromSpec(sp: StripSpec, lead: Lead, durationMs: number, dt = 4, w: Wiring = NORMAL_WIRING): Pt[] {
  const d = clamp(durationMs, 100, 60000), step = clamp(dt, 1, 20);
  const pts: Pt[] = [];
  for (let t = 0; t <= d; t += step) pts.push([t, stripLeadsAt(sp, t, w)[lead]]);
  return pts;
}
/** One lead of a rhythm (recipe or prebuilt events), deterministic for a seed. */
export function strip(spec: RhythmSpec | StripSpec, lead: Lead, durationMs: number, seed = 1, dt = 4, w: Wiring = NORMAL_WIRING): Pt[] {
  return stripFromSpec(toStrip(spec, durationMs, seed), lead, durationMs, dt, w);
}
/** All 12 leads of a rhythm over durationMs. */
export function twelveLead(spec: RhythmSpec | StripSpec, durationMs: number, seed = 1, dt = 4, w: Wiring = NORMAL_WIRING): Record<Lead, Pt[]> {
  const sp = toStrip(spec, durationMs, seed);
  const d = clamp(durationMs, 100, 60000), step = clamp(dt, 1, 20);
  const out = Object.fromEntries(LEADS.map((l) => [l, [] as Pt[]])) as Record<Lead, Pt[]>;
  for (let t = 0; t <= d; t += step) {
    const v = stripLeadsAt(sp, t, w);
    LEADS.forEach((l) => out[l].push([t, v[l]]));
  }
  return out;
}

/** SVG path for a trace on ECG paper. x = x0 + (t - t0) * pxPerMs, y = y0 - mV * pxPerMv (clipped at +-clipMv). */
export function tracePath(pts: Pt[], o: { x0: number; y0: number; pxPerMs: number; pxPerMv: number; t0?: number; clipMv?: number }) {
  const t0 = o.t0 ?? 0, c = o.clipMv ?? 6;
  let d = '';
  pts.forEach(([t, v], i) => {
    d += `${i ? 'L' : 'M'}${(o.x0 + (t - t0) * o.pxPerMs).toFixed(1)},${(o.y0 - clamp(v, -c, c) * o.pxPerMv).toFixed(1)}`;
  });
  return d;
}

/* ═══════════════════════════ ECG MATH (sources in content/domains/ecg.ts) */

/** Heart rate (/min) from an RR interval in ms. */
export const rateFromRR = (rrMs: number) => 60000 / clamp(rrMs, 100, 10000);
/** Rate at 25 mm/s from RR counted in large (5 mm) boxes: 300 / boxes; or small (1 mm) boxes: 1500 / boxes. */
export const rateFromBoxes = (boxes: number, size: 'large' | 'small') => (size === 'large' ? 300 : 1500) / clamp(boxes, 0.1, 1000);
/** Six-second method: QRS complexes in 6 s x 10. */
export const sixSecondRate = (qrsCount: number) => clamp(qrsCount, 0, 100) * 10;

/** QTc formulas. qt in ms, RR in ms (converted to s where the formula needs it). */
export const qtcBazett = (qt: number, rr: number) => clamp(qt, 0, 1000) / Math.sqrt(clamp(rr, 200, 4000) / 1000);
export const qtcFridericia = (qt: number, rr: number) => clamp(qt, 0, 1000) / Math.cbrt(clamp(rr, 200, 4000) / 1000);
export const qtcFramingham = (qt: number, rr: number) => clamp(qt, 0, 1000) + 154 * (1 - clamp(rr, 200, 4000) / 1000);
export const qtcHodges = (qt: number, rr: number) => clamp(qt, 0, 1000) + 1.75 * (60000 / clamp(rr, 200, 4000) - 60);
export function qtcAll(qt: number, rr: number) {
  return { bazett: qtcBazett(qt, rr), fridericia: qtcFridericia(qt, rr), framingham: qtcFramingham(qt, rr), hodges: qtcHodges(qt, rr) };
}

/** Frontal QRS axis (deg) from net deflections in I and aVF, exact for the Einthoven triangle:
 *  I = |H| cos(a), aVF = (sqrt3/2) |H| sin(a)  =>  a = atan2(2 aVF / sqrt3, I). */
export function axisFromIaVF(netI: number, netAVF: number) {
  const a = fin(netI), b = fin(netAVF);
  if (a === 0 && b === 0) return 0;
  return normAngle(deg(Math.atan2((2 * b) / SQ3, a)));
}
/** Bedside estimate treating I and aVF as equal-gain orthogonal axes: atan2(aVF, I). */
export function axisQuick(netI: number, netAVF: number) {
  const a = fin(netI), b = fin(netAVF);
  if (a === 0 && b === 0) return 0;
  return normAngle(deg(Math.atan2(b, a)));
}
/** AHA/ACCF/HRS 2009 adult axis categories. */
export function axisLabel(a: number): { label: string; short: 'normal' | 'LAD' | 'RAD' | 'extreme' } {
  const x = normAngle(a);
  if (x >= -30 && x <= 90) return { label: 'Normal axis (-30 to +90 deg)', short: 'normal' };
  if (x < -30 && x >= -90) return { label: x <= -45 ? 'Left axis deviation, marked (-45 to -90 deg; with QRS < 120 ms consider left anterior fascicular block)' : 'Left axis deviation, moderate (-30 to -45 deg)', short: 'LAD' };
  if (x > 90 && x <= 180) return { label: x >= 120 ? 'Right axis deviation, marked (+120 to +180 deg)' : 'Right axis deviation, moderate (+90 to +120 deg)', short: 'RAD' };
  return { label: 'Extreme axis (-90 to -180 deg, "northwest")', short: 'extreme' };
}

/** Sokolow-Lyon: S in V1 + larger R in V5 or V6 (mm). Positive at >= 35 mm. */
export function sokolowLyon(sV1: number, rV5: number, rV6: number) {
  const v = Math.abs(fin(sV1)) + Math.max(fin(rV5), fin(rV6));
  return { mm: v, positive: v >= 35 };
}
/** Cornell voltage: R in aVL + S in V3 (mm). LVH if > 28 mm (men) or > 20 mm (women). */
export function cornellVoltage(rAVL: number, sV3: number, female: boolean) {
  const v = fin(rAVL) + Math.abs(fin(sV3));
  return { mm: v, limit: female ? 20 : 28, positive: v > (female ? 20 : 28) };
}
/** Cornell product: (RaVL + SV3, + 8 mm in women) x QRS duration (ms). LVH if > 2440 mm*ms. */
export function cornellProduct(rAVL: number, sV3: number, qrsMs: number, female: boolean) {
  const v = (fin(rAVL) + Math.abs(fin(sV3)) + (female ? 8 : 0)) * clamp(qrsMs, 0, 300);
  return { product: v, positive: v > 2440 };
}
/** Romhilt-Estes point score (1968). >= 5 definite LVH, 4 probable. */
export function romhiltEstes(i: { amplitude: boolean; stStrain: 'none' | 'noDig' | 'onDig'; lae: boolean; lad: boolean; qrsWide: boolean; intrinsicoid: boolean }) {
  const items = [
    { k: 'Amplitude: largest limb-lead R or S >= 20 mm, or S V1/V2 >= 30 mm, or R V5/V6 >= 30 mm', pts: i.amplitude ? 3 : 0, max: 3 },
    { k: 'ST-T "strain" (3 without digitalis, 1 with)', pts: i.stStrain === 'noDig' ? 3 : i.stStrain === 'onDig' ? 1 : 0, max: 3 },
    { k: 'Left atrial abnormality: terminal negative P in V1 >= 1 mm deep and >= 40 ms', pts: i.lae ? 3 : 0, max: 3 },
    { k: 'Left axis deviation -30 deg or more negative', pts: i.lad ? 2 : 0, max: 2 },
    { k: 'QRS duration >= 90 ms', pts: i.qrsWide ? 1 : 0, max: 1 },
    { k: 'Intrinsicoid deflection in V5/V6 >= 50 ms', pts: i.intrinsicoid ? 1 : 0, max: 1 },
  ];
  const total = items.reduce((s, x) => s + x.pts, 0);
  return { items, total, verdict: total >= 5 ? 'Definite LVH (5 points or more)' : total === 4 ? 'Probable LVH (4 points)' : 'Not LVH by Romhilt-Estes (3 points or fewer)' };
}

/** Original Sgarbossa (1996) for MI in LBBB: concordant STE >= 1 mm (5), concordant STD >= 1 mm in V1-V3 (3),
 *  discordant STE >= 5 mm (2). >= 3 points = specific for MI. */
export function sgarbossaPoints(concordantSTE: boolean, concordantSTDV1toV3: boolean, discordantSTE5: boolean) {
  const total = (concordantSTE ? 5 : 0) + (concordantSTDV1toV3 ? 3 : 0) + (discordantSTE5 ? 2 : 0);
  return { total, positive: total >= 3 };
}
/** Smith ST/S ratio for one lead: ST deviation at the J point divided by the S (or R) amplitude, both signed.
 *  In a lead with a negative QRS: STE (+) / S (-) gives a negative ratio. */
export function smithRatio(stMm: number, sOrRMm: number) {
  const d = fin(sOrRMm);
  if (d === 0) return 0;
  return fin(stMm) / d;
}
/** Smith-modified Sgarbossa (2012): positive if concordant STE >= 1 mm in >= 1 lead, or concordant STD >= 1 mm
 *  in >= 1 of V1-V3, or excessively discordant STE (STE >= 1 mm and ST/S <= -0.25) in >= 1 lead. */
export function smithModifiedSgarbossa(i: { concordantSTE: boolean; concordantSTDV1toV3: boolean; minRatio: number; anyDiscordantSTE1: boolean }) {
  const ratioHit = i.anyDiscordantSTE1 && fin(i.minRatio) <= -0.25;
  return { positive: i.concordantSTE || i.concordantSTDV1toV3 || ratioHit, ratioHit };
}

/** ECG pattern typically described at a serum potassium (teaching sequence; ECG is insensitive and thresholds vary). */
export function kEcgStage(k: number): { stage: string; changes: string[] } {
  const x = clamp(k, 1, 10);
  if (x < 2.5) return { stage: 'Severe hypokalemia', changes: ['ST depression', 'Flat or inverted T', 'Prominent U waves (U taller than T)', 'Apparent QT (really QU) prolongation', 'Risk of torsades and ventricular arrhythmias'] };
  if (x < 3.5) return { stage: 'Hypokalemia', changes: ['T flattening', 'U waves in V2-V3', 'Mild ST depression'] };
  if (x <= 5.5) return { stage: 'Normal range for ECG purposes', changes: ['No potassium-related change'] };
  if (x < 6.5) return { stage: 'Mild-moderate hyperkalemia', changes: ['Tall, narrow, peaked (tented) T waves, best in V2-V4'] };
  if (x < 7.5) return { stage: 'Moderate-severe hyperkalemia', changes: ['Peaked T', 'PR prolongation', 'P flattening'] };
  if (x < 8.5) return { stage: 'Severe hyperkalemia', changes: ['P waves lost', 'QRS widening', 'Bradycardia, junctional or idioventricular rhythm'] };
  return { stage: 'Life-threatening hyperkalemia', changes: ['QRS merges with T: sine-wave pattern', 'VF, asystole or PEA'] };
}

/** Beat parameters that mimic serum potassium (teaching model). */
export function potassiumBeat(k: number): Partial<BeatParams> {
  const x = clamp(k, 1.5, 9);
  if (x < 3.5) {
    const d = (3.5 - x) / 2;
    return { tAmp: 0.35 * (1 - 0.75 * d), uAmp: 0.03 + 0.17 * d, st: scale(dir(45, 0.3), -0.06 * d) };
  }
  if (x <= 5.5) return {};
  const h = (x - 5.5) / 3.5;
  const qrs = 90 + Math.max(0, x - 7) * 55;
  return {
    tAmp: 0.35 + 0.9 * Math.min(1, h * 1.6), tPeak: 0.5, tWidth: Math.max(0.3, 0.72 - 0.5 * h),
    pr: 160 + Math.max(0, x - 6.5) * 40, pAmp: Math.max(0, 1 - Math.max(0, x - 6.5) / 1.5),
    qrs, qt: Math.max(qrs + 150, 380 - 30 * h), uAmp: 0,
    qrsAmp: 1.3 - 0.3 * h, septal: x > 7.5 ? 0 : 0.15,
  };
}

/* ═══════════════════════════ PATTERN CATALOG (generated 12-lead teaching patterns)
   Each pattern = beat overrides + rate + which leads carry the diagnosis + criteria text.
   src holds source ids from content/domains/ecg.ts (eg- prefix). */

export type PatternId =
  | 'normal' | 'lvh' | 'rvh' | 'rbbb' | 'lbbb' | 'lafb' | 'lpfb' | 'rbbb-lafb'
  | 'stemi-anterior' | 'stemi-inferior' | 'stemi-lateral' | 'stemi-posterior' | 'de-winter' | 'wellens' | 'avr-diffuse'
  | 'pericarditis' | 'early-repol' | 'hyperk' | 'hypok' | 'hyperca' | 'hypoca' | 'digoxin' | 'hypothermia'
  | 'brugada' | 'wpw' | 'arvc' | 'pe' | 'long-qt' | 'hcm' | 'lv-aneurysm' | 'neonate';
export interface Pattern { id: PatternId; name: string; group: 'Normal' | 'Hypertrophy' | 'Conduction' | 'Ischemia' | 'Mimics' | 'Metabolic' | 'Channel/genetic' | 'Other'; rate: number; beat: Partial<BeatParams>; leads: Lead[]; criteria: string[]; src: string[] }

const ant = (amp: number, t: [number, number, number]): Lobe => ({ w: 'ms', s: t[0], p: t[1], e: t[2], amp, dir: [0, 0, 1] });
export const PATTERNS: Pattern[] = [
  { id: 'normal', name: 'Normal sinus rhythm', group: 'Normal', rate: 72, beat: {}, leads: ['II', 'V1', 'V6'],
    criteria: ['Rate 60-100 /min, P upright in I and II', 'PR 120-200 ms, QRS < 120 ms (adults)', 'Axis -30 to +90 deg', 'R wave grows V1 to V5; transition (R = S) about V3-V4'], src: ['eg-aha-iii', 'eg-aha-iv'] },
  { id: 'lvh', name: 'Left ventricular hypertrophy with strain', group: 'Hypertrophy', rate: 70,
    beat: { qrsAmp: 2.2, zQrs: -0.6, axis: -5, qrs: 104, laP: 2.2, st: scale(dir(-5, -0.6), -0.07), tAmp: 0.32, tAxis: 175, tZ: 0.5 },
    leads: ['V1', 'V5', 'V6', 'aVL', 'V3'], criteria: ['Sokolow-Lyon: S V1 + R V5/V6 >= 35 mm', 'Cornell: R aVL + S V3 > 28 mm (men) / > 20 mm (women)', 'Strain: ST depression and asymmetric T inversion opposite the QRS in V5-V6, I, aVL', 'Left atrial abnormality: deep, wide terminal P in V1'], src: ['eg-casale', 'eg-molloy', 'eg-romhilt'] },
  { id: 'rvh', name: 'Right ventricular hypertrophy', group: 'Hypertrophy', rate: 88,
    beat: { axis: 115, zQrs: 0.55, qrsAmp: 1.5, septal: 0.05, raP: 2.2, pAxis: 75, st: scale(dir(115, 0.55), -0.04), tAmp: -0.3, tAxis: 300, tZ: 0.55 },
    leads: ['V1', 'V2', 'I', 'aVF'], criteria: ['Right axis deviation > +90 deg', 'Dominant R in V1 (R/S > 1), deep S in V5-V6', 'Right atrial abnormality: tall P in II and V1', 'Secondary ST-T changes V1-V3'], src: ['eg-aha-iii'] },
  { id: 'rbbb', name: 'Right bundle branch block', group: 'Conduction', rate: 72,
    beat: { qrs: 140, qrsLobes: [
      { w: 'qrs', s: 0, p: 0.12, e: 0.26, amp: 0.15, dir: dir(180, 0.6) },
      { w: 'qrs', s: 0.06, p: 0.3, e: 0.55, amp: 1.25, dir: dir(55, -0.4) },
      { w: 'qrs', s: 0.5, p: 0.78, e: 1, amp: 0.55, dir: dir(170, 0.75) },
    ], tAxis: 30, tZ: -0.45, tAmp: 0.3 },
    leads: ['V1', 'V2', 'I', 'V6'], criteria: ['QRS >= 120 ms (adults)', "rsR' (M shape) in V1-V2", 'Wide S in I and V6 (> 40 ms or longer than R)', "R-peak time in V1 > 50 ms; T opposite the terminal R' in V1-V3 (secondary)"], src: ['eg-aha-iii'] },
  { id: 'lbbb', name: 'Left bundle branch block', group: 'Conduction', rate: 72,
    beat: { qrs: 150, qrsLobes: [
      { w: 'qrs', s: 0, p: 0.3, e: 0.55, amp: 0.7, dir: dir(-5, -0.55) },
      { w: 'qrs', s: 0.35, p: 0.7, e: 1, amp: 1.35, dir: dir(-15, -0.75) },
    ], st: scale(dir(160, 0.7), 0.09), tAmp: 0.45, tAxis: 165, tZ: 0.65 },
    leads: ['V1', 'V6', 'I', 'aVL'], criteria: ['QRS >= 120 ms; strict (Strauss): >= 140 ms men, >= 130 ms women', 'QS or rS in V1; broad notched R in I, aVL, V5-V6', 'No septal q in I, V5, V6; R-peak time > 60 ms in V5-V6', 'Discordant ST-T (opposite the main QRS) is expected'], src: ['eg-aha-iii', 'eg-strauss'] },
  { id: 'lafb', name: 'Left anterior fascicular block', group: 'Conduction', rate: 70,
    beat: { qrs: 100, axis: -60, qrsLobes: [
      { w: 'qrs', s: 0, p: 0.15, e: 0.32, amp: 0.3, dir: dir(110, 0.3) },
      { w: 'qrs', s: 0.12, p: 0.5, e: 0.9, amp: 1.35, dir: dir(-60, -0.3) },
    ], tAxis: 20 },
    leads: ['I', 'aVL', 'II', 'III', 'aVF'], criteria: ['Axis -45 to -90 deg', 'qR in aVL (and I), rS in II, III, aVF', 'R-peak time in aVL >= 45 ms', 'QRS < 120 ms'], src: ['eg-aha-iii'] },
  { id: 'lpfb', name: 'Left posterior fascicular block', group: 'Conduction', rate: 70,
    beat: { qrs: 100, axis: 120, qrsLobes: [
      { w: 'qrs', s: 0, p: 0.15, e: 0.32, amp: 0.3, dir: dir(-50, 0.3) },
      { w: 'qrs', s: 0.12, p: 0.5, e: 0.9, amp: 1.35, dir: dir(115, -0.3) },
    ], tAxis: 70 },
    leads: ['I', 'aVL', 'III', 'aVF'], criteria: ['Axis +90 to +180 deg (adults)', 'rS in I and aVL; qR in III and aVF', 'QRS < 120 ms', 'Diagnosis of exclusion: rule out RVH, lateral MI, thin body habitus'], src: ['eg-aha-iii'] },
  { id: 'rbbb-lafb', name: 'RBBB with left anterior fascicular block', group: 'Conduction', rate: 72,
    beat: { qrs: 145, qrsLobes: [
      { w: 'qrs', s: 0, p: 0.12, e: 0.26, amp: 0.25, dir: dir(110, 0.5) },
      { w: 'qrs', s: 0.08, p: 0.35, e: 0.6, amp: 1.3, dir: dir(-60, -0.35) },
      { w: 'qrs', s: 0.5, p: 0.78, e: 1, amp: 0.55, dir: dir(170, 0.75) },
    ], tAxis: 10, tZ: -0.45, tAmp: 0.3 },
    leads: ['V1', 'I', 'aVL', 'II', 'aVF'], criteria: ["RBBB (QRS >= 120 ms, rsR' V1)", 'plus axis -45 to -90 deg with qR aVL, rS II/III/aVF', 'AHA 2009 discourages "bifascicular block": name the components', 'With syncope, think intermittent high-grade AV block'], src: ['eg-aha-iii'] },
  { id: 'stemi-anterior', name: 'Anterior STEMI (proximal LAD)', group: 'Ischemia', rate: 92,
    beat: { st: scale(dir(-25, 0.85), 0.27), tAmp: 0.65, tAxis: 0, tZ: 0.8, tWidth: 0.78 },
    leads: ['V1', 'V2', 'V3', 'V4', 'I', 'aVL', 'III'], criteria: ['J-point STE in >= 2 contiguous leads: >= 1 mm, but V2-V3 >= 2 mm men >= 40 y, >= 2.5 mm men < 40 y, >= 1.5 mm women', 'STE V1-V4 (+ I, aVL when proximal)', 'Reciprocal ST depression in III/aVF', 'Hyperacute broad T waves early'], src: ['eg-udmi4'] },
  { id: 'stemi-inferior', name: 'Inferior STEMI (RCA)', group: 'Ischemia', rate: 64,
    beat: { st: scale(dir(108, -0.1), 0.24), tAmp: 0.5, tAxis: 100, tZ: 0 },
    leads: ['II', 'III', 'aVF', 'aVL', 'I'], criteria: ['STE II, III, aVF; STE III > II favors RCA', 'Reciprocal ST depression in aVL (often the first sign)', 'Record V3R-V4R: STE >= 0.5 mm (>= 1 mm men < 30 y) = RV involvement', 'Watch for AV block and hypotension with nitrates in RV infarction'], src: ['eg-udmi4'] },
  { id: 'stemi-lateral', name: 'High lateral STEMI (diagonal / circumflex)', group: 'Ischemia', rate: 80,
    beat: { st: scale(dir(-35, -0.1), 0.22), tAmp: 0.45, tAxis: -20, tZ: 0 },
    leads: ['I', 'aVL', 'III', 'aVF'], criteria: ['STE in I and aVL (± V5-V6)', 'Reciprocal ST depression in III and aVF', 'Small-amplitude STE in aVL still counts if contiguous and new'], src: ['eg-udmi4'] },
  { id: 'stemi-posterior', name: 'Posterior (inferobasal) STEMI', group: 'Ischemia', rate: 78,
    beat: { st: scale(dir(70, -0.95), 0.22), zQrs: 0.2, tAmp: 0.45, tAxis: 50, tZ: 0.6 },
    leads: ['V1', 'V2', 'V3'], criteria: ['Horizontal ST depression V1-V3 with upright T waves', 'Tall broad R in V2 (R/S > 1) as Q waves evolve', 'Confirm with V7-V9: STE >= 0.5 mm (>= 1 mm men < 40 y)', 'Treat as a STEMI equivalent'], src: ['eg-udmi4', 'eg-acc-cp'] },
  { id: 'de-winter', name: 'de Winter T waves (LAD occlusion)', group: 'Ischemia', rate: 84,
    beat: { tAmp: 0.95, tAxis: 30, tZ: 0.75, tPeak: 0.5, tWidth: 0.7, st: scale(dir(-150, -0.2), 0.05),
      local: { V2: [ant(-0.22, [80, 95, 200])], V3: [ant(-0.25, [80, 95, 200])], V4: [ant(-0.22, [80, 95, 200])], V5: [ant(-0.12, [80, 95, 200])] } },
    leads: ['V2', 'V3', 'V4', 'aVR'], criteria: ['Upsloping ST depression > 1 mm at the J point in precordial leads', 'Tall, symmetric, prominent T waves', '0.5-1 mm STE in aVR may be present', 'No precordial STE, yet proximal LAD occlusion: STEMI equivalent'], src: ['eg-acc-cp', 'eg-dewinter'] },
  { id: 'wellens', name: 'Wellens pattern (type B, deep T inversion)', group: 'Ischemia', rate: 70,
    beat: { local: { V2: [{ w: 'st', s: 0.35, p: 0.7, e: 1, amp: -0.85, dir: [0, 0, 1] }], V3: [{ w: 'st', s: 0.35, p: 0.7, e: 1, amp: -0.9, dir: [0, 0, 1] }], V4: [{ w: 'st', s: 0.35, p: 0.7, e: 1, amp: -0.65, dir: [0, 0, 1] }] } },
    leads: ['V2', 'V3', 'V4'], criteria: ['Deep symmetric (type B) or biphasic (type A) T waves in V2-V3, may extend to V6', 'Recent angina, now pain-free', 'No Q waves, little or no STE', 'Critical proximal LAD stenosis: angiography, avoid stress testing'], src: ['eg-acc-cp'] },
  { id: 'avr-diffuse', name: 'STE in aVR with diffuse ST depression', group: 'Ischemia', rate: 104,
    beat: { st: scale(dir(-150, -0.45), 0.17), tAmp: 0.2 },
    leads: ['aVR', 'V1', 'I', 'II', 'V4', 'V5', 'V6'], criteria: ['STE >= 1 mm in aVR (± V1)', 'ST depression >= 1 mm in >= 6 leads (I, II, V4-V6)', 'Usually diffuse subendocardial ischemia: left main / 3-vessel disease or supply-demand', 'Not automatically a STEMI equivalent'], src: ['eg-udmi4', 'eg-acc-cp'] },
  { id: 'pericarditis', name: 'Acute pericarditis', group: 'Mimics', rate: 98,
    beat: { st: scale(dir(50, 0.3), 0.13), prSeg: scale(dir(50, 0.3), -0.05), tAmp: 0.32 },
    leads: ['II', 'V5', 'aVR', 'V1'], criteria: ['Widespread concave STE (not in a coronary territory)', 'PR depression (early), PR elevation and ST depression in aVR', 'No reciprocal depression except aVR/V1', 'Downsloping TP segment (Spodick sign)'], src: ['eg-esc-peri', 'eg-spodick'] },
  { id: 'early-repol', name: 'Early repolarization pattern', group: 'Mimics', rate: 58,
    beat: { extra: [{ w: 'ms', s: 74, p: 92, e: 118, amp: 0.1, dir: dir(40, 0.2) }], st: scale(dir(40, 0.45), 0.035), tAmp: 0.55, tAxis: 40, tZ: 0.45 },
    leads: ['II', 'III', 'aVF', 'V4', 'V5', 'V6'], criteria: ['J-point notch or slur (Jp) >= 0.1 mV in >= 2 contiguous inferior and/or lateral leads (not V1-V3)', 'Rapidly ascending ST after the J point = benign pattern', 'Horizontal/descending ST after the J wave carries worse prognosis', 'Stable over time; no reciprocal change'], src: ['eg-jwave'] },
  { id: 'hyperk', name: 'Hyperkalemia (K about 7.5 mmol/L)', group: 'Metabolic', rate: 60, beat: potassiumBeat(7.6),
    leads: ['V2', 'V3', 'II'], criteria: ['Peaked, narrow, tented T (V2-V4)', 'PR prolongation, P flattening then loss', 'QRS widening, then sine wave', 'Urgent 12-lead ECG at K >= 6.0; IV calcium if ECG changes'], src: ['eg-ukka'] },
  { id: 'hypok', name: 'Hypokalemia (K about 2.3 mmol/L)', group: 'Metabolic', rate: 76, beat: potassiumBeat(2.3),
    leads: ['V2', 'V3', 'II'], criteria: ['T flattening, ST depression', 'Prominent U waves (U > T in V2-V3)', 'QU prolongation: risk of torsades', 'Replace K and Mg'], src: ['eg-diercks', 'eg-drew'] },
  { id: 'hyperca', name: 'Hypercalcemia', group: 'Metabolic', rate: 70, beat: { qt: 300, tWidth: 0.9, tPeak: 0.45 },
    leads: ['II', 'V3'], criteria: ['Short ST segment: T starts right after the QRS', 'Short QT', 'Severe: Osborn-like J waves, bradyarrhythmias'], src: ['eg-diercks'] },
  { id: 'hypoca', name: 'Hypocalcemia', group: 'Metabolic', rate: 70, beat: { qt: 500, tWidth: 0.36 },
    leads: ['II', 'V3'], criteria: ['Long, flat ST segment with a normal-width T', 'QT prolongation from ST lengthening', 'Risk factor for torsades'], src: ['eg-diercks', 'eg-drew'] },
  { id: 'digoxin', name: 'Digoxin effect', group: 'Metabolic', rate: 66, beat: { pr: 210, qt: 340, st: scale(dir(45, 0.25), -0.09), tAmp: 0.08, tWidth: 0.6, tPeak: 0.4 },
    leads: ['V5', 'V6', 'II'], criteria: ['Sagging "scooped" ST depression in leads with tall R', 'Flat or low T, short QT, PR lengthening', 'Effect is not toxicity: toxicity = arrhythmias (PVCs, atrial tachycardia with block, junctional tachycardia, bidirectional VT)'], src: ['eg-ma-dig'] },
  { id: 'hypothermia', name: 'Hypothermia (Osborn J waves)', group: 'Other', rate: 44,
    beat: { qt: 520, pr: 220, extra: [{ w: 'ms', s: 72, p: 98, e: 138, amp: 0.38, dir: dir(55, 0.2) }] },
    leads: ['II', 'V4', 'V5', 'V6'], criteria: ['Osborn (J) wave: positive dome at the J point, larger as temperature falls', 'Sinus bradycardia, long PR, QRS and QT', 'Shivering artifact; AF and VF as temperature falls'], src: ['eg-jwave'] },
  { id: 'brugada', name: 'Brugada type 1 pattern', group: 'Channel/genetic', rate: 72,
    beat: { local: { V1: [ant(0.32, [70, 92, 260]), ant(-0.26, [240, 300, 390])], V2: [ant(0.42, [70, 92, 260]), ant(-0.34, [240, 300, 390])] } },
    leads: ['V1', 'V2'], criteria: ['Coved STE >= 2 mm in >= 1 right precordial lead (V1-V2, 2nd-4th ICS)', 'followed by a negative T wave', 'Type 2 (saddleback) is not diagnostic unless fever or a sodium-channel blocker converts it to type 1', 'Treat fever aggressively'], src: ['eg-jwave'] },
  { id: 'wpw', name: 'Ventricular preexcitation (WPW pattern)', group: 'Conduction', rate: 72,
    beat: { pr: 100, qrs: 135, qrsLobes: [
      { w: 'qrs', s: 0, p: 0.36, e: 0.48, amp: 0.55, dir: dir(65, -0.6), shape: 'ramp' },
      { w: 'qrs', s: 0.32, p: 0.62, e: 0.88, amp: 1.25, dir: dir(55, -0.4) },
      { w: 'qrs', s: 0.75, p: 0.9, e: 1, amp: 0.2, dir: dir(-100, -0.6) },
    ], tAmp: 0.15, tAxis: 200, tZ: 0.6 },
    leads: ['II', 'V1', 'V4', 'I'], criteria: ['PR < 120 ms (adults) / < 90 ms (children)', 'Delta wave: slurred QRS upstroke', 'QRS > 120 ms (adults) / > 90 ms (children)', 'Secondary ST-T changes opposite the delta wave'], src: ['eg-aha-iii'] },
  { id: 'arvc', name: 'Arrhythmogenic RV cardiomyopathy', group: 'Channel/genetic', rate: 70,
    beat: { local: {
      V1: [ant(0.07, [96, 101, 106]), ant(0.06, [110, 115, 120]), { w: 'st', s: 0.3, p: 0.65, e: 1, amp: -0.32, dir: [0, 0, 1] }],
      V2: [ant(0.07, [96, 101, 106]), ant(0.06, [110, 115, 120]), { w: 'st', s: 0.3, p: 0.65, e: 1, amp: -0.6, dir: [0, 0, 1] }],
      V3: [ant(0.05, [96, 101, 106]), { w: 'st', s: 0.3, p: 0.65, e: 1, amp: -0.75, dir: [0, 0, 1] }],
    } },
    leads: ['V1', 'V2', 'V3'], criteria: ['Epsilon wave: reproducible low-amplitude signal between QRS end and T onset in V1-V3 (major)', 'T inversion V1-V3 or beyond, age > 14 y, no complete RBBB (major)', 'Terminal activation duration >= 55 ms in V1-V3 (minor)', 'LBBB-morphology VT with superior axis (major)'], src: ['eg-marcus'] },
  { id: 'pe', name: 'Acute pulmonary embolism (RV strain)', group: 'Other', rate: 116,
    beat: { axis: 95, raP: 1.4, qrs: 108, qrsLobes: [
      { w: 'qrs', s: 0, p: 0.17, e: 0.36, amp: 0.2, dir: dir(-70, 0.3) },
      { w: 'qrs', s: 0.12, p: 0.46, e: 0.76, amp: 1.2, dir: dir(85, -0.25) },
      { w: 'qrs', s: 0.6, p: 0.82, e: 1, amp: 0.4, dir: dir(170, 0.6) },
    ], tAmp: 0.38, tAxis: -5, tZ: -0.75 },
    leads: ['I', 'III', 'V1', 'V2', 'V3'], criteria: ['Sinus tachycardia: the commonest finding', 'T inversion V1-V4 and III (RV strain): specific, insensitive', 'S1Q3T3 in under 5%; 20-25% of ECGs are normal', 'Incomplete/complete RBBB, right axis shift'], src: ['eg-thomson-pe'] },
  { id: 'long-qt', name: 'Long QT', group: 'Channel/genetic', rate: 60, beat: { qt: 540, tWidth: 0.6, tAmp: 0.3 },
    leads: ['II', 'V5'], criteria: ['QTc >= 460 ms women, > 450 ms men is prolonged (AHA 2009)', 'QTc > 500 ms: 2-3-fold torsades risk', 'Measure the longest QT (often V2-V3 or II), tangent method for T end', 'Look for drugs, low K, Mg, Ca, bradycardia'], src: ['eg-aha-iv', 'eg-drew'] },
  { id: 'hcm', name: 'Hypertrophic cardiomyopathy', group: 'Other', rate: 66,
    beat: { qrsAmp: 2.2, septal: 0.6, axis: 20, laP: 1.8, st: scale(dir(20, -0.3), -0.05), tAmp: 0.45, tAxis: 200, tZ: 0.3 },
    leads: ['I', 'aVL', 'V5', 'V6', 'V4'], criteria: ['High voltage (LVH criteria)', 'Deep, narrow "dagger" q waves in I, aVL, V5-V6 (septal hypertrophy)', 'Repolarization changes; giant negative T V2-V5 in apical HCM', 'Left atrial abnormality'], src: ['eg-casale'] },
  { id: 'lv-aneurysm', name: 'Old anterior MI with LV aneurysm', group: 'Ischemia', rate: 74,
    beat: { septal: 0, zQrs: -0.75, qrsLobes: [
      { w: 'qrs', s: 0, p: 0.3, e: 0.6, amp: 0.7, dir: dir(-10, -0.95) },
      { w: 'qrs', s: 0.25, p: 0.55, e: 0.85, amp: 1.0, dir: dir(40, -0.6) },
    ], st: scale(dir(0, 0.85), 0.1), tAmp: 0.12, tZ: 0.4 },
    leads: ['V1', 'V2', 'V3', 'V4'], criteria: ['QS waves V1-V4 with persistent STE weeks after MI', 'Small T waves relative to QRS (low T/QRS ratio) favour aneurysm over acute STEMI', 'Compare with old ECGs; troponin trend and echo decide'], src: ['eg-udmi4'] },
  { id: 'neonate', name: 'Normal neonate (right-ventricular dominance)', group: 'Normal', rate: 140,
    beat: { pr: 100, qrs: 60, qt: 260, axis: 125, zQrs: 0.5, qrsAmp: 1.4, tAxis: 40, tZ: -0.5, tAmp: 0.25 },
    leads: ['V1', 'V6', 'I', 'aVF'], criteria: ['Right axis and tall R in V1 are normal at birth', 'T in V1 is normally negative after the first week; upright T in V1 from then until adolescence suggests RVH', 'Use age-specific normal limits (see Children pillar)'], src: ['eg-rijnbeek'] },
];
export const PATTERN_BY_ID = Object.fromEntries(PATTERNS.map((p) => [p.id, p])) as Record<PatternId, Pattern>;
/** BeatParams for a pattern at its rate (QT kept from the pattern if given, else Fridericia-scaled from QTc 410). */
export function patternBeat(id: PatternId, overrides: Partial<BeatParams> = {}): BeatParams {
  const pt = PATTERN_BY_ID[id] ?? PATTERNS[0];
  const qt = pt.beat.qt ?? qtForRR(410, 60000 / pt.rate);
  return makeBeat({ qt, ...pt.beat, ...overrides });
}
/** A sinus StripSpec for a pattern (12-lead ready). */
export function patternStrip(id: PatternId, overrides: Partial<BeatParams> = {}, rate?: number): StripSpec {
  const pt = PATTERN_BY_ID[id] ?? PATTERNS[0];
  const b = patternBeat(id, overrides);
  const r = clamp(rate ?? pt.rate, 30, 220);
  const rr = 60000 / r;
  const ev: StripEvent[] = [];
  for (let t = b.pr + 80; t < 11000; t += rr) {
    if (b.pAmp !== 0 || b.aSpike) ev.push({ kind: 'P', t: t - b.pr });
    ev.push({ kind: 'V', t });
  }
  return { base: b, events: ev };
}

/* ═══════════════════════════ SELF-TESTS (hand-worked) */
export const TESTS: SelfTest[] = [
  // QT 400 ms at HR 75 (RR 800 ms = 0.8 s): sqrt(0.8) = 0.8944 -> 447.2; cbrt(0.8) = 0.9283 -> 430.9
  ['ECG Bazett QT 400 RR 800', qtcBazett(400, 800), 447.2, 0.2],
  ['ECG Fridericia QT 400 RR 800', qtcFridericia(400, 800), 430.9, 0.2],
  // Framingham: 400 + 154 x (1 - 0.8) = 430.8 ; Hodges: 400 + 1.75 x (75 - 60) = 426.25
  ['ECG Framingham QT 400 RR 800', qtcFramingham(400, 800), 430.8, 0.05],
  ['ECG Hodges QT 400 HR 75', qtcHodges(400, 800), 426.25, 0.05],
  // At HR 120 (RR 500): Bazett 320/sqrt(0.5) = 452.5 (over-corrects); Fridericia 320/0.7937 = 403.2
  ['ECG Bazett QT 320 RR 500', qtcBazett(320, 500), 452.5, 0.2],
  ['ECG Fridericia QT 320 RR 500', qtcFridericia(320, 500), 403.2, 0.2],
  // Axis: I = +5, aVF = +5 -> atan2(10/sqrt3, 5) = atan(1.1547) = 49.1 deg ; quick estimate 45
  ['ECG axis exact I+5 aVF+5', axisFromIaVF(5, 5), 49.1, 0.1],
  ['ECG axis quick I+5 aVF+5', axisQuick(5, 5), 45, 0.01],
  // I = -4, aVF = +6: exact atan2(6.928, -4) = 120.0 deg
  ['ECG axis exact I-4 aVF+6', axisFromIaVF(-4, 6), 120.0, 0.1],
  ['ECG rate RR 750 ms', rateFromRR(750), 80, 0.001],
  ['ECG rate 4 large boxes', rateFromBoxes(4, 'large'), 75, 0.001],
  ['ECG rate 20 small boxes', rateFromBoxes(20, 'small'), 75, 0.001],
  // Sokolow-Lyon: S V1 15 + max(R V5 22, R V6 18) = 37 mm
  ['ECG Sokolow-Lyon 15+22', sokolowLyon(15, 22, 18).mm, 37, 0.001],
  // Cornell product (woman): (RaVL 10 + SV3 12 + 8) x 100 ms = 3000 mm*ms
  ['ECG Cornell product woman', cornellProduct(10, 12, 100, true).product, 3000, 0.001],
  // Smith ratio: STE 3 mm over an S of -10 mm = -0.30 (<= -0.25 positive)
  ['ECG Smith ST/S ratio', smithRatio(3, -10), -0.3, 0.0001],
  // Generator consistency: Einthoven's law I + III = II at 40 ms into the default QRS
  ['ECG generator Einthoven I+III-II', beat(DEFAULT_BEAT, 'I', 40) + beat(DEFAULT_BEAT, 'III', 40) - beat(DEFAULT_BEAT, 'II', 40), 0, 1e-9],
  // Goldberger: aVR + aVL + aVF = 0
  ['ECG generator aVR+aVL+aVF', beat(DEFAULT_BEAT, 'aVR', 40) + beat(DEFAULT_BEAT, 'aVL', 40) + beat(DEFAULT_BEAT, 'aVF', 40), 0, 1e-9],
  // Generated axis: an axis-60 beat measures about +60 deg from its net I and aVF QRS areas
  ['ECG generator axis 60 recovered', axisFromIaVF(measureBeat(DEFAULT_BEAT, 'I').area, measureBeat(DEFAULT_BEAT, 'aVF').area), 60, 4],
];
