import type { SelfTest } from './types';

/* Domain valves: Doppler math, valve staging, prosthetic INR, HCM gradient model,
   Duke-ISCVID classification, endocarditis prophylaxis, pericardial waveforms.
   Every threshold is checked in /mnt/project-files/cardio-work/verified-valves.md. */

const fin = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, fin(v, lo)));
export const round = (v: number, dp = 1) => { const f = 10 ** dp; return Math.round(fin(v) * f) / f; };

/* ═══════════════════════════ Doppler basics */
/** Simplified Bernoulli: pressure gradient (mmHg) = 4 v² with v in m/s. */
export const bernoulli = (vMs: number) => 4 * fin(vMs) ** 2;
/** Cross-sectional area (cm²) of a circle of diameter d (cm). */
export const csa = (dCm: number) => Math.PI * (Math.max(0, fin(dCm)) / 2) ** 2;
/** Continuity equation: AVA = CSA_LVOT × VTI_LVOT / VTI_AV (cm², VTIs in cm). */
export const continuityAva = (lvotD: number, vtiLvot: number, vtiAv: number) => (fin(vtiAv) > 0 ? (csa(lvotD) * fin(vtiLvot)) / vtiAv : 0);
/** Dimensionless index (velocity or VTI ratio LVOT/AV). */
export const dvi = (lvot: number, av: number) => (fin(av) > 0 ? fin(lvot) / av : 0);
/** Stroke volume (mL) = CSA_LVOT (cm²) × VTI_LVOT (cm). */
export const strokeVolume = (lvotD: number, vtiLvot: number) => csa(lvotD) * Math.max(0, fin(vtiLvot));
/** Mosteller body surface area (m²). */
export const bsaMosteller = (cm: number, kg: number) => Math.sqrt((Math.max(0, fin(cm)) * Math.max(0, fin(kg))) / 3600);
export const indexed = (v: number, bsa: number) => (fin(bsa) > 0 ? fin(v) / bsa : 0);
/** Mean gradient from sampled velocities (m/s): the average of 4v² over the samples. */
export const meanGradient = (v: number[]) => (v.length ? v.reduce((s, x) => s + bernoulli(x), 0) / v.length : 0);

/** PISA: EROA (cm²) = 2πr² × Va / Vmax(MR); r in cm, velocities in cm/s. */
export const pisaEroa = (rCm: number, vAlias: number, vMax: number) => (fin(vMax) > 0 ? (2 * Math.PI * fin(rCm) ** 2 * fin(vAlias)) / vMax : 0);
/** Regurgitant volume (mL) = EROA (cm²) × VTI of the regurgitant jet (cm). */
export const regVolume = (eroa: number, vti: number) => Math.max(0, fin(eroa)) * Math.max(0, fin(vti));
/** Regurgitant fraction (%) = RVol / total stroke volume through the leaking valve. */
export const regFraction = (rvol: number, totalSv: number) => (fin(totalSv) > 0 ? (100 * fin(rvol)) / totalSv : 0);

/* ───────────── generated CW Doppler envelope for AS
   Shape f(x) = sin(π x^γ)^0.6, x = t/ET; γ moves the peak later as stenosis worsens
   (mild: early, triangular; severe: late, rounded). Deterministic. */
export function asEnvelope(vmax: number, etMs: number, n = 160) {
  const v = clamp(vmax, 0.5, 7);
  const et = clamp(etMs, 150, 450) / 1000;
  const xp = clamp(0.28 + 0.045 * (v - 1.5), 0.28, 0.48); // time-to-peak / ejection time
  const g = Math.log(0.5) / Math.log(xp);
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const x = i / n;
    pts.push([x * et * 1000, v * Math.sin(Math.PI * x ** g) ** 0.6]);
  }
  const vel = pts.map((p) => p[1]);
  const vti = (vel.reduce((s, y) => s + y, 0) / vel.length) * et * 100; // cm
  return { pts, vti, mg: meanGradient(vel), pg: bernoulli(v), atRatio: xp };
}

/* ───────────── AS flow-gradient classification (2020 ACC/AHA Table 13; EACVI/ASE 2017) */
export type AsPattern = 'normal' | 'mild' | 'moderate' | 'hg' | 'veryHg' | 'lflgClassic' | 'lflgParadox' | 'nflg' | 'discordHigh';
export interface AsInput { vmax: number; mg: number; ava: number; avai: number; lvef: number; svi: number }
export function asPattern(x: AsInput): { pattern: AsPattern; title: string; why: string; next: string } {
  const vmax = fin(x.vmax), mg = fin(x.mg), ava = fin(x.ava), lvef = fin(x.lvef), svi = fin(x.svi);
  const highG = vmax >= 4 || mg >= 40;
  if (vmax >= 5 || mg >= 60) return { pattern: 'veryHg', title: 'Very severe AS (high gradient)', why: `Vmax ${round(vmax)} m/s or mean ${round(mg, 0)} mmHg reaches ≥5 m/s or ≥60 mmHg.`, next: 'Asymptomatic at low surgical risk: AVR is reasonable (Class 2a, ACC/AHA 2020).' };
  if (highG && ava > 1.0) return { pattern: 'discordHigh', title: 'High gradient but AVA >1.0 cm²', why: `Gradient criteria met (Vmax ${round(vmax)} m/s, mean ${round(mg, 0)} mmHg) with AVA ${round(ava, 2)} cm².`, next: 'Look for high flow (AR, anaemia, fever, AV fistula, thyrotoxicosis) or an under-measured LVOT. Velocity and gradient define severe AS; AVA is only "typically" ≤1.0 cm².' };
  if (highG) return { pattern: 'hg', title: 'Severe high-gradient AS', why: `Vmax ${round(vmax)} m/s ≥4 or mean gradient ${round(mg, 0)} mmHg ≥40.`, next: 'Symptoms → D1, AVR Class 1. No symptoms → C1 (LVEF ≥50%) or C2 (LVEF <50%); exercise testing unmasks symptoms.' };
  if (ava <= 1.0 && ava > 0) {
    if (lvef < 50) return { pattern: 'lflgClassic', title: 'Classic low-flow, low-gradient AS (D2 if symptomatic)', why: `AVA ${round(ava, 2)} cm² ≤1.0 with Vmax <4 m/s and LVEF ${round(lvef, 0)}% <50%.`, next: 'Low-dose dobutamine stress echo (Class 2a): true severe if Vmax reaches ≥4 m/s with AVA ≤1.0 cm² at any flow; pseudo-severe if AVA rises above 1.0 cm². No contractile reserve: CT calcium score.' };
    if (svi < 35) return { pattern: 'lflgParadox', title: 'Paradoxical low-flow, low-gradient AS (D3 if symptomatic)', why: `AVA ≤1.0 cm², LVEF ${round(lvef, 0)}% ≥50% and SVi ${round(svi, 0)} mL/m² <35.`, next: 'Re-measure with SBP <140 mmHg; CT aortic valve calcium score (severe likely at ≥1300 AU in women, ≥2000 AU in men).' };
    return { pattern: 'nflg', title: 'Normal-flow, low-gradient: discordant AVA', why: `AVA ≤1.0 cm² but SVi ${round(svi, 0)} mL/m² ≥35 and the gradient is low.`, next: 'Usually measurement error (LVOT diameter too small, off-axis Doppler) or small body size: check AVAi, re-measure, consider CT calcium score.' };
  }
  if (vmax >= 3 || mg >= 20) return { pattern: 'moderate', title: 'Moderate AS (stage B)', why: `Vmax 3.0-3.9 m/s or mean 20-39 mmHg (here ${round(vmax)} m/s, ${round(mg, 0)} mmHg).`, next: 'Echo every 1-2 years; earlier with symptoms.' };
  if (vmax >= 2) return { pattern: 'mild', title: 'Mild AS (stage B)', why: `Vmax 2.0-2.9 m/s and mean <20 mmHg (here ${round(vmax)} m/s).`, next: 'Echo every 3-5 years.' };
  return { pattern: 'normal', title: 'No significant stenosis', why: `Vmax ${round(vmax)} m/s <2.0.`, next: 'Normal valve or sclerosis; stage A if a risk factor (bicuspid valve, sclerosis) exists.' };
}

