import type { SelfTest } from './types';
import * as E from './ecg';

/* ═══════════════════════════════════════════════════════════════════════════════════════════
   RHYTHM DOMAIN MATH (domain rhythm, sources rh-*). Pure, deterministic, no React.
   Builds on the ECG generator in ./ecg (StripSpec events + backgrounds) and adds:
   - a ladder model (atria / AV junction / ventricles) for every generated rhythm
   - tachycardia, AV-block and pacemaker rhythm builders
   - wide-complex tachycardia measurements (Brugada 1991, Vereckei 2008 aVR)
   - CHA2DS2-VASc, CHA2DS2-VA, HAS-BLED, Cockcroft-Gault, DOAC label dosing
   - Wenckebach RR arithmetic
   ═══════════════════════════════════════════════════════════════════════════════════════════ */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
const clamp = E.clamp;

/* ───────────── ladder model */
export type Origin = 'sinus' | 'atrial' | 'junction' | 'ventricle' | 'paced' | 'reentry';
/** One activation drawn on the ladder. a = atrial activation (P onset), v = QRS onset, both ms.
 *  dir ante: atria -> AV -> ventricles; retro: ventricles -> atria; blockedAt: fraction of the AV tier reached. */
export interface Rung {
  a?: number; v?: number; origin: Origin;
  path?: 'node' | 'pathway';
  dir: 'ante' | 'retro' | 'none' | 'reentry';
  blockedAt?: number;
  tag?: 'PAC' | 'PVC' | 'fusion' | 'capture' | 'escape' | 'dropped' | 'flutter' | 'f' | 'echo';
  /** for AV nodal reentry: time the impulse entered the slow pathway */
  from?: number;
}
export interface RhythmBuild {
  sp: E.StripSpec;
  ladder: Rung[];
  /** "show me why" marks above the strip */
  marks: { t: number; text: string; color?: string }[];
  /** one-line caption for the ladder */
  note: string;
}

const P_COL = 'hsl(215 75% 55%)';
const F_COL = 'hsl(265 60% 58%)';
const W_COL = 'hsl(0 70% 52%)';
const G_COL = 'hsl(150 60% 40%)';

const RETRO_P: Partial<E.BeatParams> = { pAxis: -90, pAmp: 0.8 };
const NARROW = (rr: number): Partial<E.BeatParams> => ({ qt: E.qtForRR(410, rr) });
const VT_BEAT = (rr: number): Partial<E.BeatParams> => ({ ...E.PVC_BEAT, qrs: 170, qt: Math.max(290, Math.min(rr - 30, 380)) });
/** Fusion: part sinus-conducted, part ventricular. */
const FUSION_BEAT: Partial<E.BeatParams> = {
  qrs: 125, qt: 380, septal: 0, terminal: 0, qrsLobes: [
    { w: 'qrs', s: 0.05, p: 0.4, e: 0.75, amp: 0.75, dir: E.dir(60, -0.35) },
    { w: 'qrs', s: 0.2, p: 0.6, e: 1, amp: 0.95, dir: E.dir(-80, 0.6) },
  ], tAmp: -0.2, tAxis: 100,
};
/** Fully pre-excited QRS: slurred delta upstroke, wide. */
const PREEXCITED: Partial<E.BeatParams> = {
  qrs: 160, qt: 380, septal: 0, terminal: 0, qrsLobes: [
    { w: 'qrs', s: 0, p: 0.55, e: 0.95, amp: 1.6, dir: E.dir(80, 0.55), shape: 'ramp' },
  ], tAmp: -0.4, tAxis: -100, tZ: -0.4,
};

export type TachyId =
  | 'sinus' | 'sinusArr' | 'pac' | 'bigeminy' | 'avnrt' | 'avrtO' | 'avrtA' | 'fl21' | 'fl41' | 'flVar'
  | 'af' | 'mat' | 'at' | 'vt' | 'pvt' | 'tdp' | 'vf' | 'aivr' | 'preAf';

export interface RhythmInfo { id: TachyId; name: string; rate: [number, number, number]; regular: 'regular' | 'irregular' | 'regularly irregular'; qrs: 'narrow' | 'wide' | 'none'; clues: string[] }

export const TACHY_LIST: RhythmInfo[] = [
  { id: 'sinus', name: 'Sinus rhythm / sinus tachycardia', rate: [50, 160, 75], regular: 'regular', qrs: 'narrow', clues: ['Upright P in II before every QRS, constant PR', 'Rate rises and falls gradually (warm-up, cool-down)', 'Above 100 /min it is sinus tachycardia: treat the cause'] },
  { id: 'sinusArr', name: 'Sinus arrhythmia', rate: [50, 100, 70], regular: 'irregular', qrs: 'narrow', clues: ['Same sinus P before every QRS, constant PR', 'PP lengthens and shortens with breathing', 'Normal in children and young adults'] },
  { id: 'pac', name: 'Premature atrial complexes', rate: [55, 110, 75], regular: 'irregular', qrs: 'narrow', clues: ['Early beat preceded by a P of different shape', 'Narrow QRS (unless aberrant)', 'Pause after it is less than compensatory: the sinus node is reset'] },
  { id: 'bigeminy', name: 'Ventricular bigeminy (PVCs)', rate: [55, 110, 75], regular: 'regularly irregular', qrs: 'wide', clues: ['Every second beat is early, wide, without a P', 'T wave opposite the QRS', 'Full compensatory pause: the sinus P after it meets a refractory AV node'] },
  { id: 'avnrt', name: 'Typical AVNRT', rate: [140, 250, 180], regular: 'regular', qrs: 'narrow', clues: ['Regular narrow tachycardia, abrupt onset after a PAC with a long PR', 'No visible P: the retrograde P sits at the end of the QRS', 'Pseudo r\' in V1, pseudo S in II, III, aVF (very short RP)'] },
  { id: 'avrtO', name: 'Orthodromic AVRT', rate: [140, 250, 190], regular: 'regular', qrs: 'narrow', clues: ['Regular narrow tachycardia', 'Retrograde P in the ST segment: RP > 90 ms but shorter than PR (short RP)', 'Down the AV node, up the accessory pathway'] },
  { id: 'avrtA', name: 'Antidromic AVRT', rate: [150, 250, 200], regular: 'regular', qrs: 'wide', clues: ['Regular wide tachycardia: fully pre-excited QRS', 'Down the accessory pathway, up the AV node', 'Looks like VT: treat as VT if unsure'] },
  { id: 'fl21', name: 'Atrial flutter with 2:1 block', rate: [130, 175, 150], regular: 'regular', qrs: 'narrow', clues: ['Ventricular rate near 150 /min: think flutter', 'Sawtooth F waves in II, III, aVF; one F wave hides in the QRS or T', 'Typical (counterclockwise) flutter: negative F waves inferiorly'] },
  { id: 'fl41', name: 'Atrial flutter with 4:1 block', rate: [65, 90, 75], regular: 'regular', qrs: 'narrow', clues: ['Four sawtooth F waves per QRS', 'Atrial rate about 300 /min', 'No isoelectric baseline between F waves in the inferior leads'] },
  { id: 'flVar', name: 'Atrial flutter with variable block', rate: [80, 130, 100], regular: 'irregular', qrs: 'narrow', clues: ['Irregular ventricular rhythm but organised sawtooth atrial activity', 'Ratios change (2:1, 3:1, 4:1)', 'Not AF: the F waves are identical and regular'] },
  { id: 'af', name: 'Atrial fibrillation', rate: [50, 170, 110], regular: 'irregular', qrs: 'narrow', clues: ['Irregularly irregular RR intervals', 'No P waves; fibrillatory baseline (f waves)', 'Narrow QRS unless aberrancy or pre-excitation'] },
  { id: 'mat', name: 'Multifocal atrial tachycardia', rate: [100, 140, 115], regular: 'irregular', qrs: 'narrow', clues: ['At least three different P-wave shapes', 'Varying PR and PP intervals, isoelectric baseline between P waves', 'Treat the lung disease, hypoxemia, magnesium and potassium'] },
  { id: 'at', name: 'Focal atrial tachycardia', rate: [120, 220, 160], regular: 'regular', qrs: 'narrow', clues: ['Regular, abnormal P axis before each QRS', 'Long RP (P closer to the next QRS)', 'AV block can occur without stopping it'] },
  { id: 'vt', name: 'Monomorphic VT with AV dissociation, capture and fusion', rate: [120, 220, 160], regular: 'regular', qrs: 'wide', clues: ['Regular wide tachycardia', 'P waves march through independently (AV dissociation)', 'A capture beat (narrow) and a fusion beat (intermediate) prove VT'] },
  { id: 'pvt', name: 'Polymorphic VT (normal QT)', rate: [180, 280, 220], regular: 'irregular', qrs: 'wide', clues: ['Wide QRS changing shape beat to beat', 'Normal QT before the run: think ischemia', 'Sustained: unsynchronized shock'] },
  { id: 'tdp', name: 'Torsades de pointes', rate: [180, 280, 230], regular: 'irregular', qrs: 'wide', clues: ['Long QT in the sinus beats', 'Short-long-short onset: PVC, pause, PVC on the T', 'QRS axis twists around the baseline; IV magnesium'] },
  { id: 'vf', name: 'Ventricular fibrillation', rate: [250, 400, 300], regular: 'irregular', qrs: 'none', clues: ['Chaotic undulations, no identifiable QRS', 'No pulse: defibrillate now', 'Coarse VF becomes fine VF with time'] },
  { id: 'aivr', name: 'Accelerated idioventricular rhythm', rate: [50, 110, 75], regular: 'regular', qrs: 'wide', clues: ['Wide regular rhythm 50-110 /min', 'Competes with sinus: fusion beats at the handover', 'Common after reperfusion; usually benign, no antiarrhythmic needed'] },
  { id: 'preAf', name: 'Pre-excited AF (WPW)', rate: [150, 300, 220], regular: 'irregular', qrs: 'wide', clues: ['Irregularly irregular, very fast, wide QRS', 'QRS width varies beat to beat (degree of pre-excitation)', 'No AV nodal blockers or IV amiodarone: cardioversion or procainamide'] },
];
export const TACHY_BY_ID = Object.fromEntries(TACHY_LIST.map((r) => [r.id, r])) as Record<TachyId, RhythmInfo>;

/** Build a rhythm from the list, deterministic for (id, rate, seed). */
export function buildTachy(id: TachyId, rateIn: number, durationMs = 10000, seed = 1): RhythmBuild {
  const info = TACHY_BY_ID[id] ?? TACHY_LIST[0];
  const rate = clamp(fin(rateIn, info.rate[2]), info.rate[0], info.rate[1]);
  const R = E.rng(seed);
  const dur = clamp(durationMs, 2000, 30000) + 500;
  const ev: E.StripEvent[] = [];
  const lad: Rung[] = [];
  const marks: RhythmBuild['marks'] = [];
  const base = E.makeBeat();
  const rr = 60000 / rate;
  const bg: E.Background[] = [];
  let note = '';
  const conducted = (a: number, pr = base.pr, extra: Partial<E.BeatParams> = {}, tag?: Rung['tag'], origin: Origin = 'sinus') => {
    ev.push({ kind: 'P', t: a, params: extra }, { kind: 'V', t: a + pr, params: { ...NARROW(rr), ...extra } });
    lad.push({ a, v: a + pr, origin, dir: 'ante', path: 'node', tag });
  };
  switch (info.id) {
    case 'sinus': {
      for (let a = 150; a < dur; a += rr) conducted(a);
      note = 'Every sinus impulse crosses the AV node with the same delay.';
      break;
    }
    case 'sinusArr': {
      let a = 150, k = 0;
      while (a < dur) { conducted(a); a += rr * (1 + 0.22 * Math.sin(k * 0.9)); k += 1; }
      note = 'The sinus rate cycles with respiration; conduction is unchanged.';
      break;
    }
    case 'pac': {
      let a = 150, k = 0;
      while (a < dur) {
        k += 1;
        if (k % 4 === 0) {
          const e = a - rr * 0.38;
          conducted(e, 170, { pAxis: 10, pAmp: 0.7 }, 'PAC', 'atrial');
          marks.push({ t: e + 40, text: "P'", color: P_COL });
          a = e + rr; // sinus node reset
        } else { conducted(a); a += rr; }
      }
      note = 'The early ectopic atrial beat resets the sinus node: the pause after it is less than compensatory.';
      break;
    }
    case 'bigeminy': {
      let a = 150, k = 0;
      while (a < dur) {
        k += 1;
        if (k % 2 === 0) {
          const v = a + base.pr - rr * 0.42;
          ev.push({ kind: 'V', t: v, params: E.PVC_BEAT, label: 'PVC' });
          lad.push({ v, origin: 'ventricle', dir: 'none', tag: 'PVC' });
          ev.push({ kind: 'P', t: a });
          lad.push({ a, origin: 'sinus', dir: 'ante', path: 'node', blockedAt: 0.45 });
          marks.push({ t: v + 60, text: 'PVC', color: W_COL });
        } else conducted(a);
        a += rr;
      }
      note = 'The sinus P after each PVC meets an AV node still refractory from concealed retrograde conduction: full compensatory pause.';
      break;
    }
    case 'avnrt': {
      for (let i = 0; i < 2; i += 1) conducted(150 + i * 900);
      const trig = 150 + 2 * 900 - 300;
      ev.push({ kind: 'P', t: trig, params: { pAxis: 30, pAmp: 0.8 } });
      let v = trig + 300;
      lad.push({ a: trig, v, origin: 'atrial', dir: 'ante', path: 'node', tag: 'PAC' });
      marks.push({ t: trig + 40, text: 'PAC, long PR', color: P_COL });
      let prev = v - 40;
      while (v < dur) {
        ev.push({ kind: 'V', t: v, params: NARROW(rr) });
        ev.push({ kind: 'P', t: v + base.qrs - 45, params: RETRO_P });
        lad.push({ v, a: v + 20, origin: 'reentry', dir: 'reentry', path: 'node', from: prev });
        prev = v + 20;
        v += rr;
      }
      marks.push({ t: trig + 300 + rr * 2 + base.qrs, text: "pseudo r'/S", color: F_COL });
      note = 'Down the slow pathway, up the fast pathway: atria and ventricles fire almost together (RP < 70 ms).';
      break;
    }
    case 'avrtO': {
      for (let i = 0; i < 2; i += 1) conducted(150 + i * 900, 160);
      const pac = 1680;
      ev.push({ kind: 'P', t: pac, params: { pAxis: 40, pAmp: 0.8 } });
      let v = pac + 200;
      lad.push({ a: pac, v, origin: 'atrial', dir: 'ante', path: 'node', tag: 'PAC' });
      const rp = Math.min(140, rr * 0.4);
      while (v < dur) {
        ev.push({ kind: 'V', t: v, params: NARROW(rr) });
        ev.push({ kind: 'P', t: v + rp, params: RETRO_P });
        lad.push({ v, a: v + rp, origin: 'ventricle', dir: 'retro', path: 'pathway' });
        if (v + rr < dur) lad.push({ a: v + rp, v: v + rr, origin: 'atrial', dir: 'ante', path: 'node', tag: 'echo' });
        v += rr;
      }
      marks.push({ t: pac + 200 + rr + rp + 30, text: 'retro P', color: P_COL });
      note = 'Macro-reentry: AV node down (narrow QRS), accessory pathway up; the retrograde P sits in the ST segment.';
      break;
    }
    case 'avrtA': {
      let v = 200;
      const rp = rr * 0.55;
      while (v < dur) {
        ev.push({ kind: 'V', t: v, params: { ...PREEXCITED, qt: Math.min(rr - 20, 360) } });
        ev.push({ kind: 'P', t: v + rp, params: RETRO_P });
        lad.push({ v, a: v + rp, origin: 'ventricle', dir: 'retro', path: 'node' });
        if (v + rr < dur) lad.push({ a: v + rp, v: v + rr, origin: 'atrial', dir: 'ante', path: 'pathway' });
        v += rr;
      }
      marks.push({ t: 260, text: 'pre-excited QRS', color: W_COL });
      note = 'Accessory pathway down (fully pre-excited wide QRS), AV node up.';
      break;
    }
    case 'fl21': case 'fl41': case 'flVar': {
      const ar = id === 'fl21' ? clamp(rate * 2, 250, 350) : id === 'fl41' ? clamp(rate * 4, 250, 350) : 300;
      const per = 60000 / ar;
      bg.push({ kind: 'flutter', rate: ar, amp: 0.15 });
      const ratios = id === 'flVar' ? [2, 4, 3, 2, 4, 2, 3] : [id === 'fl21' ? 2 : 4];
      let k = 1, n = 0;
      for (let i = 1; i * per < dur; i += 1) {
        const a = i * per;
        if (i === k) {
          const ratio = ratios[n % ratios.length];
          const v = a + 0.6 * per + 70;
          ev.push({ kind: 'V', t: v, params: { ...NARROW(per * ratio), pAmp: 0 } });
          lad.push({ a, v, origin: 'atrial', dir: 'ante', path: 'node', tag: 'flutter' });
          k += ratio;
          n += 1;
        } else lad.push({ a, origin: 'atrial', dir: 'ante', path: 'node', blockedAt: 0.5, tag: 'flutter' });
        if (i < 6) marks.push({ t: a + per * 0.4, text: 'F', color: F_COL });
      }
      note = `Atrial macro-reentry at ${Math.round(ar)} /min; the AV node blocks ${id === 'flVar' ? 'a varying number of' : `${ratios[0] - 1} of every ${ratios[0]}`} waves.`;
      return { sp: { base: E.makeBeat({ pAmp: 0 }), events: ev, background: bg }, ladder: lad, marks, note };
    }
    case 'af': case 'preAf': {
      const pre = id === 'preAf';
      bg.push({ kind: 'af', amp: pre ? 0.05 : 0.07, seed: seed + 7 });
      let v = 120 + R() * 200;
      const minRR = pre ? 190 : 280;
      let k = 0;
      while (v < dur) {
        const viaPathway = pre && k % 5 !== 3;
        const params: Partial<E.BeatParams> = pre
          ? { ...PREEXCITED, qrs: viaPathway ? 160 : 110, qt: 330, pAmp: 0 }
          : { ...NARROW(rr), pAmp: 0 };
        ev.push({ kind: 'V', t: v, params });
        lad.push({ a: v - (pre ? 60 : 160), v, origin: 'atrial', dir: 'ante', path: viaPathway ? 'pathway' : 'node', tag: 'f' });
        v += Math.max(minRR, rr * (0.55 + R() * 0.9));
        k += 1;
      }
      marks.push({ t: 60, text: 'f waves, no P', color: F_COL });
      note = pre
        ? 'The accessory pathway does not slow conduction the way the AV node does: AF reaches the ventricles at very high rates with wide, changing QRS.'
        : 'Hundreds of wavelets bombard the AV node; it conducts at random: irregularly irregular.';
      return { sp: { base: E.makeBeat({ pAmp: 0 }), events: ev, background: bg }, ladder: lad, marks, note };
    }
    case 'mat': {
      const shapes: Partial<E.BeatParams>[] = [{ pAxis: 60 }, { pAxis: 10, pAmp: 0.7, laP: 1.6 }, { pAxis: 110, pAmp: 1.1, raP: 1.8 }, { pAxis: -20, pAmp: 0.6 }];
      const prs = [150, 190, 130, 170];
      let a = 120, k = 0;
      while (a < dur) {
        const s = Math.floor(R() * 4);
        conducted(a, prs[s], shapes[s], undefined, 'atrial');
        if (k < 4) marks.push({ t: a + 40, text: `P${s + 1}`, color: P_COL });
        a += rr * (0.75 + R() * 0.5);
        k += 1;
      }
      note = 'Several atrial foci fire in turn: each P shape has its own PR and coupling interval.';
      break;
    }
    case 'at': {
      for (let a = 150; a < dur; a += rr) conducted(a, Math.min(220, 120 + rr * 0.25), { pAxis: -60, pAmp: 0.8 }, undefined, 'atrial');
      marks.push({ t: 150 + rr + 30, text: "P' (inverted in II)", color: P_COL });
      note = 'One ectopic atrial focus; conduction down the AV node is normal (long RP).';
      break;
    }
    case 'vt': {
      const ppSinus = 780;
      const pTimes: number[] = [];
      for (let a = 90; a < dur; a += ppSinus) pTimes.push(a);
      const vEvents: number[] = [];
      for (let v = 200; v < dur; v += rr) vEvents.push(v);
      const capIdx = Math.max(2, Math.floor(vEvents.length * 0.45)), fusIdx = Math.max(capIdx + 3, Math.floor(vEvents.length * 0.75));
      const extraP: number[] = [];
      vEvents.forEach((t, i) => {
        if (i === capIdx) {
          const cap = t - rr * 0.22;
          extraP.push(cap - 150);
          ev.push({ kind: 'V', t: cap, params: NARROW(rr) });
          lad.push({ a: cap - 150, v: cap, origin: 'sinus', dir: 'ante', path: 'node', tag: 'capture' });
          marks.push({ t: cap + 40, text: 'capture', color: G_COL });
          return;
        }
        if (i === fusIdx) {
          extraP.push(t - 150);
          ev.push({ kind: 'V', t, params: FUSION_BEAT });
          lad.push({ a: t - 150, v: t, origin: 'ventricle', dir: 'ante', path: 'node', tag: 'fusion' });
          marks.push({ t: t + 40, text: 'fusion', color: G_COL });
          return;
        }
        ev.push({ kind: 'V', t, params: VT_BEAT(rr) });
        lad.push({ v: t, origin: 'ventricle', dir: 'none' });
      });
      // sinus P waves: skip ones that would sit within 250 ms of the capture/fusion P waves
      pTimes.filter((a) => extraP.every((x) => Math.abs(x - a) > 250)).forEach((a) => {
        ev.push({ kind: 'P', t: a });
        lad.push({ a, origin: 'sinus', dir: 'ante', path: 'node', blockedAt: 0.55 });
      });
      extraP.forEach((a) => ev.push({ kind: 'P', t: a }));
      pTimes.slice(1, 4).forEach((a) => marks.push({ t: a + 50, text: 'P', color: P_COL }));
      note = `VT ${Math.round(rate)} /min from a ventricular focus; sinus P waves (${Math.round(60000 / ppSinus)} /min) march through: AV dissociation.`;
      break;
    }
    case 'pvt': case 'tdp': {
      const long = id === 'tdp';
      const sinRR = 900;
      const qt = long ? 600 : 380;
      conducted(100, 160, { qt });
      conducted(100 + sinRR, 160, { qt });
      let v = 100 + sinRR + 160;
      if (long) {
        const pvc = v + 480;
        ev.push({ kind: 'V', t: pvc, params: E.PVC_BEAT });
        lad.push({ v: pvc, origin: 'ventricle', dir: 'none', tag: 'PVC' });
        const s3 = pvc + 1300;
        ev.push({ kind: 'P', t: s3 - 160 }, { kind: 'V', t: s3, params: { qt: 640 } });
        lad.push({ a: s3 - 160, v: s3, origin: 'sinus', dir: 'ante', path: 'node' });
        marks.push({ t: pvc + 600, text: 'long', color: W_COL });
        v = s3 + 470;
        marks.push({ t: v, text: 'R on T', color: W_COL });
      } else v += 700;
      let i = 0;
      while (v < dur) {
        const env = long ? 0.35 + 0.65 * Math.abs(Math.sin((Math.PI * i) / 9)) : 0.7 + 0.3 * R();
        const sign = long ? (Math.floor(i / 9) % 2 === 0 ? 1 : -1) : 1;
        const ang = long ? -100 + 200 * ((i % 18) / 18) * sign : R() * 360;
        const thisRR = rr * (0.85 + R() * 0.3);
        ev.push({
          kind: 'V', t: v, params: {
            pAmp: 0, qrs: Math.min(200, thisRR * 0.62), qt: Math.max(200, thisRR * 0.95), septal: 0, terminal: 0, uAmp: 0,
            qrsLobes: [{ w: 'qrs', s: 0, p: 0.5, e: 1, amp: 1.5 * env * sign, dir: E.dir(ang, 0.2) }],
            tAmp: 0.5 * env * sign, tAxis: ang + 180, tZ: -0.2, tWidth: 0.9,
          },
        });
        lad.push({ v, origin: 'ventricle', dir: 'none' });
        v += thisRR;
        i += 1;
      }
      note = long ? 'Long QT, a pause, then an early PVC: triggered activity starts polymorphic VT that twists around the baseline.' : 'Normal QT before the run: polymorphic VT from ischemia until proven otherwise.';
      break;
    }
    case 'vf': {
      bg.push({ kind: 'vf', amp: 0.7, seed: seed + 3, rate });
      note = 'No organised ventricular activation: no QRS to synchronise to and no cardiac output.';
      return { sp: { base: E.makeBeat({ pAmp: 0 }), events: [], background: bg }, ladder: [], marks: [{ t: 400, text: 'no QRS', color: W_COL }], note };
    }
    case 'aivr': {
      const sinRR = 60000 / Math.max(45, rate - 8);
      const pTimes: number[] = [];
      for (let a = 100; a < dur; a += sinRR) pTimes.push(a);
      pTimes.forEach((a, i) => {
        ev.push({ kind: 'P', t: a });
        if (i < 2) { ev.push({ kind: 'V', t: a + 160, params: NARROW(sinRR) }); lad.push({ a, v: a + 160, origin: 'sinus', dir: 'ante', path: 'node' }); }
        else lad.push({ a, origin: 'sinus', dir: 'ante', path: 'node', blockedAt: 0.55 });
      });
      const start = (pTimes[1] ?? 100) + 160 + Math.min(rr, sinRR) * 0.92;
      let i = 0;
      for (let t = start; t < dur; t += rr, i += 1) {
        if (i === 0) { ev.push({ kind: 'V', t, params: FUSION_BEAT }); lad.push({ v: t, a: t - 160, origin: 'ventricle', dir: 'ante', path: 'node', tag: 'fusion' }); marks.push({ t: t + 40, text: 'fusion', color: G_COL }); continue; }
        ev.push({ kind: 'V', t, params: { ...E.PVC_BEAT, qt: 420 } });
        lad.push({ v: t, origin: 'ventricle', dir: 'none' });
      }
      note = 'A ventricular focus slightly faster than the sinus node takes over; fusion appears where the two meet.';
      break;
    }
  }
  return { sp: { base, events: ev, background: bg }, ladder: lad, marks, note };
}