/* ═══════════════════════════ Valve stage grader (2020 ACC/AHA) */
export type Lesion = 'as' | 'ar' | 'ms' | 'pmr' | 'smr' | 'tr';
export interface GradeInput {
  lesion: Lesion; symptoms: boolean; lvef: number; lvesd: number; lvesdi: number; lvedd: number;
  vmax: number; mg: number;                          // AS
  vc: number; rvol: number; rf: number; eroa: number; // regurgitation
  mva: number; pht: number; pasp: number;            // MS, secondary MR
}
export interface GradeOut { stage: string; severe: boolean; fired: string[]; action: string; cls: string }
export function gradeValve(x: GradeInput): GradeOut {
  const fired: string[] = [];
  const s = x.symptoms;
  switch (x.lesion) {
    case 'as': {
      const sev = x.vmax >= 4 || x.mg >= 40;
      if (x.vmax >= 4) fired.push(`Vmax ${round(x.vmax)} m/s ≥4`);
      if (x.mg >= 40) fired.push(`Mean gradient ${round(x.mg, 0)} mmHg ≥40`);
      if (!sev) {
        if (x.vmax >= 2) return { stage: 'B', severe: false, fired: [`Vmax ${round(x.vmax)} m/s in 2.0-3.9`], action: 'Progressive AS: serial echo (moderate every 1-2 y, mild every 3-5 y). Low gradient with AVA ≤1.0 cm²: use the Doppler tool to sort low-flow states.', cls: 'Surveillance' };
        return { stage: 'A', severe: false, fired: ['Vmax <2 m/s'], action: 'At risk only (bicuspid valve or sclerosis).', cls: 'Surveillance' };
      }
      if (s) return { stage: 'D1', severe: true, fired, action: 'Symptomatic severe high-gradient AS: AVR (SAVR or TAVI by age, life expectancy and anatomy).', cls: 'Class 1' };
      if (x.lvef < 50) { fired.push(`LVEF ${round(x.lvef, 0)}% <50`); return { stage: 'C2', severe: true, fired, action: 'Asymptomatic severe AS with LV systolic dysfunction: AVR.', cls: 'Class 1' }; }
      if (x.vmax >= 5) { fired.push('Vmax ≥5 m/s (very severe)'); return { stage: 'C1', severe: true, fired, action: 'Very severe asymptomatic AS at low surgical risk: AVR is reasonable.', cls: 'Class 2a' }; }
      return { stage: 'C1', severe: true, fired, action: 'Asymptomatic severe AS: exercise test. AVR reasonable if exercise SBP falls ≥10 mmHg, BNP >3× normal or Vmax rises ≥0.3 m/s per year (2a); LVEF falling to <60% on 3 studies (2b). ESC 2025: early AVR IIa at low risk.', cls: 'Class 2a triggers' };
    }
    case 'ar': {
      const crit: string[] = [];
      if (x.vc > 0.6) crit.push(`Vena contracta ${round(x.vc, 2)} cm >0.6`);
      if (x.rvol >= 60) crit.push(`RVol ${round(x.rvol, 0)} mL ≥60`);
      if (x.rf >= 50) crit.push(`RF ${round(x.rf, 0)}% ≥50`);
      if (x.eroa >= 0.3) crit.push(`EROA ${round(x.eroa, 2)} cm² ≥0.3`);
      fired.push(...crit);
      if (crit.length < 2) return { stage: 'B', severe: false, fired: crit.length ? crit : ['No severe quantitative criterion'], action: 'Mild-moderate AR: serial echo. Severe needs several concordant parameters (this tool asks for at least 2).', cls: 'Surveillance' };
      if (s) return { stage: 'D', severe: true, fired, action: 'Symptomatic severe AR: aortic valve surgery regardless of LVEF.', cls: 'Class 1' };
      if (x.lvef <= 55) { fired.push(`LVEF ${round(x.lvef, 0)}% ≤55`); return { stage: 'C2', severe: true, fired, action: 'Asymptomatic severe AR with LVEF ≤55%: surgery.', cls: 'Class 1' }; }
      if (x.lvesd > 50 || x.lvesdi > 25) { fired.push(x.lvesd > 50 ? `LVESD ${round(x.lvesd, 0)} mm >50` : `LVESDi ${round(x.lvesdi, 0)} mm/m² >25`); return { stage: 'C2', severe: true, fired, action: 'Severe LV dilation with normal LVEF: surgery reasonable (ESC 2025 makes this Class I).', cls: 'Class 2a' }; }
      if (x.lvedd > 65) { fired.push(`LVEDD ${round(x.lvedd, 0)} mm >65`); return { stage: 'C1', severe: true, fired, action: 'Progressive dilation (LVEDD >65 mm) at low risk: surgery may be considered.', cls: 'Class 2b' }; }
      return { stage: 'C1', severe: true, fired, action: 'Asymptomatic severe AR, LVEF >55%, LVESD ≤50 mm: echo every 6-12 months; treat hypertension.', cls: 'Surveillance' };
    }
    case 'ms': {
      if (!(x.mva > 0) || x.mva > 1.5) return { stage: 'B', severe: false, fired: [`MVA ${round(x.mva, 1)} cm² >1.5`], action: 'Progressive MS (MVA >1.5 cm², PHT <150 ms): echo every 3-5 years.', cls: 'Surveillance' };
      fired.push(`MVA ${round(x.mva, 1)} cm² ≤1.5`);
      if (x.pht >= 150) fired.push(`PHT ${round(x.pht, 0)} ms ≥150`);
      if (s) return { stage: 'D', severe: true, fired, action: 'Symptomatic severe rheumatic MS: PMBC if favourable anatomy, <2+ MR and no LA thrombus; otherwise surgery.', cls: 'Class 1' };
      if (x.pasp > 50) { fired.push(`PASP ${round(x.pasp, 0)} mmHg >50`); return { stage: 'C', severe: true, fired, action: 'Asymptomatic severe MS with PASP >50 mmHg: PMBC is reasonable.', cls: 'Class 2a' }; }
      return { stage: 'C', severe: true, fired, action: 'Asymptomatic severe MS: PMBC may be considered with new AF (2b); echo yearly if MVA <1.0 cm². Warfarin, not a DOAC, if AF, prior embolism or LA thrombus.', cls: 'Surveillance / 2b' };
    }
    case 'pmr':
    case 'smr': {
      const crit: string[] = [];
      if (x.lesion === 'pmr' && x.vc >= 0.7) crit.push(`Vena contracta ${round(x.vc, 2)} cm ≥0.7`);
      if (x.rvol >= 60) crit.push(`RVol ${round(x.rvol, 0)} mL ≥60`);
      if (x.rf >= 50) crit.push(`RF ${round(x.rf, 0)}% ≥50`);
      if (x.eroa >= 0.4) crit.push(`EROA ${round(x.eroa, 2)} cm² ≥0.40`);
      fired.push(...crit);
      if (crit.length < 2) return { stage: 'B', severe: false, fired: crit.length ? crit : ['No severe quantitative criterion'], action: x.lesion === 'smr' ? 'Secondary MR not severe: optimise GDMT, revascularise, CRT if indicated.' : 'Progressive primary MR: echo every 1-2 years if moderate.', cls: 'Surveillance' };
      if (x.lesion === 'smr') {
        if (!s) return { stage: 'C', severe: true, fired, action: 'Severe secondary MR without symptoms: GDMT and revascularisation as indicated.', cls: 'GDMT' };
        const teer = x.lvef >= 20 && x.lvef <= 50 && x.lvesd <= 70 && x.pasp <= 70;
        if (teer) fired.push(`LVEF ${round(x.lvef, 0)}% (20-50), LVESD ${round(x.lvesd, 0)} mm ≤70, PASP ${round(x.pasp, 0)} mmHg ≤70`);
        return { stage: 'D', severe: true, fired, action: teer ? 'COAPT-like patient on optimal GDMT: TEER is reasonable (ESC 2025: Class I).' : 'Outside COAPT criteria: TEER benefit uncertain (MITRA-FR); advanced HF evaluation.', cls: teer ? 'Class 2a' : 'Individualise' };
      }
      if (s) return { stage: 'D', severe: true, fired, action: 'Symptomatic severe primary MR: mitral repair preferred over replacement; TEER if NYHA III-IV at high surgical risk (2a).', cls: 'Class 1' };
      if (x.lvef <= 60 || x.lvesd >= 40) { fired.push(x.lvef <= 60 ? `LVEF ${round(x.lvef, 0)}% ≤60` : `LVESD ${round(x.lvesd, 0)} mm ≥40`); return { stage: 'C2', severe: true, fired, action: 'Asymptomatic severe primary MR with LV dysfunction: mitral surgery.', cls: 'Class 1' }; }
      return { stage: 'C1', severe: true, fired, action: 'Normal LV: repair reasonable if >95% chance of durable repair and <1% mortality at a valve centre (2a). ESC 2025: early repair Class I in suitable patients.', cls: 'Class 2a' };
    }
    case 'tr': {
      const crit: string[] = [];
      if (x.vc > 0.7) crit.push(`Vena contracta ${round(x.vc, 2)} cm >0.7`);
      if (x.eroa > 0.4) crit.push(`EROA ${round(x.eroa, 2)} cm² >0.40`);
      fired.push(...crit);
      if (!crit.length) return { stage: 'B', severe: false, fired: ['No severe quantitative criterion'], action: 'Progressive TR: treat the cause (left-sided disease, pulmonary hypertension, AF, device leads).', cls: 'Surveillance' };
      if (s) return { stage: 'D', severe: true, fired, action: 'Symptomatic severe TR with right HF: isolated tricuspid surgery can help before severe RV dysfunction (2a); at left-sided valve surgery, tricuspid surgery is Class 1.', cls: 'Class 2a' };
      return { stage: 'C', severe: true, fired, action: 'Asymptomatic severe TR: surgery may be considered if the RV progressively dilates or fails (2b); Class 1 at left-sided valve surgery.', cls: 'Class 2b' };
    }
  }
}