/* ───────────── AV block builders */
export type BlockId = 'first' | 'mobitz1' | 'mobitz2' | 'twoToOne' | 'highGrade' | 'chbJ' | 'chbV';
export const BLOCK_LIST: { id: BlockId; name: string; level: string; clues: string[] }[] = [
  { id: 'first', name: 'First-degree AV block', level: 'AV node (usually)', clues: ['Every P conducts', 'PR > 200 ms and constant'] },
  { id: 'mobitz1', name: 'Second-degree Mobitz I (Wenckebach)', level: 'AV node', clues: ['PR lengthens until a P fails to conduct', 'RR shortens before the dropped beat (shrinking increments)', 'Grouped beating; the pause is shorter than two PP'] },
  { id: 'mobitz2', name: 'Second-degree Mobitz II', level: 'His-Purkinje (infranodal)', clues: ['Constant PR before and after the dropped beat', 'Sudden non-conducted P', 'Often with bundle branch block; pacing indicated'] },
  { id: 'twoToOne', name: '2:1 AV block', level: 'Node or infranodal: cannot tell from one strip', clues: ['Every other P conducts', 'No two consecutive conducted PR to compare', 'Narrow QRS with long PR favours the node; wide QRS favours infranodal'] },
  { id: 'highGrade', name: 'High-grade (advanced) AV block', level: 'Usually infranodal', clues: ['Two or more consecutive P waves at a constant rate fail to conduct', 'Some P waves still conduct, with a fixed PR', 'Permanent pacing if not reversible'] },
  { id: 'chbJ', name: 'Third-degree (complete) AV block, junctional escape', level: 'AV node', clues: ['P and QRS independent, atrial rate faster than ventricular', 'Narrow junctional escape, about 35-50 /min', 'PR varies at random; RR regular'] },
  { id: 'chbV', name: 'Third-degree (complete) AV block, ventricular escape', level: 'His-Purkinje', clues: ['P and QRS independent', 'Wide escape 20-40 /min', 'Unreliable escape: pace now'] },
];

/** AV block strip. atrialRate /min; conducted = conducted beats per Wenckebach/Mobitz cycle; incr = first PR increment (Mobitz I). */
export function buildBlock(id: BlockId, o: { atrialRate?: number; pr?: number; incr?: number; conducted?: number; escapeRate?: number } = {}, durationMs = 10000): RhythmBuild {
  const pp = 60000 / clamp(fin(o.atrialRate ?? 80, 80), 40, 150);
  const pr0 = clamp(fin(o.pr ?? 180, 180), 120, 400);
  const dur = clamp(durationMs, 2000, 30000) + 400;
  const ev: E.StripEvent[] = [];
  const lad: Rung[] = [];
  const marks: RhythmBuild['marks'] = [];
  const narrow = { qt: E.qtForRR(420, pp) };
  const wide: Partial<E.BeatParams> = {
    qrs: 140, qt: 440, septal: 0, terminal: 0, qrsLobes: [
      { w: 'qrs', s: 0, p: 0.15, e: 0.32, amp: 0.15, dir: E.dir(180, 0.6) },
      { w: 'qrs', s: 0.1, p: 0.38, e: 0.62, amp: 1.2, dir: E.dir(55, -0.4) },
      { w: 'qrs', s: 0.55, p: 0.8, e: 1, amp: 0.75, dir: E.dir(160, 0.85) },
    ], tAmp: -0.15, tAxis: 70, tZ: -0.6,
  };
  let note = '';
  const P = (a: number) => ev.push({ kind: 'P', t: a });
  const conduct = (a: number, pr: number, params: Partial<E.BeatParams> = narrow) => {
    ev.push({ kind: 'V', t: a + pr, params: { ...params, pr } });
    lad.push({ a, v: a + pr, origin: 'sinus', dir: 'ante', path: 'node' });
  };
  const block = (a: number, at: number) => { lad.push({ a, origin: 'sinus', dir: 'ante', path: 'node', blockedAt: at, tag: 'dropped' }); marks.push({ t: a + 50, text: 'P', color: W_COL }); };
  switch (id) {
    case 'first': {
      const pr = Math.max(240, pr0);
      for (let a = 150; a < dur; a += pp) { P(a); conduct(a, pr); }
      note = `Slow conduction in every beat (PR ${Math.round(pr)} ms) but no dropped beats.`;
      break;
    }
    case 'mobitz1': {
      const n = clamp(Math.round(fin(o.conducted ?? 3, 3)), 2, 7);
      const inc = clamp(fin(o.incr ?? 100, 100), 20, 200);
      let i = 0;
      for (let a = 150; a < dur; a += pp, i += 1) {
        P(a);
        const k = i % (n + 1);
        if (k < n) conduct(a, wenckebachPR(pr0, inc, k)); else block(a, 0.45);
      }
      note = `${n + 1}:${n} Wenckebach: the PR grows by shrinking steps (${Math.round(inc)}, ${Math.round(inc / 2)} ms ...), so RR shortens before the drop.`;
      break;
    }
    case 'mobitz2': {
      const n = clamp(Math.round(fin(o.conducted ?? 3, 3)), 2, 7);
      let i = 0;
      for (let a = 150; a < dur; a += pp, i += 1) {
        P(a);
        if (i % (n + 1) < n) conduct(a, pr0, wide); else block(a, 0.85);
      }
      note = `${n + 1}:${n} Mobitz II: PR constant, sudden block below the His bundle (wide QRS).`;
      break;
    }
    case 'twoToOne': {
      let i = 0;
      for (let a = 150; a < dur; a += pp, i += 1) { P(a); if (i % 2 === 0) conduct(a, pr0); else block(a, 0.6); }
      note = 'Every second P is blocked: the level cannot be read from this strip alone.';
      break;
    }
    case 'highGrade': {
      let i = 0;
      for (let a = 150; a < dur; a += pp, i += 1) { P(a); if (i % 3 === 0) conduct(a, pr0, wide); else block(a, 0.85); }
      note = '3:1 conduction: two consecutive P waves fail to conduct, yet the conducted beats keep a fixed PR.';
      break;
    }
    case 'chbJ': case 'chbV': {
      const ventricular = id === 'chbV';
      const er = clamp(fin(o.escapeRate ?? (ventricular ? 32 : 45), 40), 20, 65);
      const vv = 60000 / er;
      for (let a = 90; a < dur; a += pp) { P(a); lad.push({ a, origin: 'sinus', dir: 'ante', path: 'node', blockedAt: ventricular ? 0.9 : 0.5 }); }
      const esc: Partial<E.BeatParams> = ventricular ? { ...E.PVC_BEAT, qrs: 160, qt: E.qtForRR(440, vv) } : { qt: E.qtForRR(430, vv) };
      for (let v = 400; v < dur; v += vv) {
        ev.push({ kind: 'V', t: v, params: esc });
        lad.push({ v, origin: ventricular ? 'ventricle' : 'junction', dir: 'none', tag: 'escape' });
      }
      marks.push({ t: 400 + vv * 0.5, text: 'P waves march through', color: P_COL });
      note = `No atrial impulse reaches the ventricles; a ${ventricular ? 'ventricular' : 'junctional'} escape fires at ${Math.round(er)} /min.`;
      break;
    }
  }
  return { sp: { base: E.makeBeat(), events: ev }, ladder: lad, marks, note };
}
/** PR of the k-th conducted beat (k = 0 first) in a Wenckebach cycle with halving increments. */
export function wenckebachPR(pr0: number, firstIncrement: number, k: number) {
  return pr0 + 2 * firstIncrement * (1 - Math.pow(0.5, Math.max(0, k)));
}

/* ───────────── pacemaker simulator */
export type PaceMode = 'VVI' | 'AAI' | 'DDD';
export type Underlying = 'sinusBrady' | 'chb' | 'normal' | 'sndAvb' | 'afSlow';
export interface PaceOpts { mode: PaceMode; lowerRate: number; avDelay?: number; underlying: Underlying; noCapture?: boolean; underSense?: boolean; overSense?: boolean }
export interface PaceMarker { t: number; m: 'AS' | 'AP' | 'VS' | 'VP' | 'noise'; captured?: boolean; note?: string }
export interface PaceResult { sp: E.StripSpec; markers: PaceMarker[]; longestRR: number; paced: number; sensed: number }

const PACED_V: Partial<E.BeatParams> = { ...E.PACED_BEAT };
const SPIKE_ONLY: Partial<E.BeatParams> = { qrsLobes: [], vSpike: 1, tAmp: 0, uAmp: 0, pAmp: 0, qrs: 20, qt: 60 };
const ESCAPE_V: Partial<E.BeatParams> = { ...E.PVC_BEAT, qt: 460 };

/** Intrinsic activity before the device acts. */
function intrinsic(u: Underlying, dur: number) {
  const atria: number[] = [], vent: number[] = [];
  if (u === 'afSlow') {
    const R = E.rng(11);
    for (let t = 300; t < dur; t += 900 + R() * 1400) vent.push(t);
    return { atria, vent, conduction: true, af: true, pr: 0 };
  }
  const rateA = u === 'sinusBrady' ? 38 : u === 'sndAvb' ? 36 : u === 'normal' ? 82 : 75;
  for (let t = 120; t < dur; t += 60000 / rateA) atria.push(t);
  const conduction = u === 'sinusBrady' || u === 'normal';
  if (!conduction) for (let t = 900; t < dur; t += 60000 / 30) vent.push(t);
  return { atria, vent, conduction, af: false, pr: 150 };
}