/* ═══════════════════════════ Prosthetic valve antithrombotic therapy (2020 ACC/AHA) */
export interface ProsInput { type: 'mech' | 'onx' | 'bio' | 'tavi'; pos: 'aortic' | 'mitral'; riskFactors: number; olderGen: boolean; months: number; lowBleed: boolean }
export interface ProsOut { inr: string; target: number | null; drug: string; aspirin: string; cls: string; why: string[] }
export function prostheticPlan(x: ProsInput): ProsOut {
  const why: string[] = [];
  const months = clamp(x.months, 0, 240);
  if (x.type === 'mech' || (x.type === 'onx' && x.pos === 'mitral')) {
    let target = 2.5;
    if (x.pos === 'mitral') { target = 3.0; why.push('Mechanical mitral valve: INR 3.0.'); }
    else if (x.riskFactors > 0 || x.olderGen) { target = 3.0; why.push(x.olderGen ? 'Older-generation (e.g. caged-ball) aortic valve: INR 3.0.' : 'Mechanical aortic valve with a thromboembolic risk factor (AF, prior thromboembolism, LV dysfunction, hypercoagulable state): INR 3.0.'); }
    else why.push('Bileaflet or current-generation tilting-disc aortic valve, no risk factor: INR 2.5.');
    return { inr: target === 2.5 ? '2.5 (range 2.0-3.0)' : '3.0 (range 2.5-3.5)', target, drug: 'Warfarin (VKA) for life. DOACs are harmful (RE-ALIGN, PROACT Xa).', aspirin: x.lowBleed ? 'Aspirin 75-100 mg only with another indication (e.g. CAD) and low bleeding risk (2b).' : 'No routine aspirin.', cls: 'Class 1', why };
  }
  if (x.type === 'onx') {
    if (months < 3) { why.push('On-X aortic valve: standard INR 2.5 for the first 3 months.'); return { inr: '2.5 (range 2.0-3.0)', target: 2.5, drug: 'Warfarin; DOAC contraindicated.', aspirin: 'Aspirin 75-100 mg is added with the lower target later.', cls: 'Class 1', why }; }
    why.push('On-X aortic valve ≥3 months after surgery: a lower INR of 1.5-2.0 plus aspirin may be reasonable.');
    return { inr: '1.5-2.0', target: 1.75, drug: 'Warfarin; apixaban failed in PROACT Xa.', aspirin: 'Aspirin 75-100 mg daily.', cls: 'Class 2b', why };
  }
  if (x.type === 'bio') {
    if (months < 6 && x.lowBleed) { why.push('Surgical bioprosthesis, low bleeding risk: VKA to INR 2.5 for at least 3 and up to 6 months is reasonable.'); return { inr: '2.5', target: 2.5, drug: 'Warfarin for 3-6 months, then aspirin', aspirin: 'Aspirin 75-100 mg long term.', cls: 'Class 2a', why }; }
    why.push(months >= 3 ? 'After the early period: lifelong aspirin 75-100 mg; anticoagulate only for another indication (with AF >3 months after implant, a DOAC is an alternative to warfarin).' : 'Surgical bioprosthesis with bleeding concern: aspirin 75-100 mg.');
    return { inr: 'None routinely', target: null, drug: 'No anticoagulant unless AF or VTE', aspirin: 'Aspirin 75-100 mg daily (2a).', cls: 'Class 2a', why };
  }
  if (months < 3 && x.lowBleed) why.push('TAVI, low bleeding risk: VKA to INR 2.5 for at least 3 months may be considered (2b); aspirin alone is the usual choice (2a). ESC 2025: single antiplatelet by default.');
  else why.push('TAVI without another indication: lifelong aspirin 75-100 mg (2a); DAPT for 3-6 months only if needed (2b).');
  return { inr: 'None routinely', target: null, drug: 'Aspirin; anticoagulant only for AF or another indication', aspirin: 'Aspirin 75-100 mg daily.', cls: 'Class 2a', why };
}