/** Timing simulation of a single- or dual-chamber pacemaker (simplified: 250-300 ms refractory, no upper-rate behaviour, no hysteresis). */
export function simulatePacer(o: PaceOpts, durationMs = 10000): PaceResult {
  const dur = clamp(durationMs, 3000, 20000);
  const lri = 60000 / clamp(fin(o.lowerRate, 60), 30, 120);
  const avd = clamp(fin(o.avDelay ?? 180, 180), 100, 300);
  const ins = intrinsic(o.underlying, dur + 2000);
  const ev: E.StripEvent[] = [];
  const mk: PaceMarker[] = [];
  const noise = o.overSense ? [2600, 2900, 3150, 6400, 6700] : [];
  const vTimes: number[] = [];
  const pushV = (t: number, params: Partial<E.BeatParams>) => { ev.push({ kind: 'V', t, params }); vTimes.push(t); };
  let guard = 0;

  if (o.mode === 'VVI') {
    ins.atria.forEach((a) => ev.push({ kind: 'P', t: a }));
    const intrinsicV = ins.conduction && !ins.af ? ins.atria.map((a) => a + ins.pr) : ins.vent;
    let last = 0;
    while (last < dur && guard++ < 400) {
      const due = last + lri;
      const nextI = intrinsicV.find((x) => x > last + 250);
      const nextN = noise.find((x) => x > last + 250);
      if (nextN !== undefined && nextN < due && (nextI === undefined || nextN < nextI)) {
        mk.push({ t: nextN, m: 'noise', note: 'oversensed signal resets the timer: pause' });
        last = nextN; continue;
      }
      if (nextI !== undefined && nextI < due) {
        pushV(nextI, ins.af ? { pAmp: 0 } : {});
        if (o.underSense) {
          const refractory = due - nextI < 300;
          const cap = !refractory && !o.noCapture;
          mk.push({ t: nextI, m: 'VS', note: 'not sensed by the device' });
          mk.push({ t: due, m: 'VP', captured: cap, note: refractory ? 'spike lands in the refractory period: no capture (functional)' : 'pacing despite an intrinsic beat (undersensing)' });
          if (cap) pushV(due, PACED_V); else ev.push({ kind: 'V', t: due, params: SPIKE_ONLY });
          last = due; continue;
        }
        mk.push({ t: nextI, m: 'VS' }); last = nextI; continue;
      }
      if (o.noCapture) { ev.push({ kind: 'V', t: due, params: SPIKE_ONLY }); mk.push({ t: due, m: 'VP', captured: false, note: 'spike without QRS' }); }
      else { pushV(due, PACED_V); mk.push({ t: due, m: 'VP', captured: true }); }
      last = due;
    }
    if (!ins.conduction && !ins.af) {
      ins.vent.forEach((v) => { if (!vTimes.some((x) => Math.abs(x - v) < 1200)) pushV(v, ESCAPE_V); });
    }
  } else if (o.mode === 'AAI') {
    let last = -lri + 200;
    const conducts = ins.conduction && !ins.af;
    if (ins.af) ins.vent.forEach((v) => pushV(v, { pAmp: 0 }));
    while (last < dur && guard++ < 400) {
      const due = last + lri;
      const nextA = ins.atria.find((x) => x > last + 250);
      if (!ins.af && nextA !== undefined && nextA < due) {
        ev.push({ kind: 'P', t: nextA });
        if (conducts) pushV(nextA + ins.pr, {});
        if (!o.underSense) { mk.push({ t: nextA, m: 'AS' }); last = nextA; continue; }
        mk.push({ t: nextA, m: 'AS', note: 'not sensed by the device' });
      }
      const cap = !o.noCapture && !ins.af;
      ev.push({ kind: 'P', t: due, params: cap ? { aSpike: 1 } : { aSpike: 1, pAmp: 0 } });
      mk.push({ t: due, m: 'AP', captured: cap, note: ins.af ? 'fibrillating atria cannot be captured' : cap ? undefined : 'atrial spike without P' });
      if (cap && conducts) pushV(due + ins.pr, {});
      last = due;
    }
    if (!conducts && !ins.af) ins.vent.forEach((v) => pushV(v, ESCAPE_V));
  } else {
    let lastA = -lri + 200;
    const atria = ins.af ? [] : ins.atria;
    while (lastA < dur && guard++ < 400) {
      const due = lastA + lri;
      const nextA = atria.find((x) => x > lastA + 300);
      let aTime: number; let sensed = false;
      if (nextA !== undefined && nextA < due) { aTime = nextA; sensed = true; ev.push({ kind: 'P', t: aTime }); mk.push({ t: aTime, m: 'AS' }); }
      else { aTime = due; ev.push({ kind: 'P', t: aTime, params: ins.af ? { aSpike: 1, pAmp: 0 } : { aSpike: 1 } }); mk.push({ t: aTime, m: 'AP', captured: !ins.af, note: ins.af ? 'fibrillating atria cannot be captured: use DDI or VVI' : undefined }); }
      const av = sensed ? avd - 20 : avd;
      const intrinsicV = ins.conduction && !ins.af ? aTime + ins.pr : ins.vent.find((x) => x > aTime && x < aTime + av);
      const nextN = noise.find((x) => x > aTime && x < aTime + av + 200);
      if (intrinsicV !== undefined && intrinsicV < aTime + av) {
        pushV(intrinsicV, ins.af ? { pAmp: 0 } : {});
        if (o.underSense) {
          mk.push({ t: intrinsicV, m: 'VS', note: 'not sensed by the device' });
          mk.push({ t: aTime + av, m: 'VP', captured: false, note: 'undersensed: spike lands in the refractory period' });
          ev.push({ kind: 'V', t: aTime + av, params: SPIKE_ONLY });
        } else mk.push({ t: intrinsicV, m: 'VS' });
      } else if (nextN !== undefined) {
        mk.push({ t: nextN, m: 'noise', note: 'oversensing inhibits ventricular pacing: dropped beat' });
      } else if (o.noCapture) {
        ev.push({ kind: 'V', t: aTime + av, params: SPIKE_ONLY }); mk.push({ t: aTime + av, m: 'VP', captured: false, note: 'spike without QRS' });
      } else { pushV(aTime + av, PACED_V); mk.push({ t: aTime + av, m: 'VP', captured: true }); }
      lastA = aTime;
    }
    if (!ins.conduction && !ins.af) ins.vent.forEach((v) => { if (!vTimes.some((x) => Math.abs(x - v) < 1500)) pushV(v, ESCAPE_V); });
  }
  const vs = [...new Set(vTimes)].filter((x) => x <= dur).sort((a, b) => a - b);
  let longest = 0;
  for (let i = 1; i < vs.length; i += 1) longest = Math.max(longest, vs[i] - vs[i - 1]);
  if (vs.length < 2) longest = dur;
  return {
    sp: { base: E.makeBeat(), events: ev.filter((e) => e.t < dur + 200) },
    markers: mk.filter((m) => m.t <= dur).sort((a, b) => a.t - b.t),
    longestRR: longest,
    paced: mk.filter((m) => (m.m === 'VP' || m.m === 'AP') && m.t <= dur).length,
    sensed: mk.filter((m) => (m.m === 'VS' || m.m === 'AS') && m.t <= dur && !m.note).length,
  };
}

/* ───────────── wide-complex tachycardia: generated cases + measurements */
export type WctId = 'vtConcordant' | 'vtRS' | 'svtRbbb' | 'svtLbbb';
export interface WctCase { id: WctId; label: string; truth: 'VT' | 'SVT'; story: string; beat: Partial<E.BeatParams>; avDissociation: boolean; morphology: string }
export const WCT_CASES: WctCase[] = [
  {
    id: 'vtConcordant', label: 'A: 68 y, old anterior MI, 170 /min', truth: 'VT', avDissociation: true,
    story: 'Infarct scar; wide regular tachycardia, BP 104/70 mmHg, alert.',
    morphology: 'Negative concordance V1-V6.',
    beat: { pAmp: 0, qrs: 170, qt: 340, septal: 0, terminal: 0, qrsLobes: [{ w: 'qrs', s: 0, p: 0.55, e: 1, amp: 1.8, dir: E.dir(-150, -0.7) }], tAmp: 0.5, tAxis: 30, tZ: 0.7 },
  },
  {
    id: 'vtRS', label: 'B: 59 y, ischemic cardiomyopathy, 160 /min', truth: 'VT', avDissociation: false,
    story: 'LVEF 30%; palpitations for 1 h, alert, BP 118/76 mmHg.',
    morphology: 'Broad initial R, slow descent to S.',
    beat: {
      pAmp: 0, qrs: 190, qt: 370, septal: 0, terminal: 0, qrsLobes: [
        { w: 'qrs', s: 0, p: 0.45, e: 0.75, amp: 1.0, dir: E.dir(100, 0.55) },
        { w: 'qrs', s: 0.5, p: 0.72, e: 0.98, amp: 1.3, dir: E.dir(-120, -0.6) },
      ], tAmp: 0.4, tAxis: 120, tZ: 0.4,
    },
  },
  {
    id: 'svtRbbb', label: 'C: 24 y, known RBBB, 180 /min', truth: 'SVT', avDissociation: false,
    story: 'Recurrent palpitations since teens, structurally normal heart; baseline ECG shows the same RBBB.',
    morphology: "Typical RBBB: rsR' in V1, qRs with slurred S in V6.",
    beat: {
      pAmp: 0, qrs: 125, qt: 300, septal: 0, terminal: 0, qrsLobes: [
        { w: 'qrs', s: 0, p: 0.1, e: 0.22, amp: 0.22, dir: E.dir(170, 0.7) },
        { w: 'qrs', s: 0.06, p: 0.28, e: 0.5, amp: 1.5, dir: E.dir(50, -0.45) },
        { w: 'qrs', s: 0.45, p: 0.68, e: 1, amp: 0.75, dir: E.dir(170, 0.8) },
      ], tAmp: -0.2, tAxis: 200, tZ: -0.5,
    },
  },
  {
    id: 'svtLbbb', label: 'D: 45 y, rate-related LBBB, 175 /min', truth: 'SVT', avDissociation: false,
    story: 'Narrow QRS at rest; QRS widens only at high rates.',
    morphology: 'Typical LBBB: narrow r and swift S descent in V1, monophasic R in V6.',
    beat: {
      pAmp: 0, qrs: 140, qt: 300, septal: 0, terminal: 0, qrsLobes: [
        { w: 'qrs', s: 0, p: 0.1, e: 0.22, amp: 0.3, dir: E.dir(90, 0.9) },
        { w: 'qrs', s: 0.05, p: 0.38, e: 0.7, amp: 1.3, dir: E.dir(0, -0.75) },
        { w: 'qrs', s: 0.4, p: 0.7, e: 0.98, amp: 0.8, dir: E.dir(-10, -0.5) },
      ], tAmp: 0.4, tAxis: 190, tZ: 0.7,
    },
  },
];

export interface QrsMeasure { rs: boolean; rsMs: number; initialPositive: boolean; initialWidth: number; initialPeak: number; oppositePeak: number; monophasic: boolean; notch: boolean; vi: number; vt: number }
/** Measure one lead of one beat at 1 ms: RS (R >= 0.1 mV then S <= -0.1 mV), RS interval (QRS onset to S nadir),
 *  initial deflection sign and width, notch on a negative-onset downstroke, vi/vt (voltage excursion in the first and last 40 ms). */