/* ═══════════════════════════ HCM LVOT gradient model (schematic) */
export type Provocation = 'rest' | 'valsalva' | 'standing' | 'exercise';
export type HcmDrug = 'bb' | 'verapamil' | 'disopyramide' | 'cmi' | 'nitrate' | 'dhp' | 'diuretic' | 'digoxin' | 'inotrope';
/** Multipliers show direction and rough size for teaching; they are not patient data. */
export const PROVOKE: Record<Provocation, { f: number; label: string; why: string }> = {
  rest: { f: 1, label: 'Rest', why: 'Baseline loading.' },
  valsalva: { f: 2.2, label: 'Valsalva strain', why: 'The strain phase cuts venous return: a smaller LV cavity and more SAM.' },
  standing: { f: 1.8, label: 'Squat to stand', why: 'A sudden fall in preload and afterload narrows the outflow tract.' },
  exercise: { f: 2.8, label: 'Exercise', why: 'More contractility, faster rate, lower afterload: the largest provocable gradients.' },
};
export const DRUGS: Record<HcmDrug, { f: number; label: string; bad: boolean; why: string }> = {
  bb: { f: 0.75, label: 'Non-vasodilating beta-blocker', bad: false, why: 'First line: lowers contractility and rate, lengthens filling; blunts provoked gradients most.' },
  verapamil: { f: 0.85, label: 'Verapamil or diltiazem', bad: false, why: 'If a beta-blocker fails or is not tolerated; potentially harmful with gradient >100 mmHg, hypotension, rest dyspnoea, or in infants <6 weeks.' },
  disopyramide: { f: 0.65, label: 'Disopyramide (with AV-nodal blocker)', bad: false, why: 'Negative inotrope added when symptoms persist; give with a beta-blocker or verapamil.' },
  cmi: { f: 0.35, label: 'Cardiac myosin inhibitor', bad: false, why: 'Mavacamten or aficamten: fewer actin-myosin cross-bridges; start only if LVEF ≥55%, echo monitoring under REMS.' },
  nitrate: { f: 1.8, label: 'Nitrate or vasodilator', bad: true, why: 'Lowers preload and afterload so the gradient rises; stopping vasodilators is reasonable.' },
  dhp: { f: 1.6, label: 'Dihydropyridine (nifedipine, amlodipine)', bad: true, why: 'Arterial vasodilation lowers afterload and raises the gradient.' },
  diuretic: { f: 1.5, label: 'High-dose diuretic', bad: true, why: 'Under-filling shrinks the cavity; use only cautious low-dose diuretics for congestion.' },
  digoxin: { f: 1.3, label: 'Digoxin', bad: true, why: 'A positive inotrope in a hyperdynamic ventricle.' },
  inotrope: { f: 2.0, label: 'Dobutamine or other inotrope', bad: true, why: 'More contractility worsens obstruction and hypotension; phenylephrine (pure vasoconstrictor) treats hypotension in obstructive HCM.' },
};
export function hcmGradient(rest: number, prov: Provocation, drugs: HcmDrug[]) {
  let g = clamp(rest, 0, 150) * PROVOKE[prov].f;
  for (const d of drugs) g *= DRUGS[d].f;
  g = clamp(g, 0, 200);
  const cls: 'none' | 'obstructive' | 'significant' = g >= 50 ? 'significant' : g >= 30 ? 'obstructive' : 'none';
  return { g, vmax: Math.sqrt(g / 4), cls };
}
/** Late-peaking "dagger" LVOT envelope of dynamic obstruction for a given Vmax (m/s). */
export function daggerEnvelope(vmax: number, etMs = 320, n = 120) {
  const v = clamp(vmax, 0.8, 7);
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const x = i / n;
    const base = 1.0 * Math.sin(Math.PI * x) ** 0.8;           // normal ejection ~1 m/s
    const bump = (v - 1) * Math.max(0, Math.sin(Math.PI * Math.max(0, (x - 0.35) / 0.6))) ** 3; // concave rise, late peak ~0.65
    pts.push([x * etMs, Math.min(v, base + bump)]);
  }
  return pts;
}