export function measureQrs(p: E.BeatParams, lead: E.Lead): QrsMeasure {
  const v: number[] = [];
  for (let t = 0; t <= p.qrs; t += 1) v.push(E.beat(p, lead, t));
  const thr = 0.03;
  let k0 = v.findIndex((x) => Math.abs(x) > thr);
  if (k0 < 0) k0 = 0;
  const initialPositive = v[k0] > 0;
  let k1 = k0;
  while (k1 < v.length && (initialPositive ? v[k1] > 0 : v[k1] < 0)) k1 += 1;
  const initialWidth = k1 - k0;
  const initialPeak = Math.max(0, ...v.slice(k0, k1).map(Math.abs));
  const oppositePeak = Math.max(0, ...v.slice(k1).map((x) => (initialPositive ? -x : x)));
  const monophasic = oppositePeak < 0.05;
  let rIdx = 0, sIdx = 0;
  v.forEach((x, i) => { if (x > v[rIdx]) rIdx = i; if (x < v[sIdx]) sIdx = i; });
  const rs = v[rIdx] >= 0.1 && v[sIdx] <= -0.1 && rIdx < sIdx;
  const rsMs = rs ? sIdx - k0 : 0;
  let notch = false;
  if (!initialPositive) {
    for (let i = k0 + 4; i < sIdx - 4; i += 1) {
      const d1 = v[i] - v[i - 4], d2 = v[i + 4] - v[i];
      if (d1 < -0.01 && d2 > 0.004) { notch = true; break; }
    }
  }
  const span = (a: number, b: number) => { const s = v.slice(Math.max(0, a), Math.min(v.length, b)); return s.length ? Math.max(...s) - Math.min(...s) : 0; };
  const vi = span(k0, k0 + 41);
  const vt = span(v.length - 41, v.length);
  return { rs, rsMs, initialPositive, initialWidth, initialPeak, oppositePeak, monophasic, notch, vi, vt };
}

export interface AlgoStep { q: string; lead: E.Lead[]; answer: boolean; detail: string; verdict?: 'VT' | 'SVT' }
/** Brugada 1991 four steps; steps 1-2 measured on the generated beat, step 3 from the case, step 4 morphology read per case. */
export function brugadaSteps(id: WctId): AlgoStep[] {
  const c = WCT_CASES.find((x) => x.id === id) ?? WCT_CASES[0];
  const p = E.makeBeat(c.beat);
  const pre: E.Lead[] = ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
  const ms = pre.map((l) => ({ l, m: measureQrs(p, l) }));
  const withRS = ms.filter((x) => x.m.rs);
  const steps: AlgoStep[] = [];
  const noRS = withRS.length === 0;
  steps.push({ q: '1. Is an RS complex absent from every precordial lead?', lead: pre, answer: noRS, detail: noRS ? 'No lead from V1 to V6 shows an R followed by an S (concordance).' : `RS present in ${withRS.map((x) => x.l).join(', ')}.`, verdict: noRS ? 'VT' : undefined });
  if (noRS) return steps;
  const longest = withRS.reduce((a, b) => (b.m.rsMs > a.m.rsMs ? b : a));
  const long = longest.m.rsMs > 100;
  steps.push({ q: '2. Is the RS interval longer than 100 ms in any precordial lead?', lead: [longest.l], answer: long, detail: `Longest RS interval (QRS onset to S nadir) ${Math.round(longest.m.rsMs)} ms, in ${longest.l}.`, verdict: long ? 'VT' : undefined });
  if (long) return steps;
  steps.push({ q: '3. Is there AV dissociation?', lead: ['II', 'V1'], answer: c.avDissociation, detail: c.avDissociation ? 'P waves march through independently of the QRS.' : 'No independent P waves seen (absence does not exclude VT).', verdict: c.avDissociation ? 'VT' : undefined });
  if (c.avDissociation) return steps;
  const morphVT = c.truth === 'VT';
  steps.push({ q: '4. Do V1-V2 and V6 meet VT morphology criteria?', lead: ['V1', 'V2', 'V6'], answer: morphVT, detail: c.morphology + (morphVT ? ' Fits VT.' : ' Fits aberrancy.'), verdict: morphVT ? 'VT' : 'SVT' });
  return steps;
}
/** Vereckei 2008 aVR algorithm, measured on the generated beat. */
export function vereckeiSteps(id: WctId): AlgoStep[] {
  const c = WCT_CASES.find((x) => x.id === id) ?? WCT_CASES[0];
  const m = measureQrs(E.makeBeat(c.beat), 'aVR');
  const steps: AlgoStep[] = [];
  const s1 = m.initialPositive && (m.monophasic || m.initialPeak >= m.oppositePeak);
  steps.push({ q: '1. Initial R wave in aVR?', lead: ['aVR'], answer: s1, detail: m.initialPositive ? (s1 ? `QRS starts with a dominant R (${m.initialPeak.toFixed(2)} mV).` : `Only a small initial r (${m.initialPeak.toFixed(2)} mV) before a deeper S.`) : 'QRS in aVR starts negative.', verdict: s1 ? 'VT' : undefined });
  if (s1) return steps;
  const s2 = !m.monophasic && m.initialWidth > 40;
  steps.push({ q: '2. Initial r or q wider than 40 ms?', lead: ['aVR'], answer: s2, detail: m.monophasic ? 'Monophasic QS: no separate initial r or q to time; go on.' : `Initial ${m.initialPositive ? 'r' : 'q'} lasts ${Math.round(m.initialWidth)} ms.`, verdict: s2 ? 'VT' : undefined });
  if (s2) return steps;
  steps.push({ q: '3. Notch on the initial downstroke of a predominantly negative QRS?', lead: ['aVR'], answer: m.notch, detail: m.notch ? 'The slope reverses on the descending limb.' : 'Smooth descending limb.', verdict: m.notch ? 'VT' : undefined });
  if (m.notch) return steps;
  const ratio = m.vi / Math.max(0.05, m.vt);
  const vt = ratio <= 1;
  steps.push({ q: '4. Is vi/vt <= 1?', lead: ['aVR'], answer: vt, detail: `vi ${m.vi.toFixed(2)} mV, vt ${m.vt.toFixed(2)} mV, ratio ${ratio.toFixed(2)}: ${vt ? 'slow initial activation, muscle to muscle' : 'fast initial activation through the His-Purkinje system'}.`, verdict: vt ? 'VT' : 'SVT' });
  return steps;
}

/* ───────────── stroke and bleeding scores */
export interface StrokeItems { chf: boolean; htn: boolean; age: number; dm: boolean; stroke: boolean; vascular: boolean; female: boolean }
export function cha2ds2vasc(s: StrokeItems) {
  const age = fin(s.age, 0);
  const items: [string, number][] = [
    ['C: heart failure or LV dysfunction', s.chf ? 1 : 0],
    ['H: hypertension', s.htn ? 1 : 0],
    ['A2: age >= 75 y', age >= 75 ? 2 : 0],
    ['D: diabetes', s.dm ? 1 : 0],
    ['S2: prior stroke, TIA or thromboembolism', s.stroke ? 2 : 0],
    ['V: vascular disease (MI, PAD, aortic plaque)', s.vascular ? 1 : 0],
    ['A: age 65-74 y', age >= 65 && age < 75 ? 1 : 0],
    ['Sc: female sex', s.female ? 1 : 0],
  ];
  return { items, total: items.reduce((a, [, p]) => a + p, 0) };
}
/** ESC 2024: CHA2DS2-VA = CHA2DS2-VASc without the sex category. */
export function cha2ds2va(s: StrokeItems) {
  const r = cha2ds2vasc({ ...s, female: false });
  return { items: r.items.filter(([l]) => !l.startsWith('Sc')), total: r.total };
}
/** Stroke/thromboembolism per 100 person-years without OAC, CHA2DS2-VASc 0-4 (Olesen 2012, Danish AF patients with CHADS2 0-1). */
export const OLESEN_RATE: Record<number, number> = { 0: 0.84, 1: 1.79, 2: 3.67, 3: 5.75, 4: 8.18 };

export interface BleedItems { htn: boolean; renal: boolean; liver: boolean; stroke: boolean; bleeding: boolean; labileInr: boolean; elderly: boolean; drugs: boolean; alcohol: boolean }
export function hasBled(b: BleedItems) {
  const items: [string, number, boolean][] = [
    ['H: uncontrolled hypertension (SBP > 160 mmHg)', b.htn ? 1 : 0, true],
    ['A: abnormal renal function', b.renal ? 1 : 0, false],
    ['A: abnormal liver function', b.liver ? 1 : 0, false],
    ['S: prior stroke', b.stroke ? 1 : 0, false],
    ['B: bleeding history or predisposition', b.bleeding ? 1 : 0, false],
    ['L: labile INR (on warfarin)', b.labileInr ? 1 : 0, true],
    ['E: elderly (> 65 y)', b.elderly ? 1 : 0, false],
    ['D: antiplatelet or NSAID', b.drugs ? 1 : 0, true],
    ['D: alcohol >= 8 drinks/week', b.alcohol ? 1 : 0, true],
  ];
  return { items, total: items.reduce((a, [, p]) => a + p, 0), modifiable: items.filter(([, p, m]) => m && p > 0).map(([l]) => l) };
}
/** Major bleeding %/y by HAS-BLED (Pisters 2010 derivation; key 5 = 5 or more). */
export const HASBLED_RATE: Record<number, number> = { 0: 1.13, 1: 1.02, 2: 1.88, 3: 3.74, 4: 8.7, 5: 12.5 };