/* ═══════════════════════════ Duke-ISCVID 2023 vs modified Duke 2000 */
export interface DukeItem { key: string; label: string; kind: 'major' | 'minor'; group: 'Microbiology' | 'Imaging' | 'Surgical' | 'Host'; in2000: 'major' | 'minor' | null; help: string }
export const DUKE_ITEMS: DukeItem[] = [
  { key: 'bcTypical', label: 'Typical organism in ≥2 separate blood culture sets', kind: 'major', group: 'Microbiology', in2000: 'major', help: 'Typical: S. aureus, S. lugdunensis, E. faecalis, most streptococci (not S. pneumoniae or S. pyogenes), Granulicatella, Abiotrophia, Gemella, HACEK. 2023 removed the timing and separate-venipuncture rules.' },
  { key: 'bcProsthetic', label: 'CoNS, C. acnes, Candida or other prosthesis-typical organism in ≥2 sets, with intracardiac prosthetic material', kind: 'major', group: 'Microbiology', in2000: 'minor', help: 'New in 2023: these count as typical only when a prosthetic valve, device or other intracardiac material is present. Under 2000 rules they were not "typical" (minor unless persistent bacteraemia was shown).' },
  { key: 'bcNontypical', label: 'Nontypical organism in ≥3 separate sets', kind: 'major', group: 'Microbiology', in2000: 'major', help: 'Organisms consistent with IE but not on the typical list (2000: persistent bacteraemia).' },
  { key: 'molecular', label: 'PCR/NAT for C. burnetii, Bartonella or T. whipplei from blood; Coxiella phase I IgG >1:800; Bartonella IgG ≥1:800', kind: 'major', group: 'Microbiology', in2000: 'minor', help: 'PCR and Bartonella serology are new major criteria (2000 accepted only Coxiella culture or serology; other serology counted as minor).' },
  { key: 'echo', label: 'Echo or cardiac CT: vegetation, perforation, aneurysm, abscess, pseudoaneurysm or fistula', kind: 'major', group: 'Imaging', in2000: 'major', help: 'Cardiac CT is new as a major imaging modality (2000: echocardiography only).' },
  { key: 'newRegurg', label: 'New significant valvular regurgitation compared with prior imaging', kind: 'major', group: 'Imaging', in2000: 'major', help: 'Imaging must show it; a changing murmur alone is not enough.' },
  { key: 'dehiscence', label: 'New partial dehiscence of a prosthetic valve', kind: 'major', group: 'Imaging', in2000: 'major', help: 'Seen on echo or CT.' },
  { key: 'pet', label: 'FDG PET/CT: abnormal uptake at valve, graft, leads or prosthesis (>3 months after implant)', kind: 'major', group: 'Imaging', in2000: null, help: 'Within 3 months of implantation the same finding is only a minor criterion.' },
  { key: 'surgery', label: 'Endocarditis seen at cardiac surgery (direct inspection)', kind: 'major', group: 'Surgical', in2000: null, help: 'New major criterion when there is no imaging major criterion and no later histologic or microbiologic confirmation.' },
  { key: 'predisp', label: 'Predisposition: prior IE, prosthetic valve, valve repair, CHD, >mild regurgitation or stenosis, endovascular CIED, HOCM, injection drug use', kind: 'minor', group: 'Host', in2000: 'minor', help: '2023 spells out transcatheter valves, endovascular devices and prior IE.' },
  { key: 'fever', label: 'Fever >38.0 °C', kind: 'minor', group: 'Host', in2000: 'minor', help: 'Documented temperature.' },
  { key: 'vascular', label: 'Vascular: emboli, septic pulmonary infarcts, cerebral or splenic abscess, mycotic aneurysm, ICH, conjunctival haemorrhage, Janeway lesions, purulent purpura', kind: 'minor', group: 'Host', in2000: 'minor', help: 'Clinical or radiological evidence, including silent emboli found on imaging.' },
  { key: 'immuno', label: 'Immunologic: glomerulonephritis, Osler nodes, Roth spots, positive rheumatoid factor', kind: 'minor', group: 'Host', in2000: 'minor', help: 'Immune-complex phenomena.' },
  { key: 'microMinor', label: 'Microbiology short of a major criterion (e.g. one positive set)', kind: 'minor', group: 'Microbiology', in2000: 'minor', help: 'A single skin commensal on valve PCR is not enough alone.' },
  { key: 'petEarly', label: 'FDG PET/CT uptake within 3 months of prosthetic implant', kind: 'minor', group: 'Imaging', in2000: null, help: 'Post-operative inflammation mimics infection in the first 3 months.' },
  { key: 'murmur', label: 'New regurgitant murmur, only when echo is not available', kind: 'minor', group: 'Host', in2000: null, help: 'A 2023 minor criterion used only without echocardiography.' },
];
export type DukeClass = 'Definite' | 'Possible' | 'Rejected';
export function dukeClassify(major: number, minor: number, opts: { pathologic?: boolean; alternate?: boolean; resolvedEarly?: boolean } = {}): { cls: DukeClass; rule: string } {
  if (opts.pathologic) return { cls: 'Definite', rule: 'Pathologic criterion: organism or active endocarditis in vegetation, cardiac tissue, explanted valve or embolus.' };
  if (opts.alternate) return { cls: 'Rejected', rule: 'Firm alternate diagnosis.' };
  if (opts.resolvedEarly) return { cls: 'Rejected', rule: 'Resolution, or no recurrence, with antibiotics for <4 days.' };
  if (major >= 2) return { cls: 'Definite', rule: `${major} major criteria (rule: 2 major).` };
  if (major >= 1 && minor >= 3) return { cls: 'Definite', rule: `1 major + ${minor} minor (rule: 1 major + 3 minor).` };
  if (minor >= 5) return { cls: 'Definite', rule: `${minor} minor criteria (rule: 5 minor).` };
  if (major >= 1 && minor >= 1) return { cls: 'Possible', rule: `1 major + ${minor} minor (rule: 1 major + 1 minor).` };
  if (minor >= 3) return { cls: 'Possible', rule: `${minor} minor criteria (rule: 3 minor).` };
  return { cls: 'Rejected', rule: `${major} major and ${minor} minor do not reach "possible".` };
}
/** Major criteria count once per domain (microbiology, imaging, surgical); each minor category counts once. */
export function dukeCount(on: Record<string, boolean>, version: '2023' | '2000') {
  const majors = new Set<string>();
  const minors = new Set<string>();
  for (const it of DUKE_ITEMS) {
    if (!on[it.key]) continue;
    const kind = version === '2023' ? it.kind : it.in2000;
    if (kind === 'major') majors.add(it.group);
    else if (kind === 'minor') minors.add(it.group === 'Microbiology' ? 'micro' : it.key === 'petEarly' ? 'imaging' : it.key);
  }
  // a microbiology finding that is minor only counts when no microbiology major is present
  if (majors.has('Microbiology')) minors.delete('micro');
  return { major: majors.size, minor: minors.size };
}

/* ═══════════════════════════ Organism-directed IE therapy (AHA 2015; ESC 2023 empirical) */
export type IeBug = 'empiric' | 'vgs' | 'ent' | 'mssa' | 'mrsa' | 'cons';
export type IeAllergy = 'none' | 'mild' | 'severe';
export interface IeInput { bug: IeBug; prosthetic: boolean; mic: number; allergy: IeAllergy; crcl: number; healthcare: boolean }
export interface IeOut { title: string; drugs: string[]; weeks: string; notes: string[]; oral: string }
export function ieRegimen(x: IeInput): IeOut {
  const notes: string[] = [];
  const crcl = clamp(x.crcl, 5, 150);
  const pv = x.prosthetic;
  const oralOk = 'Eligible for oral step-down if stable after ≥10 days IV (≥7 after surgery), TEE without abscess, left-sided (POET).';
  if (x.bug === 'empiric') {
    if (pv && x.healthcare) return { title: 'Empirical: early PVE or healthcare-associated (ESC 2023, IIb C)', drugs: ['Vancomycin 30 mg/kg/day IV in 2 doses (or daptomycin 10 mg/kg/day)', 'Gentamicin 3 mg/kg/day IV once daily', 'Rifampin 900-1200 mg/day in 2-3 doses (start 3-5 days after vancomycin)'], weeks: 'Until the organism is known', notes: ['Cultures first (3 sets).', 'Narrow as soon as the organism and MIC are known.'], oral: 'Not applicable until the organism is known.' };
    if (x.healthcare) return { title: 'Empirical: healthcare-associated NVE (ESC 2023)', drugs: ['Vancomycin 30 mg/kg/day IV in 2 doses (or daptomycin 10 mg/kg/day)', 'Gentamicin 3 mg/kg/day IV once daily'], weeks: 'Until the organism is known', notes: ['Covers MRSA and enterococci.', 'Rifampin is added only for prosthetic material.'], oral: 'Not applicable until the organism is known.' };
    if (x.allergy !== 'none') return { title: 'Empirical: community NVE or late PVE, penicillin allergy (ESC 2023)', drugs: [x.allergy === 'mild' ? 'Cefazolin 6 g/day IV in 3 doses' : 'Vancomycin 30 mg/kg/day IV in 2 doses', 'Gentamicin 3 mg/kg/day IV once daily'], weeks: 'Until the organism is known', notes: ['Cultures first.'], oral: 'Not applicable until the organism is known.' };
    return { title: 'Empirical: community-acquired NVE or late PVE (ESC 2023, IIa C)', drugs: ['Ampicillin 12 g/day IV in 4-6 doses', 'Ceftriaxone 4 g/day IV in 2 doses (or (flu)cloxacillin 12 g/day + gentamicin 3 mg/kg/day)'], weeks: 'Until the organism is known', notes: ['Covers streptococci, enterococci, MSSA and HACEK.', 'Late PVE = more than 1 year after surgery.'], oral: 'Not applicable until the organism is known.' };
  }
  if (x.bug === 'vgs') {
    const mic = clamp(x.mic, 0.001, 16);
    if (mic >= 0.5) { const e = ieRegimen({ ...x, bug: 'ent' }); return { ...e, title: 'Penicillin-resistant streptococcus (MIC ≥0.5 mcg/mL): enterococcal regimen', notes: ['MIC ≥0.5 mcg/mL: treat as enterococcal endocarditis (AHA 2015).', ...e.notes] }; }
    if (x.allergy === 'severe') return { title: 'Streptococcus, severe beta-lactam allergy', drugs: ['Vancomycin 30 mg/kg/24 h IV in 2 doses (trough-guided)'], weeks: pv ? '6 weeks' : '4 weeks', notes: ['Vancomycin only when penicillin and ceftriaxone cannot be used.'], oral: oralOk };
    if (mic <= 0.12) {
      const short = !pv && crcl >= 20;
      if (short) notes.push('Uncomplicated NVE: 2 weeks of penicillin G or ceftriaxone + gentamicin 3 mg/kg/24 h once daily is an option (not with CrCl <20 mL/min, abscess or extracardiac infection).');
      return { title: `Highly penicillin-susceptible streptococcus (MIC ${round(mic, 3)} ≤0.12 mcg/mL), ${pv ? 'prosthetic' : 'native'} valve`, drugs: [x.allergy === 'mild' ? 'Ceftriaxone 2 g/24 h IV once daily' : 'Penicillin G 12-18 million U/24 h IV (continuous or in 4-6 doses), or ceftriaxone 2 g/24 h', ...(pv ? ['± gentamicin 3 mg/kg/24 h for the first 2 weeks'] : [])], weeks: pv ? '6 weeks' : '4 weeks', notes, oral: oralOk };
    }
    return { title: `Relatively penicillin-resistant streptococcus (MIC ${round(mic, 3)}: >0.12 to <0.5), ${pv ? 'prosthetic' : 'native'} valve`, drugs: [x.allergy === 'mild' ? 'Ceftriaxone 2 g/24 h IV' : 'Penicillin G 24 million U/24 h IV', `Gentamicin 3 mg/kg/24 h for the first ${pv ? '6' : '2'} weeks${crcl < 30 ? ' (renal impairment: dose by levels or use ceftriaxone alone)' : ''}`], weeks: pv ? '6 weeks' : '4 weeks', notes, oral: oralOk };
  }
  if (x.bug === 'ent') {
    if (x.allergy === 'severe') return { title: 'Enterococcus faecalis, severe beta-lactam allergy', drugs: ['Vancomycin 30 mg/kg/24 h IV in 2 doses', 'Gentamicin 3 mg/kg/24 h'], weeks: '6 weeks', notes: ['Consider penicillin desensitization: beta-lactam regimens work better.'], oral: oralOk };
    if (crcl < 50) notes.push(`CrCl ${round(crcl, 0)} mL/min <50: double beta-lactam avoids aminoglycoside nephrotoxicity.`);
    return { title: `Enterococcus faecalis, ${pv ? 'prosthetic' : 'native'} valve`, drugs: ['Ampicillin 2 g IV every 4 hours', 'Ceftriaxone 2 g IV every 12 hours'], weeks: '6 weeks', notes: [...notes, 'Alternative with good renal function: ampicillin + gentamicin 3 mg/kg/24 h (4-6 weeks).'], oral: oralOk };
  }
  if (x.bug === 'mssa' || (x.bug === 'cons' && !pv)) {
    const base = x.allergy === 'severe' ? 'Vancomycin 30 mg/kg/24 h IV in 2 doses (daptomycin ≥8 mg/kg alternative)' : x.allergy === 'mild' ? 'Cefazolin 6 g/24 h IV in 3 doses' : 'Nafcillin or oxacillin 12 g/24 h IV in 4-6 doses, or cefazolin 6 g/24 h';
    if (pv) return { title: 'Methicillin-susceptible staphylococcus, prosthetic valve', drugs: [base, 'Rifampin 900 mg/24 h orally or IV in 3 doses', 'Gentamicin 3 mg/kg/24 h for the first 2 weeks'], weeks: '≥6 weeks (gentamicin 2 weeks)', notes: ['Surgery is often needed in staphylococcal PVE.'], oral: oralOk };
    return { title: `${x.bug === 'cons' ? 'Coagulase-negative staphylococcus' : 'MSSA'}, native valve`, drugs: [base], weeks: '6 weeks', notes: ['No gentamicin for native-valve staphylococcal IE.', 'No rifampin on native valves.', ...(x.bug === 'cons' ? ['Native-valve CoNS: treat by methicillin susceptibility (methicillin-resistant: vancomycin).'] : [])], oral: oralOk };
  }
  // MRSA, or CoNS on a prosthetic valve
  if (pv) return { title: `${x.bug === 'cons' ? 'Coagulase-negative staphylococcus' : 'MRSA'}, prosthetic valve`, drugs: ['Vancomycin 30 mg/kg/24 h IV in 2 doses (trough-guided)', 'Rifampin 900 mg/24 h in 3 doses', 'Gentamicin 3 mg/kg/24 h for the first 2 weeks'], weeks: '≥6 weeks', notes: ['If the CoNS is methicillin-susceptible, use nafcillin, oxacillin or cefazolin in place of vancomycin.'], oral: x.bug === 'cons' ? oralOk : 'MRSA was barely represented in POET: oral step-down is not supported.' };
  return { title: 'MRSA, native valve', drugs: ['Vancomycin 30 mg/kg/24 h IV in 2 doses (trough-guided)', 'or daptomycin ≥8 mg/kg/dose (2b)'], weeks: '6 weeks', notes: ['No gentamicin, no rifampin on native valves.'], oral: 'MRSA was barely represented in POET: oral step-down is not supported.' };
}