/* ───────────── kidney function and DOAC label doses */
/** Cockcroft-Gault creatinine clearance, mL/min, actual body weight (as the DOAC labels use). SCr in mg/dL. */
export function cockcroftGault(age: number, weightKg: number, scrMgDl: number, female: boolean) {
  const a = clamp(fin(age, 60), 18, 110), w = clamp(fin(weightKg, 70), 25, 300), s = clamp(fin(scrMgDl, 1), 0.2, 15);
  return ((140 - a) * w * (female ? 0.85 : 1)) / (72 * s);
}
export const mgdlFromUmol = (umol: number) => fin(umol, 88.4) / 88.4;

export type Doac = 'apixaban' | 'rivaroxaban' | 'dabigatran' | 'edoxaban';
export interface DoacIn { drug: Doac; age: number; weightKg: number; scr: number; female: boolean; dialysis: boolean; pgpCyp3a4Strong: boolean; dronedaroneOrKeto: boolean }
export interface DoacOut { crcl: number; dose: string; tone: 'ok' | 'warn' | 'stop'; why: string[] }
export function doacDose(i: DoacIn): DoacOut {
  const crcl = cockcroftGault(i.age, i.weightKg, i.scr, i.female);
  const c = Math.round(crcl);
  switch (i.drug) {
    case 'apixaban': {
      const why: string[] = [];
      const crit = [fin(i.age) >= 80 && 'age >= 80 y', fin(i.weightKg) <= 60 && 'weight <= 60 kg', fin(i.scr) >= 1.5 && 'serum creatinine >= 1.5 mg/dL'].filter(Boolean) as string[];
      let low: boolean;
      if (i.dialysis) {
        low = fin(i.age) >= 80 || fin(i.weightKg) <= 60;
        why.push('ESRD on hemodialysis: the usual rule applies and the creatinine criterion is already met, so age >= 80 y or weight <= 60 kg gives 2.5 mg twice daily (dialysis patients were not in ARISTOTLE; outcome effect unknown).');
      } else {
        low = crit.length >= 2;
        why.push(crit.length ? `Criteria met: ${crit.join(', ')} (${crit.length} of 3; 2 needed to reduce).` : 'None of the 3 reduction criteria met.');
        why.push('CrCl itself is not an apixaban AF reduction criterion.');
      }
      if (i.pgpCyp3a4Strong) {
        if (low) return { crcl, dose: 'Avoid apixaban', tone: 'stop', why: [...why, 'Already at 2.5 mg twice daily and taking a combined strong CYP3A4 + P-gp inhibitor: avoid coadministration.'] };
        return { crcl, dose: '2.5 mg twice daily', tone: 'warn', why: [...why, 'Combined strong CYP3A4 + P-gp inhibitor (ketoconazole, itraconazole, ritonavir): reduce 5 mg by 50%.'] };
      }
      return { crcl, dose: low ? '2.5 mg twice daily' : '5 mg twice daily', tone: low ? 'warn' : 'ok', why };
    }
    case 'rivaroxaban': {
      if (i.dialysis) return { crcl, dose: '15 mg once daily with the evening meal (limited data)', tone: 'warn', why: ['On hemodialysis, 15 mg gives exposure similar to trial patients; outcome benefit unknown.'] };
      if (crcl > 50) return { crcl, dose: '20 mg once daily with the evening meal', tone: 'ok', why: [`CrCl ${c} mL/min > 50.`] };
      const why = [`CrCl ${c} mL/min <= 50: 15 mg.`];
      if (crcl < 30) why.push('CrCl < 30 mL/min was not studied in ROCKET AF.');
      return { crcl, dose: '15 mg once daily with the evening meal', tone: 'warn', why };
    }
    case 'dabigatran': {
      if (i.dialysis || crcl < 15) return { crcl, dose: 'No dosing recommendation (avoid)', tone: 'stop', why: [`CrCl ${c} mL/min < 15 or dialysis: the label gives no dose.`] };
      if (crcl <= 30) {
        if (i.dronedaroneOrKeto) return { crcl, dose: 'Avoid dabigatran', tone: 'stop', why: [`CrCl ${c} mL/min with a P-gp inhibitor: avoid coadministration.`] };
        return { crcl, dose: '75 mg twice daily', tone: 'warn', why: [`CrCl ${c} mL/min (15-30): 75 mg twice daily.`] };
      }
      if (crcl <= 50 && i.dronedaroneOrKeto) return { crcl, dose: '75 mg twice daily', tone: 'warn', why: [`CrCl ${c} mL/min (30-50) with dronedarone or systemic ketoconazole: 75 mg.`] };
      return { crcl, dose: '150 mg twice daily', tone: 'ok', why: [`CrCl ${c} mL/min > 30.`] };
    }
    case 'edoxaban': {
      if (i.dialysis || crcl < 15) return { crcl, dose: 'Not recommended', tone: 'stop', why: [`CrCl ${c} mL/min < 15 or dialysis.`] };
      if (crcl > 95) return { crcl, dose: 'Do not use: choose another anticoagulant', tone: 'stop', why: [`Boxed warning: CrCl ${c} mL/min > 95 lowers efficacy (more ischemic strokes than warfarin in ENGAGE AF-TIMI 48).`] };
      if (crcl <= 50) return { crcl, dose: '30 mg once daily', tone: 'warn', why: [`CrCl ${c} mL/min (15-50): 30 mg.`] };
      return { crcl, dose: '60 mg once daily', tone: 'ok', why: [`CrCl ${c} mL/min (> 50 to 95).`, 'No AF dose reduction for P-gp inhibitors.'] };
    }
  }
  return { crcl, dose: '', tone: 'ok', why: [] };
}

/* ───────────── Wenckebach arithmetic */
/** RR intervals of one Wenckebach group with constant PP: RR_i = PP + (PR_{i+1} - PR_i); pause around the dropped P = 2 PP - (PR_last - PR_first). */
export function wenckebachRR(pp: number, prs: number[]) {
  const P = clamp(fin(pp, 800), 300, 2000);
  const pr = prs.map((x) => clamp(fin(x, 200), 80, 600));
  if (pr.length < 2) return { rr: [] as number[], pause: 2 * P, increments: [] as number[] };
  const increments = pr.slice(1).map((x, i) => x - pr[i]);
  const rr = increments.map((d) => P + d);
  const pause = 2 * P - (pr[pr.length - 1] - pr[0]);
  return { rr, pause, increments };
}

/* ───────────── AF rate simulation (illustrative) */
export type RateDrug = 'none' | 'betablocker' | 'diltiazem' | 'digoxin' | 'amiodarone' | 'combo' | 'procainamide';
/** Illustrative mean ventricular rate after a drug from a baseline (not trial data: a teaching model of direction and rough size).
 *  With pre-excitation, AV nodal blockade removes concealed conduction into the node and lets more impulses use the pathway, so the rate rises;
 *  procainamide slows pathway conduction, so it falls. */
export function afResponse(baseline: number, drug: RateDrug, preexcited: boolean) {
  const b = clamp(fin(baseline, 140), 60, 220);
  if (preexcited) {
    if (drug === 'procainamide') return { rate: Math.max(110, Math.round(b * 0.72)), wide: true };
    const up = drug === 'none' ? 0 : drug === 'amiodarone' ? 25 : 45;
    return { rate: Math.min(300, b + up), wide: true };
  }
  const f: Record<RateDrug, number> = { none: 1, betablocker: 0.7, diltiazem: 0.68, digoxin: 0.85, amiodarone: 0.78, combo: 0.6, procainamide: 1 };
  return { rate: Math.max(55, Math.round(b * f[drug])), wide: false };
}

/* ───────────── what each guideline says at a stroke score */
export type Tone4 = 'ok' | 'warn' | 'stop' | 'info';
export interface OacAdvice { cls: string; text: string; tone: Tone4; level: 0 | 1 | 2 }
/** 2023 ACC/AHA/ACCP/HRS: annual risk >= 2%/y, i.e. CHA2DS2-VASc >= 2 (men) or >= 3 (women): OAC recommended (1, A);
 *  1 to < 2%/y, i.e. score 1 (men) or 2 (women): OAC reasonable (2a, A); below that: low risk, no OAC for stroke prevention. level 2/1/0. */
export function accAhaOac(vascIn: number, female: boolean): OacAdvice {
  const v = clamp(Math.round(fin(vascIn, 0)), 0, 9);
  const male = female ? v - 1 : v; // the sex point alone does not raise risk
  if (male >= 2) return { cls: '1', level: 2, tone: 'stop', text: `Annual risk about >= 2%/y (score ${v}${female ? ', woman' : ', man'}): anticoagulation recommended; a DOAC over warfarin.` };
  if (male === 1) return { cls: '2a', level: 1, tone: 'warn', text: `Annual risk about 1 to < 2%/y (score ${v}${female ? ', woman' : ', man'}): anticoagulation is reasonable; decide together, using risk modifiers (AF burden, obesity, kidney function).` };
  return { cls: 'none', level: 0, tone: 'ok', text: `Low risk (score ${v}${female ? ', woman: the sex point alone' : ', man'}): no anticoagulation for stroke prevention; reassess the score at least yearly.` };
}
/** ESC 2024 CHA2DS2-VA (no sex point): >= 2 OAC recommended (I); 1 OAC should be considered (IIa); 0 none. */
export function escOac(vaIn: number): OacAdvice {
  const v = clamp(Math.round(fin(vaIn, 0)), 0, 8);
  if (v >= 2) return { cls: 'I', level: 2, tone: 'stop', text: `CHA2DS2-VA ${v}: oral anticoagulation recommended (DOAC unless mechanical valve or moderate-severe mitral stenosis).` };
  if (v === 1) return { cls: 'IIa', level: 1, tone: 'warn', text: 'CHA2DS2-VA 1: oral anticoagulation should be considered.' };
  return { cls: 'none', level: 0, tone: 'ok', text: 'CHA2DS2-VA 0: no anticoagulation for stroke prevention; reassess as risk factors appear.' };
}
/** Stroke/thromboembolism per 100 person-years without OAC (Olesen 2012), NaN where the cited table gives no value. */
export const strokeRate = (score: number) => OLESEN_RATE[clamp(Math.round(fin(score, 0)), 0, 9)] ?? NaN;
/** Major bleeding %/y by HAS-BLED (Pisters 2010); scores >= 5 share the last band. */
export const bleedRate = (score: number) => HASBLED_RATE[clamp(Math.round(fin(score, 0)), 0, 5)];