/* ═══════════════════════════ IE prophylaxis dose (AHA 2021 = ESC 2023) */
export type ProphyAgent = 'amoxicillin' | 'ampicillin' | 'cefazolin' | 'cephalexin' | 'azithro' | 'doxy';
export const PROPHY: Record<ProphyAgent, { label: string; adult: number; perKg: number; route: string; allergyOk: boolean }> = {
  amoxicillin: { label: 'Amoxicillin', adult: 2000, perKg: 50, route: 'PO', allergyOk: false },
  ampicillin: { label: 'Ampicillin', adult: 2000, perKg: 50, route: 'IM/IV', allergyOk: false },
  cefazolin: { label: 'Cefazolin or ceftriaxone', adult: 1000, perKg: 50, route: 'IM/IV', allergyOk: true },
  cephalexin: { label: 'Cephalexin', adult: 2000, perKg: 50, route: 'PO', allergyOk: true },
  azithro: { label: 'Azithromycin or clarithromycin', adult: 500, perKg: 15, route: 'PO', allergyOk: true },
  doxy: { label: 'Doxycycline', adult: 100, perKg: 2.2, route: 'PO', allergyOk: true },
};
/** Single pre-procedure dose (mg), capped at the adult dose; doxycycline 100 mg from 45 kg. */
export function prophyDose(agent: ProphyAgent, kg: number, child: boolean) {
  const a = PROPHY[agent];
  const w = clamp(kg, 1, 200);
  if (!child) return a.adult;
  if (agent === 'doxy') return w >= 45 ? 100 : round(w * 2.2, 0);
  return Math.min(a.adult, round(w * a.perKg, 0));
}

/* ═══════════════════════════ Pericarditis doses */
export function colchicineDose(kg: number, ageY: number) {
  const w = fin(kg), a = fin(ageY);
  if (a < 18 && w < 40) {
    if (a < 5) return { text: '0.5 mg once daily', src: 'ESC 2015 paediatric dose: 0.5 mg/day under 5 years' };
    return { text: '1.0-1.5 mg/day in 2-3 divided doses', src: 'ESC 2015 paediatric dose: 1.0-1.5 mg/day over 5 years' };
  }
  return w >= 70 ? { text: '0.5 mg twice daily', src: 'Weight ≥70 kg' } : { text: '0.5 mg once daily', src: 'Weight <70 kg' };
}
export function nsaidDose(kg: number, ageY: number) {
  if (fin(ageY) >= 18 || fin(kg) >= 60) return { text: 'Ibuprofen 600 mg every 8 h (or aspirin 750-1000 mg every 8 h) for 1-2 weeks, then taper (ibuprofen by 200-400 mg, aspirin by 250-500 mg every 1-2 weeks)', mg: 600 };
  const mg = Math.min(600, round(clamp(kg, 3, 60) * 10, 0));
  return { text: `Ibuprofen ${mg} mg every 8 h (10 mg/kg/dose; range 10-16 mg/kg/dose, maximum 600 mg/dose). Aspirin is avoided in children (Reye syndrome).`, mg };
}

/* ───────────── Arterial pressure with respiration (pulsus paradoxus) */
export function pulsusModel(ppericardial: number, opts: { maskAR?: boolean } = {}) {
  const p = clamp(ppericardial, 0, 20);
  let drop = 4 + 22 / (1 + Math.exp(-(p - 11) / 2)); // ~4 mmHg normal → ~26 mmHg severe
  if (opts.maskAR) drop = Math.min(drop, 6);
  const sbpExp = clamp(122 - 2.8 * p, 60, 125);
  const hr = clamp(78 + 2.6 * p, 70, 135);
  return { drop, sbpExp, sbpInsp: sbpExp - drop, hr };
}
/** Arterial waveform over `secs` s; respiration period `rr` s. Inspiration lowers systolic pressure. */
export function arterialTrace(sbpExp: number, drop: number, hr: number, secs = 8, rr = 4, dt = 0.01) {
  const pts: [number, number][] = [];
  const peaks: { t: number; sbp: number; insp: number }[] = [];
  const period = 60 / clamp(hr, 30, 200);
  const nb = Math.ceil(secs / period) + 1;
  const sbpOf = (k: number) => { const tb = k * period; const resp = (1 - Math.cos((2 * Math.PI * tb) / rr)) / 2; return { sbp: sbpExp - drop * resp, resp }; };
  for (let k = 0; k < nb; k++) { const tb = k * period; if (tb + 0.12 * period <= secs) { const b = sbpOf(k); peaks.push({ t: tb + 0.12 * period, sbp: b.sbp, insp: b.resp }); } }
  const steps = Math.round(secs / dt);
  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    const k = Math.floor(t / period);
    const { sbp } = sbpOf(k);
    const dbp = sbp * 0.62;
    const ph = (t - k * period) / period;
    let y: number;
    if (ph < 0.12) y = dbp + (sbp - dbp) * Math.sin((ph / 0.12) * (Math.PI / 2));
    else if (ph < 0.35) y = sbp - (sbp - dbp) * 0.35 * ((ph - 0.12) / 0.23);
    else if (ph < 0.42) y = sbp - (sbp - dbp) * 0.35 + (sbp - dbp) * 0.06 * Math.sin(((ph - 0.35) / 0.07) * Math.PI);
    else y = dbp + (sbp - dbp) * 0.65 * Math.exp(-(ph - 0.42) * 3.2);
    pts.push([t, y]);
  }
  return { pts, peaks };
}

/* ───────────── LV and RV pressure: constriction vs restriction */
export type Physio = 'normal' | 'constriction' | 'restriction';
export const PHYSIO = {
  normal: { lvs: 120, rvs: 25, lved: 9, rved: 5, dip: false, swingL: 4, swingR: 2, disc: false },
  constriction: { lvs: 115, rvs: 38, lved: 22, rved: 21, dip: true, swingL: 12, swingR: 8, disc: true },
  restriction: { lvs: 115, rvs: 55, lved: 28, rved: 18, dip: true, swingL: 8, swingR: 6, disc: false },
} as const;
export function ventTraces(kind: Physio, secs = 8, rr = 4, hr = 80, dt = 0.01) {
  const lv: [number, number][] = [], rv: [number, number][] = [];
  const period = 60 / hr;
  const P = PHYSIO[kind];
  const area = { li: 0, le: 0, ri: 0, re: 0 };
  const steps = Math.round(secs / dt);
  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    const k = Math.floor(t / period);
    const tb = k * period;
    const insp = (1 - Math.cos((2 * Math.PI * tb) / rr)) / 2;
    const ph = (t - tb) / period;
    const lvs = P.lvs - P.swingL * insp;                       // LV systolic always falls on inspiration
    const rvs = P.rvs + (P.disc ? P.swingR : -P.swingR) * insp; // RV rises (discordant) only in constriction
    const shape = (s: number, ed: number) => {
      if (ph < 0.38) return ed + (s - ed) * Math.sin((ph / 0.38) * Math.PI) ** 1.3;
      const d = ph - 0.38;
      if (P.dip) { const low = Math.max(1, ed * 0.12); return d < 0.04 ? ed - (ed - low) * (d / 0.04) : ed - (ed - low) * Math.exp(-(d - 0.04) / 0.025); }
      return 3 + (ed - 3) * (d / 0.62);
    };
    const l = shape(lvs, P.lved), r = shape(rvs, P.rved);
    lv.push([t, l]); rv.push([t, r]);
    if (ph < 0.38) { if (insp > 0.5) { area.li += l; area.ri += r; } else { area.le += l; area.re += r; } }
  }
  const sai = area.li > 0 && area.le > 0 && area.re > 0 ? area.ri / area.li / (area.re / area.le) : 1;
  return { lv, rv, sai, edDiff: Math.abs(P.lved - P.rved), rvsp: P.rvs, rvedp: P.rved, rvRatio: P.rved / P.rvs };
}

/* ───────────── Tamponade echo signs (qualitative: no single sign excludes tamponade) */
export interface TampInput { sizeMm: number; raCollapse: number; rvCollapse: boolean; ivcCollapse: number; mitralVar: number }
export function tamponadeSigns(x: TampInput) {
  const signs: string[] = [];
  const raLong = x.raCollapse >= 0.34;
  if (raLong) signs.push(`RA collapse for ${round(x.raCollapse * 100, 0)}% of the cycle (prolonged: more specific)`);
  else if (x.raCollapse > 0) signs.push('Brief RA collapse: sensitive but not specific');
  if (x.rvCollapse) signs.push('RV free-wall collapse in early diastole');
  if (x.ivcCollapse < 50) signs.push(`Plethoric IVC: ${round(x.ivcCollapse, 0)}% inspiratory collapse (<50%)`);
  if (x.mitralVar > 30) signs.push(`Mitral E falls ${round(x.mitralVar, 0)}% with inspiration (>30%)`);
  const n = (raLong ? 1 : 0) + (x.rvCollapse ? 1 : 0) + (x.ivcCollapse < 50 ? 1 : 0) + (x.mitralVar > 30 ? 1 : 0);
  const level = x.sizeMm <= 0 ? 'none' : n >= 3 ? 'high' : n === 2 ? 'moderate' : n === 1 ? 'low' : 'very low';
  const size = x.sizeMm > 25 ? 'very large (>25 mm)' : x.sizeMm > 20 ? 'large (>20 mm)' : x.sizeMm >= 10 ? 'moderate (10-20 mm)' : x.sizeMm > 0 ? 'small (<10 mm)' : 'no effusion';
  return { n, level, signs, size };
}

/* ═══════════════════════════ hand-worked checks */
const env = asEnvelope(4, 300);
const cp = ventTraces('constriction');
const rcm = ventTraces('restriction');
export const TESTS: SelfTest[] = [
  ['valves: Bernoulli 4 m/s = 64 mmHg', bernoulli(4), 64, 0.001],
  ['valves: Bernoulli 2.5 m/s = 25 mmHg', bernoulli(2.5), 25, 0.001],
  ['valves: LVOT 2.0 cm area = π = 3.1416 cm²', csa(2), 3.1416, 0.0001],
  ['valves: continuity AVA (2.0 cm, VTI 20/100 cm) = 0.628 cm²', continuityAva(2, 20, 100), 0.6283, 0.0001],
  ['valves: DVI 20/100 = 0.20', dvi(20, 100), 0.2, 0.0001],
  ['valves: SV 2.0 cm LVOT × 20 cm VTI = 62.8 mL', strokeVolume(2, 20), 62.83, 0.01],
  ['valves: SVi 62.83 mL / 1.9 m² = 33.1 mL/m²', indexed(strokeVolume(2, 20), 1.9), 33.07, 0.01],
  ['valves: PISA r 1.0 cm, Va 40 cm/s, Vmax 500 cm/s → EROA 0.503 cm²', pisaEroa(1, 40, 500), 0.5027, 0.0001],
  ['valves: RVol 0.5027 cm² × 150 cm = 75.4 mL', regVolume(pisaEroa(1, 40, 500), 150), 75.4, 0.05],
  ['valves: RF 75 / 150 mL = 50%', regFraction(75, 150), 50, 0.001],
  ['valves: mean gradient of constant 3 m/s = 36 mmHg', meanGradient([3, 3, 3]), 36, 0.001],
  ['valves: mean gradient of [2, 4] m/s = (16 + 64)/2 = 40 mmHg', meanGradient([2, 4]), 40, 0.001],
  ['valves: generated 4 m/s envelope mean gradient ≈ 40 mmHg', env.mg, 40, 4],
  ['valves: Mosteller BSA 170 cm, 70 kg = 1.818 m²', bsaMosteller(170, 70), 1.818, 0.001],
  ['valves: pulsus paradoxus 120 − 105 = 15 mmHg', 120 - 105, 15, 0],
  ['valves: Duke 1 major + 3 minor = Definite', dukeClassify(1, 3).cls === 'Definite' ? 1 : 0, 1, 0],
  ['valves: Duke 3 minor = Possible', dukeClassify(0, 3).cls === 'Possible' ? 1 : 0, 1, 0],
  ['valves: Duke count, typical BC + echo = 2 major', dukeCount({ bcTypical: true, echo: true }, '2023').major, 2, 0],
  ['valves: prophylaxis amoxicillin 20 kg child = 1000 mg', prophyDose('amoxicillin', 20, true), 1000, 0],
  ['valves: prophylaxis azithromycin 50 kg child capped at 500 mg', prophyDose('azithro', 50, true), 500, 0],
  ['valves: mechanical mitral INR target 3.0', prostheticPlan({ type: 'mech', pos: 'mitral', riskFactors: 0, olderGen: false, months: 12, lowBleed: true }).target ?? 0, 3, 0],
  ['valves: HCM rest 20 mmHg × Valsalva 2.2 = 44 mmHg', hcmGradient(20, 'valsalva', []).g, 44, 0.001],
  ['valves: constriction systolic area index >1 (discordance)', cp.sai > 1 ? 1 : 0, 1, 0],
  ['valves: restriction systolic area index <1 (concordance)', rcm.sai < 1 ? 1 : 0, 1, 0],
];