/* ───────────── cardioversion timing */
export type DurBand = 'lt12' | '12to24' | '24to48' | 'ge48';
export const DUR_LABEL: Record<DurBand, string> = { lt12: '< 12 h', '12to24': '12-24 h', '24to48': '24-48 h', ge48: '>= 48 h or unknown' };
export interface CvOut { accEarly: boolean; escEarly: boolean; acc: string; esc: string; after: string }
/** Elective cardioversion timing. ACC/AHA 2023: >= 48 h (or unknown) needs 3 weeks of uninterrupted therapeutic OAC or imaging that excludes thrombus;
 *  < 48 h with CHA2DS2-VASc >= 2: imaging may be considered (2b); score 0-1 and < 12 h: benefit of imaging or pericardioversion OAC uncertain (2b).
 *  ESC 2024: early cardioversion without 3 weeks of OAC or TEE only when known duration < 24 h. Both: OAC >= 4 weeks after, then by stroke risk. */
export function cvTiming(dur: DurBand, vasc: number, onOac3wk: boolean): CvOut {
  const v = clamp(Math.round(fin(vasc, 0)), 0, 9);
  const accEarly = dur !== 'ge48' || onOac3wk;
  const escEarly = dur === 'lt12' || dur === '12to24' || onOac3wk;
  const prep = 'needs 3 weeks of uninterrupted therapeutic anticoagulation first, or imaging (TEE) that excludes left atrial thrombus';
  const acc = onOac3wk ? 'Already on >= 3 weeks of uninterrupted therapeutic anticoagulation: cardioversion can proceed.'
    : dur === 'ge48' ? `Duration >= 48 h or unknown: ${prep}.`
      : v >= 2 ? 'Under 48 h with CHA2DS2-VASc >= 2: start anticoagulation and cardiovert; pre-cardioversion imaging may be considered (2b).'
        : dur === 'lt12' ? 'Under 12 h with CHA2DS2-VASc 0-1: the benefit of imaging or of peri-cardioversion anticoagulation is uncertain (2b).'
          : 'Under 48 h with CHA2DS2-VASc 0-1: start anticoagulation and cardiovert.';
  const esc = onOac3wk ? 'On >= 3 weeks of therapeutic anticoagulation: cardioversion can proceed.'
    : escEarly ? 'Known duration < 24 h: early cardioversion with anticoagulation started (DOAC preferred).'
      : `Duration >= 24 h (the ESC 2024 cut-off) or unknown: ${prep}, or wait-and-see for spontaneous conversion.`;
  const after = 'After cardioversion: anticoagulation without interruption for at least 4 weeks (left atrial stunning), then long-term by the stroke score, not by the rhythm.';
  return { accEarly, escEarly, acc, esc, after };
}

/* ───────────── self-tests (hand-worked) */
const t1 = cha2ds2vasc({ chf: false, htn: true, age: 72, dm: true, stroke: false, vascular: false, female: true });
const t2 = cha2ds2va({ chf: false, htn: true, age: 72, dm: true, stroke: false, vascular: false, female: true });
const t3 = hasBled({ htn: true, renal: false, liver: false, stroke: true, bleeding: false, labileInr: false, elderly: true, drugs: true, alcohol: false });
const t4 = doacDose({ drug: 'apixaban', age: 82, weightKg: 58, scr: 1.1, female: true, dialysis: false, pgpCyp3a4Strong: false, dronedaroneOrKeto: false });
const t5 = wenckebachRR(800, [200, 300, 350]);
const t7 = doacDose({ drug: 'edoxaban', age: 40, weightKg: 90, scr: 0.7, female: false, dialysis: false, pgpCyp3a4Strong: false, dronedaroneOrKeto: false });
const t8 = doacDose({ drug: 'rivaroxaban', age: 78, weightKg: 55, scr: 1.3, female: true, dialysis: false, pgpCyp3a4Strong: false, dronedaroneOrKeto: false });
const t9 = doacDose({ drug: 'dabigatran', age: 85, weightKg: 60, scr: 1.8, female: false, dialysis: false, pgpCyp3a4Strong: false, dronedaroneOrKeto: false });
const t10 = doacDose({ drug: 'apixaban', age: 70, weightKg: 80, scr: 1.0, female: false, dialysis: false, pgpCyp3a4Strong: true, dronedaroneOrKeto: false });
const t6 = cha2ds2vasc({ chf: true, htn: true, age: 80, dm: true, stroke: true, vascular: true, female: true });

export const TESTS: SelfTest[] = [
  // HTN 1 + age 65-74 1 + DM 1 + female 1 = 4
  ['CHA2DS2-VASc: woman 72 y, HTN, DM = 4', t1.total, 4, 0],
  // same without the sex point = 3
  ['CHA2DS2-VA: same patient = 3', t2.total, 3, 0],
  ['CHA2DS2-VASc maximum = 9', t6.total, 9, 0],
  // H1 + S1 + E1 + D1 = 4
  ['HAS-BLED: uncontrolled HTN, prior stroke, age 70, aspirin = 4', t3.total, 4, 0],
  // (140 - 60) x 72 / (72 x 1.0) = 80
  ['Cockcroft-Gault: man 60 y, 72 kg, SCr 1.0 = 80 mL/min', cockcroftGault(60, 72, 1.0, false), 80, 0.01],
  // (140 - 80) x 50 x 0.85 / (72 x 1.2) = 2550 / 86.4 = 29.51
  ['Cockcroft-Gault: woman 80 y, 50 kg, SCr 1.2 = 29.5 mL/min', cockcroftGault(80, 50, 1.2, true), 29.51, 0.05],
  // age 82 and weight 58 kg = 2 criteria -> 2.5 mg twice daily
  ['Apixaban: age 82 + 58 kg -> 2.5 mg BID', t4.dose.startsWith('2.5') ? 2.5 : 5, 2.5, 0],
  // RR1 = 800 + 100, RR2 = 800 + 50, pause = 1600 - 150
  ['Wenckebach RR1 = 900 ms', t5.rr[0], 900, 0],
  ['Wenckebach RR2 = 850 ms (shortens)', t5.rr[1], 850, 0],
  ['Wenckebach pause = 1450 ms (< 2 PP)', t5.pause, 1450, 0],
  // PR k=2 with pr0 180 and first increment 100: 180 + 200 x (1 - 0.25) = 330
  ['Wenckebach PR of 3rd beat = 330 ms', wenckebachPR(180, 100, 2), 330, 0],
  // ACC/AHA 2023: woman with score 2 = 1 non-sex point = 1 to <2%/y band -> 2a (level 1); man with score 2 -> level 2
  ['ACC/AHA 2023: woman, CHA2DS2-VASc 2 -> OAC reasonable (level 1)', accAhaOac(2, true).level, 1, 0],
  ['ACC/AHA 2023: man, CHA2DS2-VASc 2 -> OAC recommended (level 2)', accAhaOac(2, false).level, 2, 0],
  ['ESC 2024: CHA2DS2-VA 1 -> OAC should be considered (level 1)', escOac(1).level, 1, 0],
  // (140 - 40) x 90 / (72 x 0.7) = 9000 / 50.4 = 178.6 > 95 -> do not use (0 mg)
  ['Edoxaban: CrCl 178.6 mL/min > 95 -> do not use', t7.crcl > 95 && t7.tone === 'stop' ? 0 : 60, 0, 0],
  // (140 - 78) x 55 x 0.85 / (72 x 1.3) = 2898.5 / 93.6 = 30.97 -> 15 mg
  ['Rivaroxaban: woman 78 y, 55 kg, SCr 1.3 (CrCl 31) -> 15 mg', t8.dose.startsWith('15') ? 15 : 20, 15, 0],
  // (140 - 85) x 60 / (72 x 1.8) = 3300 / 129.6 = 25.46 -> 75 mg BID
  ['Dabigatran: CrCl 25.5 mL/min -> 75 mg BID', t9.dose.startsWith('75') ? 75 : 150, 75, 0],
  // 5 mg with combined strong CYP3A4 + P-gp inhibitor -> 50% = 2.5 mg
  ['Apixaban 5 mg + strong CYP3A4/P-gp inhibitor -> 2.5 mg BID', t10.dose.startsWith('2.5') ? 2.5 : 5, 2.5, 0],
  ['Cardioversion: 36 h, no prior OAC -> ACC/AHA early yes (1), ESC 2024 early no (0)', (cvTiming('24to48', 1, false).accEarly ? 1 : 0) * 10 + (cvTiming('24to48', 1, false).escEarly ? 1 : 0), 10, 0],
  ['HAS-BLED 3 -> 3.74 major bleeds per 100 patient-years', bleedRate(3), 3.74, 0],
  ['AF rate model: beta-blocker from 140 /min -> 98 /min', afResponse(140, 'betablocker', false).rate, 98, 0],
];
