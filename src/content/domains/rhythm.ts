import type { Domain, Topic, Question, Flashcard, CaseFile } from '../types';

/* Domain rhythm (source prefix rh-). Every value checked in /mnt/project-files/cardio-work/verified-rhythm.md.
   Cross-references: QT, bundle branch blocks and channelopathies live in the ecg domain; HF drugs in hf. */

const SOURCES: Domain['sources'] = [
  { id: 'rh-acc-af-2023', label: 'Joglar JA et al. 2023 ACC/AHA/ACCP/HRS guideline for the diagnosis and management of atrial fibrillation. Circulation 2024', year: 2024, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11095842/', note: 'full text read to section 6.1 and recommendation tables; later sections via reviews' },
  { id: 'rh-af-ttk', label: 'American Heart Association. Top things to know: 2023 ACC/AHA/ACCP/HRS atrial fibrillation guideline', year: 2023, url: 'https://professional.heart.org/en/science-news/2023-acc-aha-accp-hrs-guideline-for-the-diagnosis-and-management-of-atrial-fibrillation/top-things-to-know', note: 'official summary' },
  { id: 'rh-ccjm-2025', label: 'Campbell LA et al. Review of the 2023 ACC/AHA/ACCP/HRS atrial fibrillation guideline. Cleve Clin J Med 2025', year: 2025, url: 'https://www.ccjm.org/content/92/5/291', note: 'review restating guideline tables' },
  { id: 'rh-af-measures-2026', label: 'AHA/ACC. 2026 clinical performance and quality measures for patients with atrial fibrillation (Top things to know)', year: 2026, url: 'https://professional.heart.org/en/science-news/2026-clinical-performance-and-quality-measures-for-patients-with-atrial-fibrillation/top-things-to-know', note: 'summary page' },
  { id: 'rh-esc-af-2024', label: 'Van Gelder IC et al. 2024 ESC guidelines for the management of atrial fibrillation (AF-CARE). Eur Heart J 2024', year: 2024, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11666470', note: 'full text partly read; also ACC ten points to remember' },
  { id: 'rh-acc-svt-2015', label: 'Page RL et al. 2015 ACC/AHA/HRS guideline for the management of adult patients with supraventricular tachycardia. Circulation 2016', year: 2016, url: 'https://pubmed.ncbi.nlm.nih.gov/26409259/', note: 'read in a hospital-hosted copy and the AHA guideline summary' },
  { id: 'rh-esc-svt-2019', label: 'Brugada J et al. 2019 ESC guidelines for the management of patients with supraventricular tachycardia. Eur Heart J 2020', year: 2020, url: 'https://doi.org/10.1093/eurheartj/ehz467', note: 'read in the author repository copy (first ~120 000 characters) and a PMC review' },
  { id: 'rh-esc-va-2022', label: 'Zeppenfeld K et al. 2022 ESC guidelines for the management of patients with ventricular arrhythmias and the prevention of sudden cardiac death. Eur Heart J 2022', year: 2022, url: 'https://doi.org/10.1093/eurheartj/ehac262', note: 'read in a truncated repository copy (definitions, acute VT table)' },
  { id: 'rh-aha-2025-als', label: 'American Heart Association. Part 9: Adult advanced life support. 2025 AHA guidelines for CPR and emergency cardiovascular care. Circulation 2025', year: 2025, url: 'https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/adult-advanced-life-support' },
  { id: 'rh-aha-2025-tachy', label: 'American Heart Association. 2025 Adult tachyarrhythmia with a pulse algorithm', year: 2025, url: 'https://cpr.heart.org/-/media/CPR-Files/CPR-Guidelines-Files/2025-Accessible/Algorithm-ACLS-Tachyarrhythmia-LngDscrp-250726-Ed.pdf?sc_lang=en' },
  { id: 'rh-aha-2025-brady', label: 'American Heart Association. 2025 Adult bradyarrhythmia algorithm', year: 2025, url: 'https://cpr.heart.org/-/media/CPR-Files/CPR-Guidelines-Files/2025-Algorithms/Algorithm-ACLS-Bradycardia-250514.pdf?sc_lang=en' },
  { id: 'rh-aha-2025-pals-brady', label: 'American Heart Association. 2025 Pediatric bradycardia with a pulse algorithm (PALS)', year: 2025, url: 'https://cpr.heart.org/-/media/CPR-Files/CPR-Guidelines-Files/2025-Algorithms/Algorithm-PALS-Bradycardia-250121.pdf?sc_lang=en' },
  { id: 'rh-pals-tachy', label: 'American Red Cross. Pediatric tachycardia with a pulse algorithm, aligned with the 2025 resuscitation guidelines', year: 2025, url: 'https://guidelines.redcross.org/wp-content/uploads/2025/12/PALS-Pediatric-Tachycardia-with-a-Pulse.pdf', note: 'AHA PALS tachycardia page could not be read; values match PALS' },
  { id: 'rh-acc-brady-2018', label: 'Kusumoto FM et al. 2018 ACC/AHA/HRS guideline on the evaluation and management of patients with bradycardia and cardiac conduction delay. Circulation 2019', year: 2019, url: 'https://www.acc.org/-/media/Non-Clinical/Files-PDFs-Excel-MS-Word-etc/Guidelines/2018/Guidelines_Made_Simple_2018_Bradycardia.pdf', note: 'read via the ACC Guidelines Made Simple tool' },
  { id: 'rh-paces-2021', label: 'Shah MJ et al. 2021 PACES expert consensus statement on the indications and management of cardiovascular implantable electronic devices in pediatric patients. Indian Pacing Electrophysiol J 2021', year: 2021, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8577100/' },
  { id: 'rh-msd-avb', label: 'Mitchell LB. Atrioventricular block. MSD Manual Professional Version, reviewed November 2026', year: 2026, url: 'https://www.msdmanuals.com/professional/cardiovascular-disorders/specific-cardiac-arrhythmias/atrioventricular-block', note: 'secondary reference' },
  { id: 'rh-nbg', label: 'Bernstein AD et al. The revised NASPE/BPEG generic code for antibradycardia, adaptive-rate, and multisite pacing. Pacing Clin Electrophysiol 2002', year: 2002, url: 'https://pubmed.ncbi.nlm.nih.gov/11916002/', note: 'abstract only; letters of positions I-III from the code table' },
  { id: 'rh-brugada-1991', label: 'Brugada P et al. A new approach to the differential diagnosis of a regular tachycardia with a wide QRS complex. Circulation 1991', year: 1991, url: 'https://pubmed.ncbi.nlm.nih.gov/2022022/', note: 'abstract only; steps 3-4 from the published figure' },
  { id: 'rh-vereckei-2008', label: 'Vereckei A et al. New algorithm using only lead aVR for differential diagnosis of wide QRS complex tachycardia. Heart Rhythm 2008', year: 2008, url: 'https://pubmed.ncbi.nlm.nih.gov/18180024/', note: 'abstract only' },
  { id: 'rh-revert', label: 'Appelboam A et al. Postural modification to the standard Valsalva manoeuvre for emergency treatment of supraventricular tachycardias (REVERT). Lancet 2015', year: 2015, url: 'https://pubmed.ncbi.nlm.nih.gov/26314489/' },
  { id: 'rh-race2', label: 'Van Gelder IC et al. Lenient versus strict rate control in patients with atrial fibrillation (RACE II). N Engl J Med 2010', year: 2010, url: 'https://pubmed.ncbi.nlm.nih.gov/20231232/' },
  { id: 'rh-east', label: 'Kirchhof P et al. Early rhythm-control therapy in patients with atrial fibrillation (EAST-AFNET 4). N Engl J Med 2020', year: 2020, url: 'https://pubmed.ncbi.nlm.nih.gov/32865375/' },
  { id: 'rh-castle-af', label: 'Marrouche NF et al. Catheter ablation for atrial fibrillation with heart failure (CASTLE-AF). N Engl J Med 2018', year: 2018, url: 'https://pubmed.ncbi.nlm.nih.gov/29385358/' },
  { id: 'rh-castle-htx', label: 'Sohns C et al. Catheter ablation in end-stage heart failure with atrial fibrillation (CASTLE-HTx). N Engl J Med 2023', year: 2023, url: 'https://pubmed.ncbi.nlm.nih.gov/37634135/' },
  { id: 'rh-artesia', label: 'Healey JS et al. Apixaban for stroke prevention in subclinical atrial fibrillation (ARTESIA). N Engl J Med 2024', year: 2024, url: 'https://pubmed.ncbi.nlm.nih.gov/37952132/' },
  { id: 'rh-noah', label: 'Kirchhof P et al. Anticoagulation with edoxaban in patients with atrial high-rate episodes (NOAH-AFNET 6). N Engl J Med 2023', year: 2023, url: 'https://pubmed.ncbi.nlm.nih.gov/37622677/' },
  { id: 'rh-frail', label: 'Joosten LPT et al. Safety of switching from a vitamin K antagonist to a non-vitamin K antagonist oral anticoagulant in frail older patients with atrial fibrillation (FRAIL-AF). Circulation 2024', year: 2024, url: 'https://pubmed.ncbi.nlm.nih.gov/37634130/' },
  { id: 'rh-olesen', label: 'Olesen JB et al. Validation of risk stratification schemes for predicting stroke and thromboembolism in patients with atrial fibrillation: nationwide cohort study. Thromb Haemost 2012', year: 2012, url: 'https://pubmed.ncbi.nlm.nih.gov/22473219/', note: 'abstract only' },
  { id: 'rh-lip-2010', label: 'Lip GYH et al. Refining clinical risk stratification for predicting stroke and thromboembolism in atrial fibrillation using a novel risk factor-based approach (CHA2DS2-VASc). Chest 2010', year: 2010, url: 'https://pubmed.ncbi.nlm.nih.gov/19762550/', note: 'abstract only' },
  { id: 'rh-pisters', label: 'Pisters R et al. A novel user-friendly score (HAS-BLED) to assess 1-year risk of major bleeding in patients with atrial fibrillation. Chest 2010', year: 2010, url: 'https://pubmed.ncbi.nlm.nih.gov/20299623/', note: 'abstract; rates by score from a secondary table (PMC3418985)' },
  { id: 'rh-apixaban-label', label: 'Eliquis (apixaban) prescribing information. Bristol-Myers Squibb, FDA 2025', year: 2025, url: 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/202155Orig1s039%2Cs040lbl.pdf' },
  { id: 'rh-rivaroxaban-label', label: 'Xarelto (rivaroxaban) prescribing information. Janssen, FDA 2026', year: 2026, url: 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/022406s045lbl.pdf' },
  { id: 'rh-dabigatran-label', label: 'Pradaxa (dabigatran etexilate) prescribing information. Boehringer Ingelheim, FDA 2025', year: 2025, url: 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/022512s049lbl.pdf' },
  { id: 'rh-edoxaban-label', label: 'Savaysa (edoxaban) prescribing information. Daiichi Sankyo, DailyMed', year: 2025, url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e77d3400-56ad-11e3-949a-0800200c9a66' },
];

/* ═══════════════════════════ topic 1: tachycardias */
const TACHY: Topic = {
  id: 'tachy',
  name: 'Tachycardias',
  short: 'Tachy',
  pillar: 'rhythm',
  hue: 265,
  icon: 'Zap',
  oneLiner: 'Rate, QRS width, regularity and where the P wave sits: four looks that sort almost every tachycardia, and a stability check that decides whether to shock first.',
  bigIdeas: [
    'Unstable means hypotension, acutely altered mental status, shock, ischemic chest pain or acute heart failure caused by the rate: synchronize and shock, do not stop to diagnose.',
    'A regular wide-complex tachycardia is VT until proven otherwise. Only 25-30% are SVT with aberrancy, and every ECG algorithm misclassifies some.',
    'For a regular narrow tachycardia the order is vagal maneuver (modified Valsalva), adenosine 6 mg then 12 mg, then a calcium channel blocker or beta-blocker. Adenosine either ends it (AV node in the circuit) or unmasks the atrial rhythm (flutter, atrial tachycardia).',
    "Find the P wave and measure RP: buried or pseudo r' = typical AVNRT; P in the ST segment = orthodromic AVRT; long RP = atrial tachycardia, atypical AVNRT or PJRT.",
    'Pre-excited AF is the one rhythm where AV nodal blockers kill: no adenosine, beta-blocker, diltiazem, verapamil, digoxin or IV amiodarone. Cardiovert.',
    'Polymorphic VT with a long QT is torsades (magnesium, remove the drug, faster rate); with a normal QT think ischemia.',
  ],
  tools: ['rhythm-strip', 'strip-quiz', 'wct-algorithm', 'tachy-pathway'],
  facts: [
    { title: 'The words, defined', body: '- Tachycardia: heart rate > 100 /min (adult); the ACLS algorithm applies when the rate is typically >= 150 /min\n- SVT: atrial and/or ventricular rate > 100 /min at rest whose mechanism involves tissue from the His bundle or above\n- Narrow QRS: < 120 ms; wide QRS: >= 120 ms\n- RP interval: QRS onset to onset of the visible P. Short RP = RP < half the RR; long RP = RP > half the RR\n- AV dissociation: atria and ventricles beat independently (in VT the ventricles are faster)', src: ['rh-esc-svt-2019', 'rh-acc-svt-2015', 'rh-aha-2025-tachy'] },
    { title: 'Three mechanisms', body: '- Re-entry: an impulse circles two pathways with different conduction and refractoriness (AVNRT, AVRT, flutter, scar VT); starts and stops abruptly, and a premature beat can start or end it\n- Enhanced or abnormal automaticity: a focus fires faster; warms up and cools down (focal atrial tachycardia, AIVR)\n- Triggered activity: afterdepolarizations reach threshold (torsades from early afterdepolarizations with a long QT)', src: ['rh-acc-svt-2015', 'rh-esc-svt-2019'] },
    { title: 'Sinus tachycardia, IST and POTS', body: 'Sinus tachycardia: sinus rate > 100 /min, P upright in I, II, aVF; treat the cause (fever, hypovolemia, pain, anemia, PE, thyrotoxicosis). Inappropriate sinus tachycardia: sinus rate > 100 /min at rest with a mean 24-h rate > 90 /min and no cause; ivabradine alone or with a beta-blocker should be considered (ESC IIa). POTS: HR rise >= 30 /min within 30 s of standing without orthostatic hypotension.', src: ['rh-acc-svt-2015', 'rh-esc-svt-2019'] },
    { title: 'AVNRT', body: "Re-entry over two functionally distinct AV nodal pathways, fast and slow. Typical (slow-fast) AVNRT goes down the slow and up the fast pathway, so the retrograde P falls inside or just after the QRS: pseudo r' in V1 and pseudo S in the inferior leads (specific 91-100%, but sensitive only 58% and 14%). Onset often follows a PAC with a sudden long PR. Atypical forms show a visible retrograde P with a longer RP.", src: ['rh-acc-svt-2015', 'rh-esc-svt-2019'] },
    { title: 'Accessory pathways and AVRT', body: '- Manifest pathway: conducts anterogradely, so sinus rhythm shows pre-excitation (short PR, delta wave, wide QRS)\n- Concealed pathway: conducts only retrogradely; normal sinus ECG\n- Orthodromic AVRT: down the AV node, up the pathway; narrow QRS, retrograde P in the ST segment (RP usually > 90 ms, still short RP)\n- Antidromic AVRT: down the pathway, up the node; fully pre-excited wide QRS that looks like VT\n- PJRT: nearly incessant orthodromic AVRT over a slowly conducting concealed (usually posteroseptal) pathway; long RP', src: ['rh-acc-svt-2015', 'rh-esc-svt-2019'] },
    { title: 'Pre-excited AF: the dangerous one', body: 'AF conducting over a manifest pathway gives a very fast, irregularly irregular, wide QRS whose width varies beat to beat. AV nodal blockers (adenosine, beta-blockers, diltiazem, verapamil, digoxin) and IV amiodarone can speed pathway conduction and cause VF (AHA 2025: 3, Harm). Unstable: synchronized cardioversion. A shortest pre-excited RR during AF (SPERRI) <= 250 ms marks a high-risk pathway: ablate.', src: ['rh-aha-2025-als', 'rh-esc-svt-2019'] },
    { title: 'Focal and multifocal atrial tachycardia', body: '- Focal AT: organized atrial rhythm from one discrete site, rate typically 100-250 /min, discrete P waves with an isoelectric baseline, abnormal P axis, usually long RP; automatic foci warm up; AV block can occur without stopping it\n- MAT: irregular SVT with >= 3 distinct P-wave morphologies (and varying PR); always irregular; often mistaken for AF. Treat the cause: decompensated lung disease, hypoxemia, electrolytes', src: ['rh-acc-svt-2015', 'rh-esc-svt-2019'] },
    { title: 'Atrial flutter', body: 'Typical flutter is right atrial macro-re-entry that depends on the cavotricuspid isthmus (CTI). Counterclockwise (common): F waves negative in II, III, aVF and positive in V1 (sawtooth). Atrial rate typically > 250 /min (ESC: 250-330); with 2:1 conduction the ventricles run near 150 /min and one F wave hides in the QRS or T. Clockwise (reverse) flutter uses the same circuit in the other direction.', src: ['rh-acc-svt-2015', 'rh-esc-svt-2019'] },
    { title: 'Ventricular arrhythmias, defined (ESC 2022)', body: '- NSVT: 3 or more consecutive ventricular beats lasting up to 30 s\n- Sustained VT: lasts >= 30 s or needs an intervention to stop\n- Monomorphic: same QRS beat to beat; polymorphic: continually changing\n- Torsades de pointes: polymorphic VT with QT prolongation, QRS twisting around the baseline\n- VF: chaotic undulations irregular in timing and morphology\n- Electrical storm: >= 3 episodes in 24 h, >= 5 min apart, each needing an intervention', src: ['rh-esc-va-2022'] },
    { title: 'Wide-complex tachycardia: default to VT', body: 'Only about 25-30% of wide-complex tachycardias are SVT, so calling every one VT is about as accurate as the published ECG algorithms (specificity 40-80%, accuracy about 75% or lower). Proof of VT on the strip: AV dissociation, capture beats (a sinus beat sneaks through: narrow) and fusion beats (sinus and ventricular wavefronts meet: intermediate shape). Hemodynamic stability does not exclude VT.', src: ['rh-esc-svt-2019'] },
    { title: 'Brugada 1991 algorithm', body: '1. No RS complex in any precordial lead (concordance) = VT\n2. RS interval (R onset to S nadir) > 100 ms in any precordial lead = VT\n3. AV dissociation = VT\n4. VT morphology criteria in V1-V2 and V6 = VT; otherwise SVT with aberrancy\nDerivation: 554 wide-complex tachycardias (384 VT), sensitivity 98.7%, specificity 96.5%; later cohorts did worse.', src: ['rh-brugada-1991', 'rh-esc-svt-2019'] },
    { title: 'Vereckei aVR algorithm (2008)', body: 'Lead aVR only:\n1. Initial R wave = VT\n2. Initial r or q > 40 ms = VT\n3. Notch on the initial downstroke of a predominantly negative QRS = VT\n4. vi/vt <= 1 = VT; > 1 = SVT (vi and vt = voltage travelled in the first and last 40 ms)\nLogic: aberrancy starts fast through the His-Purkinje system (large vi); VT starts slowly in muscle (small vi).', src: ['rh-vereckei-2008'] },
    { title: 'Accelerated idioventricular rhythm', body: 'A wide, regular ventricular rhythm slightly faster than the sinus rate and far slower than VT; it takes over as the sinus slows and gives fusion beats at the handover. Typical after reperfusion; usually benign and self-limited. Do not suppress it with antiarrhythmics: it may be the only rhythm when the sinus slows.', src: ['rh-esc-va-2022'] },
    { title: 'Unstable: synchronized cardioversion', body: 'Instability from the rate (hypotension, acutely altered mental status, shock, ischemic chest discomfort, acute HF): synchronized cardioversion, with sedation when possible. 2025 ACLS: use the device-specific energy, or maximum if unknown (the fixed joule values of older algorithms are no longer printed). AF: initial >= 200 J (2a); flutter: 200 J may be reasonable (2b); biphasic preferred. Sustained polymorphic VT: unsynchronized shock at maximum energy.', src: ['rh-aha-2025-tachy', 'rh-aha-2025-als'], updated: 'Updated 2025' },
    { title: 'Stable regular narrow-complex: vagal, adenosine, then nodal blockers', body: '- Vagal maneuver first; modified Valsalva (40 mmHg strain for 15 s semi-recumbent, then lie flat with legs raised) converted 43% vs 17% with standard Valsalva (REVERT)\n- Adenosine 6 mg rapid IV push with a saline flush, then 12 mg if needed; start at about 1 mg after heart transplant or through a central line\n- Then IV diltiazem 0.25 mg/kg over 2 min (infusion 5-15 mg/h), verapamil 5-10 mg over 2 min, or metoprolol 2.5-5 mg over 2 min (repeat every 10 min, up to 3 doses)', src: ['rh-revert', 'rh-aha-2025-tachy', 'rh-acc-svt-2015', 'rh-aha-2025-als'], updated: 'Updated 2025' },
    { title: 'Stable wide-complex tachycardia', body: '- Adenosine only if regular and monomorphic (diagnostic and therapeutic; 2b)\n- Procainamide 20-50 mg/min until the arrhythmia stops, hypotension, QRS widens > 50% or 17 mg/kg; maintenance 1-4 mg/min; avoid with long QT or HF\n- Amiodarone 150 mg over 10 min, repeat as needed, then 1 mg/min for 6 h\n- ESC 2022: tolerated sustained monomorphic VT: DC cardioversion first line when sedation risk is low (I); procainamide IIa; amiodarone IIb\n- Never verapamil or diltiazem in a wide-complex tachycardia (3, Harm)', src: ['rh-aha-2025-tachy', 'rh-aha-2025-als', 'rh-esc-va-2022'], varies: true },
    { title: 'Polymorphic VT and torsades', body: 'Sustained: unsynchronized shock. Long QT (torsades): stop QT-prolonging drugs, correct potassium and magnesium; IV magnesium may be considered for recurrences (2b); pause-dependent torsades: overdrive pacing or isoproterenol with expert help. Normal QT: magnesium does not help (3, No Benefit); treat ischemia, consider lidocaine or amiodarone. QT measurement and drug lists are in the ECG section.', src: ['rh-aha-2025-als', 'rh-esc-va-2022'] },
    { title: 'Children: SVT and its doses', body: 'Infant SVT is usually >= 220 /min and childhood SVT >= 180 /min, with an abrupt, fixed rate and absent or abnormal P waves; sinus tachycardia is slower and varies. Adenosine 0.1 mg/kg (max 6 mg), then 0.2 mg/kg (max 12 mg), by rapid push with a 5-10 mL flush. Synchronized cardioversion 0.5-1 J/kg, then 2 J/kg.', src: ['rh-pals-tachy'] },
  ],
  traps: [
    'Giving adenosine, a beta-blocker, diltiazem, verapamil, digoxin or IV amiodarone to an irregular, very fast, wide tachycardia: pre-excited AF can degenerate to VF.',
    'Calling a wide-complex tachycardia SVT with aberrancy because the patient is young, alert or normotensive. Stability does not exclude VT.',
    'Missing 2:1 flutter: a regular narrow rhythm fixed near 150 /min with a "P" in the T wave is flutter until proven otherwise; adenosine or vagal maneuvers unmask the F waves.',
    'Treating MAT as AF (anticoagulation, cardioversion): count the P-wave shapes; MAT has >= 3 and an isoelectric baseline.',
    'Pushing adenosine slowly or through a distal vein without a flush: its half-life is seconds. Conversely, 6 mg can cause prolonged asystole after heart transplant or through a central line; start at about 1 mg there.',
    'Suppressing AIVR after reperfusion with an antiarrhythmic: it is usually benign and may be the escape rhythm.',
    'Giving magnesium for polymorphic VT with a normal QT and calling it treated: look for ischemia.',
  ],
};

const Q_TACHY: Question[] = [
  { id: 'tachy-1', topic: 'tachy', stem: "A 31-year-old woman has palpitations for 40 minutes. BP 118/74 mmHg, alert. ECG: regular narrow-complex tachycardia 186 /min, no visible P waves, a small r' in V1 absent on her old ECG. A standard Valsalva failed. Best next step?", choices: ['Synchronized cardioversion now', 'Modified Valsalva: strain, then lie flat, legs raised', 'IV amiodarone 150 mg over 10 minutes', 'Oral metoprolol and discharge home'], answer: 1, why: "She is stable with typical AVNRT (pseudo r'). REVERT showed the postural modification converts 43% vs 17% with standard Valsalva, so it is worth doing before adenosine. Cardioversion is for instability, amiodarone is not first line for regular SVT, and discharge without termination is premature.", src: ['rh-revert', 'rh-aha-2025-tachy'] },
  { id: 'tachy-2', topic: 'tachy', stem: 'A 24-year-old man with palpitations has an irregularly irregular tachycardia at 250 /min with wide QRS complexes that vary in width. BP 112/70 mmHg. Which drug is contraindicated?', choices: ['Procainamide', 'Propofol for procedural sedation', 'Diltiazem', 'None, while the BP holds'], answer: 2, why: 'This is pre-excited AF. Diltiazem, verapamil, beta-blockers, digoxin, adenosine and IV amiodarone block the AV node and can accelerate conduction over the pathway into VF (AHA 2025: 3, Harm). Cardioversion under sedation is the safe choice, and procainamide slows pathway conduction.', src: ['rh-aha-2025-als', 'rh-esc-svt-2019'] },
  { id: 'tachy-3', topic: 'tachy', stem: 'A 66-year-old with prior anterior MI has a regular wide-complex tachycardia at 168 /min, BP 104/68 mmHg, alert. V1-V6 are all negative. What does the first Brugada step show?', choices: ['SVT with LBBB aberrancy', 'Indeterminate: go to step 2', 'Antidromic AVRT', 'VT: no precordial RS complex'], answer: 3, why: 'Negative concordance means no lead V1-V6 has an RS complex, which is VT at step 1 and the algorithm stops there. Antidromic AVRT can rarely show concordance, but with infarct scar VT is the diagnosis to act on, and aberrancy does not produce concordance.', src: ['rh-brugada-1991'] },
  { id: 'tachy-4', topic: 'tachy', stem: 'Lead aVR in a wide-complex tachycardia starts with a broad, dominant R wave. Per Vereckei 2008, this means:', choices: ['VT, at step 1', 'SVT with aberrancy', 'Go to step 2 and time the r', 'Pre-excitation, at step 4'], answer: 0, why: 'An initial R in aVR means activation starts at the apex or inferior wall and travels toward aVR, which normal His-Purkinje conduction never does: VT at step 1. Timing the initial r or q (step 2) only matters when there is no initial R, and vi/vt is the last step.', src: ['rh-vereckei-2008'] },
  { id: 'tachy-5', topic: 'tachy', stem: 'A 54-year-old has a regular narrow tachycardia at exactly 150 /min. Adenosine 6 mg produces 4 seconds of sawtooth waves negative in II, III and aVF, then the same rhythm resumes. Diagnosis?', choices: ['AVNRT that failed to end', 'Typical flutter with 2:1 block', 'Sinus tachycardia', 'Orthodromic AVRT'], answer: 1, why: 'Adenosine briefly blocked the AV node and unmasked flutter waves negative inferiorly, the counterclockwise CTI-dependent pattern; the node is not part of the circuit, so the rhythm continued. AVNRT and AVRT use the node and would terminate, and sinus tachycardia would show normal P waves.', src: ['rh-acc-svt-2015', 'rh-esc-svt-2019'] },
  { id: 'tachy-6', topic: 'tachy', stem: 'A 79-year-old with a COPD exacerbation has an irregular rhythm at 124 /min. Lead II shows P waves of four different shapes, variable PR and an isoelectric baseline. Best management?', choices: ['Anticoagulate and plan cardioversion', 'Urgent synchronized cardioversion', 'Treat the COPD, hypoxemia and electrolytes', 'IV adenosine to terminate the rhythm'], answer: 2, why: 'At least 3 distinct P morphologies in an irregular rhythm define multifocal atrial tachycardia, which tracks the underlying lung disease. It is not AF, so cardioversion and AF anticoagulation rules do not apply, and adenosine does not end an automatic atrial rhythm.', src: ['rh-acc-svt-2015'] },
  { id: 'tachy-7', topic: 'tachy', stem: 'A patient on sotalol has runs of polymorphic VT; between runs the QT is 620 ms and runs start after a pause. She has a pulse between runs. Which plan fits best?', choices: ['IV amiodarone 150 mg', 'IV procainamide 20-50 mg/min', 'Synchronized cardioversion now', 'Stop sotalol, give K, Mg, faster rate'], answer: 3, why: 'Pause-dependent torsades from a QT-prolonging drug needs the drug stopped, potassium and magnesium replaced (magnesium 2b for recurrences) and, if it recurs, a faster rate by overdrive pacing or isoproterenol with expert help. Amiodarone and procainamide prolong the QT, and polymorphic VT cannot be synchronized; sustained runs get unsynchronized shocks.', src: ['rh-aha-2025-als'] },
  { id: 'tachy-8', topic: 'tachy', stem: 'A 70 kg man in stable monomorphic VT receives procainamide at 30 mg/min. After 18 minutes the QRS has widened from 160 ms to 250 ms; BP is unchanged and VT persists. Next step?', choices: ['Stop procainamide: QRS up by > 50%', 'Continue to 17 mg/kg (1190 mg)', 'Add IV verapamil 5 mg', 'Double the rate to 60 mg/min'], answer: 0, why: 'Procainamide stops when the arrhythmia is suppressed, hypotension develops, the QRS widens by more than 50% (160 to 250 ms is 56%) or 17 mg/kg is reached. Verapamil is harmful in wide-complex tachycardia and 50 mg/min is the top rate; cardioversion is the next option.', src: ['rh-aha-2025-tachy'] },
  { id: 'tachy-9', topic: 'tachy', stem: 'A 9-month-old is irritable and pale with a heart rate of 260 /min, narrow QRS, no visible P waves, BP normal for age. Vagal maneuvers failed and IV access is in place. First drug?', choices: ['Adenosine 6 mg rapid push', 'Adenosine 0.1 mg/kg rapid push', 'Amiodarone 5 mg/kg over 20 min', 'Adenosine 0.2 mg/kg over 2 min'], answer: 1, why: 'Probable infant SVT (>= 220 /min, no P waves) with a preserved BP: adenosine 0.1 mg/kg (max 6 mg) rapid push with a flush, then 0.2 mg/kg (max 12 mg). A fixed 6 mg dose ignores weight, a slow push wastes a drug with a half-life of seconds, and amiodarone is for refractory cases with expert input.', src: ['rh-pals-tachy'] },
  { id: 'tachy-10', topic: 'tachy', stem: 'A 63-year-old man 2 hours after primary PCI develops a wide regular rhythm at 82 /min with fusion beats as the sinus rate slows. BP 128/76 mmHg. Management?', choices: ['IV amiodarone bolus and infusion', 'Lidocaine 1 mg/kg IV bolus', 'Observe: accelerated idioventricular rhythm', 'Synchronized cardioversion'], answer: 2, why: 'A wide regular ventricular rhythm just faster than the sinus rate, with fusion at the handover, after reperfusion is AIVR: usually benign and self-limited. Suppressing it can leave no rhythm if the sinus slows, and cardioversion is for unstable tachycardia, not an 82 /min rhythm.', src: ['rh-esc-va-2022'] },
];

const F_TACHY: Flashcard[] = [
  { id: 'fc-tachy-1', topic: 'tachy', front: 'SVT (definition)', back: 'Rate > 100 /min at rest whose mechanism involves the His bundle or tissue above it.' },
  { id: 'fc-tachy-2', topic: 'tachy', front: 'Short RP vs long RP', back: 'RP < half the RR = short RP (typical AVNRT, orthodromic AVRT). RP > half the RR = long RP (atrial tachycardia, atypical AVNRT, PJRT).' },
  { id: 'fc-tachy-3', topic: 'tachy', front: 'Typical AVNRT on the ECG', back: "Regular narrow tachycardia; retrograde P buried in or just after the QRS: pseudo r' in V1, pseudo S in II, III, aVF." },
  { id: 'fc-tachy-4', topic: 'tachy', front: 'Orthodromic vs antidromic AVRT', back: 'Orthodromic: down the AV node, up the pathway, narrow QRS. Antidromic: down the pathway, up the node, fully pre-excited wide QRS.' },
  { id: 'fc-tachy-5', topic: 'tachy', front: 'Manifest vs concealed accessory pathway', back: 'Manifest conducts anterogradely (pre-excitation on the sinus ECG). Concealed conducts only retrogradely (normal sinus ECG; can still cause orthodromic AVRT).' },
  { id: 'fc-tachy-6', topic: 'tachy', front: 'MAT (definition)', back: 'Irregular SVT with >= 3 distinct P-wave morphologies; always irregular.' },
  { id: 'fc-tachy-7', topic: 'tachy', front: 'Typical counterclockwise flutter', back: 'CTI-dependent right atrial re-entry; F waves negative in II, III, aVF and positive in V1; atrial rate about 250-330 /min; 2:1 gives about 150 /min.' },
  { id: 'fc-tachy-8', topic: 'tachy', front: 'Sustained VT vs NSVT (ESC 2022)', back: 'Sustained: >= 30 s or needs an intervention. NSVT: 3 beats up to 30 s.' },
  { id: 'fc-tachy-9', topic: 'tachy', front: 'Electrical storm', back: '>= 3 episodes of sustained ventricular arrhythmia in 24 h, >= 5 min apart, each needing an intervention.' },
  { id: 'fc-tachy-10', topic: 'tachy', front: 'Proof of VT on a strip', back: 'AV dissociation, capture beats (narrow) and fusion beats (intermediate shape).' },
  { id: 'fc-tachy-11', topic: 'tachy', front: 'Brugada 1991: four steps', back: '1 no precordial RS; 2 RS > 100 ms; 3 AV dissociation; 4 VT morphology in V1-V2 and V6. Any yes = VT.' },
  { id: 'fc-tachy-12', topic: 'tachy', front: 'Vereckei aVR: four steps', back: '1 initial R; 2 initial r or q > 40 ms; 3 notch on the negative downstroke; 4 vi/vt <= 1. Any yes = VT.' },
  { id: 'fc-tachy-13', topic: 'tachy', front: 'Adult adenosine (2025 ACLS)', back: '6 mg rapid IV push with a saline flush, then 12 mg if needed. About 1 mg after heart transplant or via a central line.' },
  { id: 'fc-tachy-14', topic: 'tachy', front: 'Procainamide stop points', back: 'Arrhythmia suppressed, hypotension, QRS widens > 50%, or 17 mg/kg given. Infuse 20-50 mg/min; avoid with long QT or HF.' },
  { id: 'fc-tachy-15', topic: 'tachy', front: 'Pediatric SVT doses', back: 'Adenosine 0.1 mg/kg (max 6 mg), then 0.2 mg/kg (max 12 mg). Synchronized cardioversion 0.5-1 J/kg, then 2 J/kg.' },
];

const C_TACHY: CaseFile[] = [
  {
    id: 'case-tachy-1', topic: 'tachy', title: 'Wide and regular at 172', setting: 'Emergency department, adult',
    steps: [
      {
        prompt: 'A 64-year-old man with an anterior MI 6 years ago has palpitations for 1 hour. He is alert. What first?',
        data: [{ label: 'HR', value: '172 /min, regular', flag: 'high' }, { label: 'BP', value: '108/72 mmHg' }, { label: 'QRS', value: '170 ms', flag: 'high' }, { label: 'SpO2', value: '97%' }],
        choices: [
          { text: 'Judge stability, pads on, 12-lead ECG', correct: true, feedback: 'Right. No hypotension, altered mentation, shock, ischemic pain or acute HF: he is stable, so there is time for a 12-lead, but pads go on now.' },
          { text: 'Immediate synchronized cardioversion', feedback: 'Cardioversion is for instability. He is stable; the 12-lead guides therapy, with pads on in case he worsens.' },
          { text: 'IV verapamil 5 mg over 2 minutes', feedback: 'Verapamil in a wide-complex tachycardia can cause collapse (3, Harm).' },
        ],
      },
      {
        prompt: 'The 12-lead shows RS complexes in V3-V4 with an RS interval of 120 ms. P waves are not clearly seen. What does Brugada step 2 say?',
        data: [{ label: 'Precordial RS', value: 'present in V3, V4' }, { label: 'Longest RS interval', value: '120 ms', flag: 'high' }],
        choices: [
          { text: 'SVT with aberrancy, since an RS exists', feedback: 'An RS complex only gets you past step 1. Step 2 asks how long it lasts.' },
          { text: 'VT: RS interval > 100 ms', correct: true, feedback: 'Right. A slow R-to-S nadir means slow muscle-to-muscle activation: VT at step 2.' },
          { text: 'Cannot tell without his old ECG', feedback: 'An old ECG helps, but the algorithm already says VT, and the default for any wide-complex tachycardia with scar is VT.' },
        ],
      },
      {
        prompt: 'He stays stable. Which drug fits the 2025 ACLS algorithm?',
        choices: [
          { text: 'Procainamide 20-50 mg/min, max 17 mg/kg', correct: true, feedback: 'Right. Watch for hypotension and QRS widening > 50%; avoid it in HF or long QT. Amiodarone 150 mg over 10 min is the alternative.' },
          { text: 'Adenosine 6 mg, repeated every 2 minutes', feedback: 'Adenosine may be considered once for regular monomorphic WCT as a diagnostic test; repeated doses do not treat scar VT.' },
          { text: 'Metoprolol 5 mg IV, three doses', feedback: 'Beta-blockers are not the ACLS drug for stable monomorphic VT and add hypotension risk.' },
        ],
      },
      {
        prompt: 'During the infusion his BP falls to 78/50 mmHg and he becomes drowsy. Next?',
        data: [{ label: 'BP', value: '78/50 mmHg', flag: 'low' }, { label: 'GCS', value: '13', flag: 'low' }],
        choices: [
          { text: 'Stop the infusion and give 1 L of fluid', feedback: 'Stop the infusion, yes, but he is now unstable from VT: electricity, not fluid, ends it.' },
          { text: 'Switch to amiodarone 150 mg', feedback: 'He is now unstable; drugs are too slow.' },
          { text: 'Synchronized cardioversion', correct: true, feedback: 'Right. Sedate if it does not delay the shock, use the device energy (maximum if unknown) and synchronize: monomorphic QRS with a pulse.' },
        ],
      },
      {
        prompt: 'Sinus rhythm returns. LVEF is 30%. What is the long-term question?',
        choices: [
          { text: 'Ischemia work-up, VT substrate and ICD', correct: true, feedback: 'Right. Sustained VT with scar and low EF needs an ischemia work-up and ICD evaluation; catheter ablation reduces recurrences.' },
          { text: 'Discharge on aspirin as a one-off event', feedback: 'Sustained scar VT recurs, and with LVEF 30% sudden death risk is high.' },
          { text: 'Lifelong oral procainamide', feedback: 'Oral class I drugs increase mortality after MI; they are not the long-term plan.' },
        ],
      },
    ],
    takeaway: 'Stability first; then assume VT in a wide regular tachycardia, especially with scar. Procainamide or amiodarone for stable VT, synchronized shock the moment it becomes unstable.',
    src: ['rh-aha-2025-tachy', 'rh-aha-2025-als', 'rh-brugada-1991', 'rh-esc-va-2022'],
  },
  {
    id: 'case-tachy-2', topic: 'tachy', title: 'A fast, quiet infant', setting: 'Pediatric emergency department',
    steps: [
      {
        prompt: 'A 6-week-old has fed poorly for a day. She is pale and tachypneic but responsive. What does the monitor most likely show?',
        data: [{ label: 'HR', value: '278 /min, fixed', flag: 'high' }, { label: 'QRS', value: 'narrow' }, { label: 'P waves', value: 'not seen' }, { label: 'Capillary refill', value: '3 s', flag: 'high' }],
        choices: [
          { text: 'Sinus tachycardia from dehydration', feedback: 'Infant sinus tachycardia is usually below 220 /min and varies with activity; this rate is fixed with no P waves.' },
          { text: 'SVT', correct: true, feedback: 'Right. >= 220 /min in an infant, abrupt, fixed, no visible P: SVT.' },
          { text: 'Ventricular tachycardia', feedback: 'The QRS is narrow; VT is wide and rare in infants.' },
        ],
      },
      {
        prompt: 'She is alert with a BP normal for age. First intervention while IV access is placed?',
        choices: [
          { text: 'Ice water to the face', correct: true, feedback: 'Right. A vagal maneuver is reasonable as long as it does not delay adenosine or cardioversion.' },
          { text: 'Pressure on the eyeballs', feedback: 'Ocular pressure can injure the eye and is not used.' },
          { text: 'Oral propranolol', feedback: 'Too slow for an infant with poor perfusion.' },
        ],
      },
      {
        prompt: 'No change. She weighs 4.5 kg and has a good IV. Adenosine dose?',
        data: [{ label: 'Weight', value: '4.5 kg' }],
        choices: [
          { text: '0.45 mg rapid push, then a 5-10 mL flush', correct: true, feedback: 'Right: 0.1 mg/kg. The second dose is 0.2 mg/kg (0.9 mg).' },
          { text: '6 mg rapid push', feedback: '6 mg is the adult first dose and the pediatric maximum, more than 13 times her weight-based dose.' },
          { text: '0.45 mg pushed over 1 minute', feedback: 'Adenosine is gone in seconds; a slow push never reaches the AV node.' },
        ],
      },
      {
        prompt: 'The second dose fails and she becomes mottled with BP 50/30 mmHg. Next?',
        data: [{ label: 'BP', value: '50/30 mmHg', flag: 'low' }],
        choices: [
          { text: 'A third adenosine dose of 0.3 mg/kg', feedback: 'She is now in shock; do not keep cycling drugs.' },
          { text: 'Synchronized cardioversion, 0.5-1 J/kg', correct: true, feedback: 'Right: about 2-5 J, then 2 J/kg if needed, sedating if it does not delay the shock.' },
          { text: 'Unsynchronized defibrillation 4 J/kg', feedback: 'She has a pulse and an organized rhythm: synchronize, at the lower energy.' },
        ],
      },
    ],
    takeaway: 'Infant SVT runs >= 220 /min at a fixed rate. Vagal maneuver, then adenosine 0.1 then 0.2 mg/kg by rapid push, and synchronized cardioversion 0.5-1 J/kg then 2 J/kg once perfusion fails.',
    src: ['rh-pals-tachy'],
  },
];

/* ═══════════════════════════ topic 2: bradycardias and blocks */
const BRADY: Topic = {
  id: 'brady',
  name: 'Bradycardias and blocks',
  short: 'Brady/AVB',
  pillar: 'rhythm',
  hue: 280,
  icon: 'Timer',
  oneLiner: 'Find every P wave, ask whether each one conducts and with what PR, and decide whether the block sits in the AV node (usually benign) or below it (pace).',
  bigIdeas: [
    'March out the P waves first. Most errors in reading blocks come from missing a P hidden in a T wave or calling a blocked PAC a dropped beat.',
    'Mobitz I: PR lengthens by shrinking steps until a P drops, so RR shortens before the pause and the pause is shorter than two PP intervals. Mobitz II: PR constant, then a sudden drop, usually with a wide QRS.',
    '2:1 block cannot be labelled I or II from the strip: there are never two conducted PR intervals in a row to compare. Use QRS width, PR, exercise or an EP study.',
    'Acquired Mobitz II, high-grade and third-degree AV block without a reversible cause need a permanent pacemaker whatever the symptoms; sinus node dysfunction and first-degree or Mobitz I block need one only when symptoms match the bradycardia.',
    'Acute symptomatic bradycardia: atropine 1 mg (repeat every 3-5 min, max 3 mg), then pacing or a dopamine or epinephrine infusion. Look for drugs, hyperkalemia, ischemia, hypothyroidism and Lyme disease before committing to a device.',
    'A pacemaker ECG is read as a timing problem: every spike should capture, every intrinsic beat should be sensed, and nothing else should inhibit the device.',
  ],
  tools: ['av-block-ladder', 'wenckebach-calc', 'brady-pathway', 'pacemaker-sim'],
  facts: [
    { title: 'Sinus node dysfunction, defined', body: '- Sinus bradycardia: sinus rate < 50 /min\n- Sinus pause: the sinus node fires > 3 s after the last atrial depolarization\n- Sinoatrial exit block: block between the sinus node and the atrium; group beating and pauses that are multiples of the PP\n- Tachy-brady syndrome: bradycardia or pauses alternating with atrial tachyarrhythmias; a long pause often follows the end of the tachycardia\n- Chronotropic incompetence: failure to raise the rate with activity, often < 80% of the expected heart rate reserve', src: ['rh-acc-brady-2018'] },
    { title: 'AV block, defined (2018 ACC/AHA/HRS)', body: '- First-degree: 1:1 conduction with PR > 200 ms (more exactly, AV delay)\n- Second-degree Mobitz I: constant P rate, PR varies, a P periodically fails to conduct\n- Second-degree Mobitz II: constant P rate, constant PR, a P periodically fails to conduct (2:1 excluded)\n- 2:1 AV block: every other P conducts\n- High-grade (advanced): >= 2 consecutive P waves at a constant physiologic rate fail to conduct, but some do conduct\n- Third-degree (complete): no AV conduction', src: ['rh-acc-brady-2018'] },
    { title: 'Wenckebach arithmetic', body: 'With a constant PP, each RR = PP + (this PR increment). The PR grows by shrinking steps (for example +100, then +50 ms), so the RR shortens before the drop. The pause that contains the blocked P = 2 × PP − (total PR growth), always shorter than two PP intervals. Grouped beating is the bedside clue.', src: ['rh-acc-brady-2018', 'rh-msd-avb'] },
    { title: 'Where is the block?', body: '- Mobitz I with a narrow QRS: nearly always the AV node; benign in most\n- Mobitz II: always pathologic; His bundle in about 25%, bundle branches in the rest; often a wide QRS\n- 2:1 block: level unclear from the strip. Narrow QRS and long PR point to the node, wide QRS to the His-Purkinje system; exercise testing (2a) or an EP study (2b) can localize it', src: ['rh-msd-avb', 'rh-acc-brady-2018'] },
    { title: 'Complete heart block and escape rhythms', body: 'P waves march at their own rate, QRS complexes at a slower regular rate, and the PR varies at random. Junctional escape (block above the bifurcation): narrow QRS, about 35-50 /min. Ventricular escape (below): wide QRS, about 20-40 /min and unreliable. The atrial rate is faster than the ventricular rate.', src: ['rh-msd-avb'] },
    { title: 'AV dissociation is not always heart block', body: 'AV dissociation means atria and ventricles beat independently. In complete heart block the atrial rate is faster and no P conducts even when well timed. When the sinus slows below a junctional or ventricular rhythm (or in VT), the ventricles are faster and appropriately timed P waves still conduct (capture): that is AV dissociation without block.', src: ['rh-msd-avb', 'rh-acc-brady-2018'] },
    { title: 'Bundle branch and fascicular blocks', body: '- Complete RBBB or LBBB: QRS >= 120 ms (incomplete 110-119 ms)\n- Nonspecific intraventricular conduction delay: QRS > 110 ms without RBBB or LBBB morphology\n- LAFB: QRS < 120 ms, axis -45 to -90 deg, qR in aVL\n- LPFB: QRS < 120 ms, axis 90-180 deg, rS in I and aVL\n- New LBBB: echocardiogram first (structural disease likely)\n- Syncope with BBB and HV interval > 70 ms, or alternating BBB: permanent pacing (I)\nMorphology criteria in detail: see the ECG section.', src: ['rh-acc-brady-2018'] },
    { title: 'Reversible causes to look for first', body: '- Drugs: beta-blockers, nondihydropyridine calcium channel blockers, digoxin, antiarrhythmics (amiodarone, sotalol, flecainide), ivabradine, clonidine, lithium, donepezil\n- Hyperkalemia, hypothyroidism, hypothermia, hypoxia, acidosis\n- Ischemia or infarction\n- Infection, particularly Lyme carditis\n- Sleep apnea, high vagal tone\n- Infiltrative disease: cardiac sarcoidosis, amyloidosis, hemochromatosis', src: ['rh-acc-brady-2018', 'rh-msd-avb'] },
    { title: 'Acute adult bradycardia (AHA 2025)', body: 'HR typically < 50 /min with hypotension, acutely altered mental status, shock, ischemic chest discomfort or acute HF:\n- Atropine 1 mg IV, repeat every 3-5 min, maximum 3 mg\n- If ineffective: transcutaneous pacing and/or dopamine 5-20 mcg/kg/min or epinephrine 2-10 mcg/min\n- Expert consultation; transvenous pacing if refractory (2a)\nThe 2018 bradycardia guideline gives atropine 0.5-1 mg; avoid atropine after heart transplant (denervated heart).', src: ['rh-aha-2025-brady', 'rh-aha-2025-als', 'rh-acc-brady-2018'], varies: true, updated: 'Updated 2025' },
    { title: 'Children with bradycardia (PALS 2025)', body: 'In a child, bradycardia with cardiopulmonary compromise is treated first with oxygenation and ventilation. If HR stays < 60 /min with compromise: start CPR. Epinephrine 0.01 mg/kg IV/IO (max 1 mg), repeat every 3-5 min. Atropine 0.02 mg/kg (max single dose 0.5 mg), may repeat once, for increased vagal tone or primary AV block. Consider pacing.', src: ['rh-aha-2025-pals-brady'] },
    { title: 'Permanent pacing: who needs it (2018)', body: '- Acquired Mobitz II, high-grade or third-degree AV block not due to a reversible or physiologic cause: pace, regardless of symptoms\n- First-degree or Mobitz I block: pace only if symptoms clearly match the block\n- Sinus node dysfunction: pace only if symptoms correlate with bradycardia; asymptomatic sinus bradycardia or pauses, and sleep-related bradycardia: no pacing (3, Harm)\n- Temporary pacing for instability despite drugs: transvenous 2a, transcutaneous 2b', src: ['rh-acc-brady-2018'] },
    { title: 'Congenital and postoperative heart block in children', body: 'Neonatal autoimmune heart block follows maternal anti-SSA/SSB (anti-Ro/La) antibodies. 2021 PACES: pace congenital complete AV block with symptomatic bradycardia, a wide QRS escape, complex ventricular ectopy or ventricular dysfunction (I); an asymptomatic neonate or infant with a mean ventricular rate <= 50 /min (I); with complex congenital heart disease, hemodynamic compromise or a mean rate < 60-70 /min (I). Postoperative advanced second- or third-degree block persisting >= 7-10 days after cardiac surgery: pace (I).', src: ['rh-paces-2021', 'rh-msd-avb'] },
    { title: 'The pacemaker code (NBG)', body: '- Position I, chamber paced: O, A, V, D (dual)\n- Position II, chamber sensed: O, A, V, D\n- Position III, response to sensing: O none, I inhibited, T triggered, D both\n- Position IV: R = rate modulation (sensor-driven rate response)\n- Position V: multisite pacing\nVVI: paces and senses the ventricle, inhibited by a sensed beat. AAI: the same in the atrium. DDD: senses both chambers, tracks the atrium and paces the ventricle after the programmed AV delay.', src: ['rh-nbg'] },
    { title: 'Choosing the mode', body: '- AV block: dual-chamber pacing (I); single-chamber ventricular pacing (I) when pacing will be infrequent, with major comorbidity, or in permanent AF\n- Sinus node dysfunction: atrial or dual-chamber pacing (I); single-chamber ventricular (2a); program to minimize ventricular pacing (2a)\n- LVEF 36-50% with expected ventricular pacing > 40%: physiologic pacing (CRT or His bundle) over RV pacing (2a)', src: ['rh-acc-brady-2018'] },
    { title: 'Reading a paced ECG', body: '- Capture: every spike is followed by its chamber depolarization (paced QRS is wide, LBBB-like from the RV)\n- Failure to capture: spike with no depolarization outside the refractory period (lead dislodgement, high threshold, hyperkalemia, drugs)\n- Undersensing: the device ignores an intrinsic beat and paces anyway, sometimes onto a T wave\n- Oversensing: noise, myopotentials or T waves are read as beats, so pacing is inhibited: pauses\n- A spike that falls in the refractory period after an intrinsic beat cannot capture (functional non-capture), and that points to undersensing, not to a capture problem', src: ['rh-nbg', 'rh-acc-brady-2018'] },
  ],
  traps: [
    'Calling 2:1 block Mobitz II (or Mobitz I): with only one conducted PR between drops, the type cannot be read from the strip.',
    'Missing the P wave buried in the T wave and calling the rhythm sinus bradycardia: march the P waves out with calipers.',
    'A blocked PAC (early, abnormal P that does not conduct) is not AV block: the dropped P comes early.',
    'Relying on atropine for a wide-QRS escape or infranodal block, or after heart transplant: go straight to pacing or an infusion.',
    'Pacing asymptomatic sinus bradycardia in an athlete or during sleep: no benefit and possible harm.',
    'Implanting a pacemaker before stopping a culprit drug, correcting hyperkalemia or treating Lyme carditis.',
    'Reading a spike in the refractory period as failure to capture: the real problem is undersensing.',
    'Using adult heart-rate cut-offs in children: in PALS, a rate < 60 /min with poor perfusion despite ventilation is an indication for CPR.',
  ],
};

const Q_BRADY: Question[] = [
  { id: 'brady-1', topic: 'brady', stem: 'A strip shows constant PP of 800 ms. PR intervals: 200, 300, 350 ms, then a P with no QRS, then 200 ms again. What are the two RR intervals before the pause?', choices: ['800 and 800 ms', '900 and 850 ms', '1000 and 1050 ms', '850 and 900 ms'], answer: 1, why: 'Each RR = PP + the PR increment: 800 + 100 = 900 ms, then 800 + 50 = 850 ms, so RR shortens before the drop, the signature of Wenckebach. The pause = 2 × 800 − 150 = 1450 ms. Constant RR would fit Mobitz II, and lengthening RR is the opposite pattern.', src: ['rh-acc-brady-2018'] },
  { id: 'brady-2', topic: 'brady', stem: 'A 74-year-old has dizziness. ECG: sinus 80 /min, PR 180 ms in every conducted beat, RBBB with LAFB, and occasional P waves without a QRS. Diagnosis and plan?', choices: ['Mobitz I; observe', 'Mobitz II; permanent pacemaker', 'Blocked PACs; no action', 'First-degree AV block; stop beta-blockers'], answer: 1, why: 'Constant PR before and after the dropped beat with bifascicular block is Mobitz II, which is infranodal and, if not reversible, needs permanent pacing regardless of symptoms. Mobitz I shows a lengthening PR; blocked PACs come early; the PR is not prolonged here.', src: ['rh-acc-brady-2018', 'rh-msd-avb'] },
  { id: 'brady-3', topic: 'brady', stem: 'Telemetry shows 2:1 AV block at an atrial rate of 88 /min with a narrow QRS and a PR of 280 ms in the conducted beats. Which statement is correct?', choices: ['It is Mobitz II by definition', 'It is Mobitz I by definition', 'The level cannot be proven from this strip', 'It is complete heart block'], answer: 2, why: '2:1 block never shows two consecutive conducted PR intervals, so it cannot be classified as type I or II from the strip. A narrow QRS and long PR favour the AV node; exercise testing (2a) or an EP study (2b) can localize it. Complete block would show no conduction at all.', src: ['rh-acc-brady-2018'] },
  { id: 'brady-4', topic: 'brady', stem: 'A 68-year-old woman has syncope. HR 34 /min, BP 82/50 mmHg, confused. ECG: P waves at 90 /min unrelated to wide QRS complexes at 34 /min. Atropine 1 mg has no effect. Next?', choices: ['Repeat atropine 1 mg every 3 minutes up to 3 mg before any pacing', 'Transcutaneous pacing or epinephrine 2-10 mcg/min', 'Adenosine 6 mg IV', 'Observe on telemetry'], answer: 1, why: 'Complete heart block with a ventricular escape and shock needs pacing or a chronotropic infusion (dopamine 5-20 mcg/kg/min or epinephrine 2-10 mcg/min) when atropine fails, then transvenous pacing. A wide escape means infranodal block, which atropine rarely helps; waiting for 3 mg delays effective therapy, and adenosine slows conduction further.', src: ['rh-aha-2025-brady'] },
  { id: 'brady-5', topic: 'brady', stem: 'A 23-year-old marathon runner has a resting HR of 42 /min, Mobitz I during sleep on a Holter and no symptoms. Best management?', choices: ['Dual-chamber pacemaker', 'Electrophysiology study', 'Reassurance; no pacing', 'Atropine trial'], answer: 2, why: 'Asymptomatic sinus bradycardia and nocturnal Mobitz I in a trained athlete reflect high vagal tone; permanent pacing for asymptomatic sinus node dysfunction or sleep-related bradycardia is 3: Harm. An EP study or atropine adds nothing when symptoms are absent.', src: ['rh-acc-brady-2018'] },
  { id: 'brady-6', topic: 'brady', stem: 'A 66-year-old on metoprolol and diltiazem with CKD has HR 38 /min, junctional rhythm and peaked T waves. Which step comes before considering a pacemaker?', choices: ['Check potassium, stop the AV nodal drugs', 'Schedule a dual-chamber pacemaker', 'Start oral theophylline', 'Order a cardiac MRI for sarcoidosis'], answer: 0, why: 'Beta-blocker plus nondihydropyridine CCB plus hyperkalemia is a reversible cause of bradycardia, and the 2018 guideline lists drugs and hyperkalemia first. A device is reserved for block that persists after reversible causes are fixed; imaging for sarcoid comes later if no cause is found.', src: ['rh-acc-brady-2018'] },
  { id: 'brady-7', topic: 'brady', stem: 'A newborn of a mother with Sjögren syndrome has complete heart block, a narrow escape at a mean of 48 /min, normal ventricular function and no symptoms. Per 2021 PACES, pacing is:', choices: ['Not indicated until symptoms', 'Indicated only with structural heart disease', 'Indicated (rate <= 50 /min)', 'Indicated only if the QRS widens'], answer: 2, why: 'Congenital complete AV block in an asymptomatic neonate or infant with a mean ventricular rate <= 50 /min is a Class I indication; the anti-SSA/SSB antibody history fits neonatal autoimmune block. Symptoms, a wide escape, ectopy or ventricular dysfunction are separate Class I indications, so pacing need not wait for them.', src: ['rh-paces-2021', 'rh-msd-avb'] },
  { id: 'brady-8', topic: 'brady', stem: 'A VVI pacemaker set at 60 /min shows a native QRS followed 400 ms later by a pacing spike that lands on the T wave and does not capture. What is the problem?', choices: ['Oversensing of T waves by the device', 'Failure to capture from a high threshold', 'Normal VVI behaviour at this rate', 'Undersensing of the intrinsic QRS'], answer: 3, why: 'The device should have seen the native QRS and reset its timer; instead it paced on schedule, and the spike fell into the refractory myocardium, so it could not capture. The real fault is undersensing; calling it failure to capture misreads functional non-capture. Oversensing would cause pauses, not extra spikes.', src: ['rh-nbg'] },
  { id: 'brady-9', topic: 'brady', stem: 'A 9-month-old with bronchiolitis has HR 52 /min and poor perfusion despite effective bag-mask ventilation with oxygen. First drug-free step and first drug?', choices: ['CPR, then epinephrine 0.01 mg/kg', 'Atropine 0.02 mg/kg, then observe', 'Pacing, then dopamine 10 mcg/kg/min', 'Atropine 1 mg, then epinephrine 1 mg'], answer: 0, why: 'PALS: if HR remains < 60 /min with cardiopulmonary compromise despite oxygenation and ventilation, start CPR and give epinephrine 0.01 mg/kg. Atropine is for increased vagal tone or primary AV block, and adult doses do not apply to infants.', src: ['rh-aha-2025-pals-brady'] },
  { id: 'brady-10', topic: 'brady', stem: 'A 72-year-old needs a pacemaker for complete heart block. LVEF is 45% and nearly all beats will be paced. Which approach does the 2018 guideline favour?', choices: ['Single-chamber RV pacing at 60 /min', 'Physiologic pacing: CRT or His bundle pacing', 'AAI pacing with rate response', 'No device until LVEF falls below 35%'], answer: 1, why: 'With LVEF 36-50% and expected ventricular pacing > 40%, the 2018 guideline prefers methods that keep LV activation physiologic (CRT or His bundle pacing, 2a) to prevent pacing-induced cardiomyopathy. AAI cannot help AV block, and RV-only pacing risks LV dysfunction.', src: ['rh-acc-brady-2018'] },
];

const F_BRADY: Flashcard[] = [
  { id: 'fc-brady-1', topic: 'brady', front: 'Sinus bradycardia (2018 definition)', back: 'Sinus rate < 50 /min.' },
  { id: 'fc-brady-2', topic: 'brady', front: 'Sinus pause', back: 'The sinus node fires > 3 s after the last atrial depolarization.' },
  { id: 'fc-brady-3', topic: 'brady', front: 'Chronotropic incompetence', back: 'Inadequate rate rise with activity; often < 80% of the expected heart rate reserve.' },
  { id: 'fc-brady-4', topic: 'brady', front: 'First-degree AV block', back: '1:1 conduction with PR > 200 ms.' },
  { id: 'fc-brady-5', topic: 'brady', front: 'Mobitz I vs Mobitz II', back: 'I: PR lengthens until a P drops (usually AV node). II: PR constant, sudden drop (infranodal; pace).' },
  { id: 'fc-brady-6', topic: 'brady', front: 'High-grade AV block', back: '>= 2 consecutive P waves at a constant physiologic rate fail to conduct, while some P waves still conduct.' },
  { id: 'fc-brady-7', topic: 'brady', front: 'Wenckebach pause', back: 'Pause = 2 × PP − total PR increase: always shorter than two PP intervals.' },
  { id: 'fc-brady-8', topic: 'brady', front: 'Escape rhythms in complete heart block', back: 'Junctional: narrow, about 35-50 /min. Ventricular: wide, about 20-40 /min, unreliable.' },
  { id: 'fc-brady-9', topic: 'brady', front: 'Adult bradycardia drugs (AHA 2025)', back: 'Atropine 1 mg every 3-5 min (max 3 mg); dopamine 5-20 mcg/kg/min; epinephrine 2-10 mcg/min; pace if refractory.' },
  { id: 'fc-brady-10', topic: 'brady', front: 'Pediatric bradycardia (PALS 2025)', back: 'HR < 60 with compromise despite ventilation: CPR. Epinephrine 0.01 mg/kg. Atropine 0.02 mg/kg (max 0.5 mg) for vagal or primary AV block.' },
  { id: 'fc-brady-11', topic: 'brady', front: 'NBG code positions I-III', back: 'I chamber paced, II chamber sensed (O/A/V/D), III response to sensing (O none, I inhibited, T triggered, D both).' },
  { id: 'fc-brady-12', topic: 'brady', front: 'Undersensing vs oversensing', back: 'Undersensing: ignores intrinsic beats, extra spikes. Oversensing: reads noise as beats, inhibits pacing, pauses.' },
  { id: 'fc-brady-13', topic: 'brady', front: 'Congenital CHB pacing threshold (PACES 2021)', back: 'Asymptomatic neonate or infant with mean ventricular rate <= 50 /min (Class I); < 60-70 /min with complex CHD.' },
  { id: 'fc-brady-14', topic: 'brady', front: 'Postoperative AV block', back: 'Advanced second- or third-degree block persisting >= 7-10 days after cardiac surgery: permanent pacing (I).' },
];

const C_BRADY: CaseFile[] = [
  {
    id: 'case-brady-1', topic: 'brady', title: 'Dizzy spells and a wide QRS', setting: 'Emergency department, adult',
    steps: [
      {
        prompt: 'A 79-year-old woman has had three near-faints this week. She is alert now. The monitor shows sinus 84 /min with RBBB; every few beats a P wave stands alone. The PR is 170 ms before and after each dropped P. Name the rhythm.',
        data: [{ label: 'HR', value: '62 /min (ventricular)' }, { label: 'BP', value: '128/70 mmHg' }, { label: 'PR', value: '170 ms, constant' }, { label: 'QRS', value: '148 ms', flag: 'high' }],
        choices: [
          { text: 'Mobitz I', feedback: 'Mobitz I shows a lengthening PR before the drop. Here the PR is fixed.' },
          { text: 'Mobitz II', correct: true, feedback: 'Right. Constant PR with sudden non-conducted P waves and a bundle branch block: infranodal.' },
          { text: 'Blocked premature atrial complexes', feedback: 'The dropped P waves arrive on time, not early, so they are not PACs.' },
        ],
      },
      {
        prompt: 'What do you check before calling the cardiology team for a device?',
        data: [{ label: 'K', value: '4.3 mmol/L' }, { label: 'TSH', value: 'normal' }, { label: 'Troponin', value: 'normal' }, { label: 'Drugs', value: 'amlodipine only' }],
        choices: [
          { text: 'Reversible causes: drugs, potassium, ischemia, thyroid', correct: true, feedback: 'Right. None is present here; amlodipine (a dihydropyridine) does not slow AV conduction.' },
          { text: 'Nothing; Mobitz II never has a reversible cause', feedback: 'Drugs, hyperkalemia, ischemia and Lyme disease can all cause infranodal block; check before implanting.' },
          { text: 'A sleep study first', feedback: 'Sleep apnea causes nocturnal sinus bradycardia and nodal block, not daytime Mobitz II with RBBB.' },
        ],
      },
      {
        prompt: 'An hour later she becomes grey and confused with HR 30 /min, BP 74/40 mmHg. Complete heart block with a wide escape is on the monitor. First action?',
        data: [{ label: 'HR', value: '30 /min', flag: 'low' }, { label: 'BP', value: '74/40 mmHg', flag: 'low' }],
        choices: [
          { text: 'Atropine 1 mg IV, pads on, pacing ready', correct: true, feedback: 'Right. Atropine is the first drug, but an infranodal block rarely responds, so pacing or an infusion follows at once.' },
          { text: 'Wait for the cardiology team', feedback: 'She is in shock; treat now.' },
          { text: 'Amiodarone for the wide complexes', feedback: 'The wide complexes are her escape rhythm; suppressing them could cause asystole.' },
        ],
      },
      {
        prompt: 'Atropine does nothing. What next?',
        choices: [
          { text: 'Atropine 1 mg every 3 min to 3 mg', feedback: 'Repeating a drug that has failed in an infranodal block delays effective treatment.' },
          { text: 'Transcutaneous pacing or epinephrine 2-10 mcg/min', correct: true, feedback: 'Right. Dopamine 5-20 mcg/kg/min is the alternative infusion; arrange transvenous pacing.' },
          { text: 'Isoproterenol 20 mg IV bolus', feedback: 'That dose is wrong by orders of magnitude; use the AHA infusions.' },
        ],
      },
      {
        prompt: 'She stabilizes with transvenous pacing. LVEF 55%. Long-term plan?',
        choices: [
          { text: 'Dual-chamber permanent pacemaker', correct: true, feedback: 'Right. Acquired Mobitz II progressing to complete block without a reversible cause: permanent pacing; dual chamber is Class I.' },
          { text: 'AAI pacemaker', feedback: 'Atrial pacing cannot fix AV block.' },
          { text: 'Remove the wire and observe', feedback: 'Infranodal block recurs and can be fatal.' },
        ],
      },
    ],
    takeaway: 'Constant PR with dropped beats and a bundle branch block is Mobitz II. Exclude reversible causes, treat shock with atropine then pacing or an infusion without delay, and implant a permanent pacemaker.',
    src: ['rh-acc-brady-2018', 'rh-aha-2025-brady', 'rh-msd-avb'],
  },
  {
    id: 'case-brady-2', topic: 'brady', title: 'A slow fetal heart', setting: 'Neonatal unit',
    steps: [
      {
        prompt: 'A term newborn had a fetal heart rate around 60 /min. Her mother has Sjögren syndrome. ECG: P waves 140 /min, narrow QRS 52 /min, no relation between them. Diagnosis?',
        data: [{ label: 'Atrial rate', value: '140 /min' }, { label: 'Ventricular rate', value: '52 /min', flag: 'low' }, { label: 'QRS', value: '70 ms' }],
        choices: [
          { text: 'Sinus bradycardia', feedback: 'The atrial rate is 140 /min; it is the ventricles that are slow, and the P waves do not conduct.' },
          { text: 'Congenital complete AV block', correct: true, feedback: 'Right. Independent P and QRS with a faster atrial rate; maternal anti-SSA/SSB antibodies cause neonatal autoimmune block.' },
          { text: '2:1 AV block', feedback: 'In 2:1 block every other P conducts with a fixed PR; here the PR varies at random.' },
        ],
      },
      {
        prompt: 'She is pink, feeding, with normal ventricular function. Over 48 h the mean ventricular rate is 47 /min. What does 2021 PACES recommend?',
        data: [{ label: 'Mean ventricular rate', value: '47 /min', flag: 'low' }, { label: 'LV function', value: 'normal' }],
        choices: [
          { text: 'Permanent pacing (Class I)', correct: true, feedback: 'Right. An asymptomatic neonate with a mean ventricular rate <= 50 /min meets a Class I indication.' },
          { text: 'Observe until she has symptoms', feedback: 'Rate alone is not the only criterion, but <= 50 /min in a neonate is itself a Class I indication.' },
          { text: 'Daily atropine', feedback: 'Atropine is an acute drug, not a long-term treatment for congenital block.' },
        ],
      },
      {
        prompt: 'Before the procedure she becomes mottled with HR 45 /min despite effective ventilation with oxygen. Which PALS step?',
        data: [{ label: 'HR', value: '45 /min', flag: 'low' }, { label: 'Perfusion', value: 'mottled', flag: 'low' }],
        choices: [
          { text: 'Atropine 0.02 mg/kg as the only drug', feedback: 'Atropine helps vagal bradycardia or primary AV block but she meets the CPR threshold; epinephrine and pacing are the main treatments.' },
          { text: 'CPR and epinephrine 0.01 mg/kg; prepare pacing', correct: true, feedback: 'Right. HR < 60 /min with compromise despite ventilation: CPR, epinephrine every 3-5 min, and pacing.' },
          { text: 'Adult dose epinephrine 1 mg', feedback: 'Pediatric dosing is weight based: 0.01 mg/kg.' },
        ],
      },
      {
        prompt: 'What should the family know about the mother’s next pregnancy?',
        choices: [
          { text: 'Nothing changes', feedback: 'Autoimmune congenital heart block can recur in later pregnancies of an antibody-positive mother.' },
          { text: 'Fetal rhythm surveillance in her next pregnancy', correct: true, feedback: 'Right. The antibodies persist, so later pregnancies warrant fetal heart rate and rhythm monitoring by the obstetric and fetal cardiology teams.' },
          { text: 'The baby will outgrow the block', feedback: 'Complete autoimmune block is permanent.' },
        ],
      },
    ],
    takeaway: 'Congenital complete AV block often follows maternal anti-SSA/SSB antibodies. Pace an asymptomatic neonate when the mean ventricular rate is <= 50 /min, and treat acute compromise with the PALS bradycardia sequence.',
    src: ['rh-paces-2021', 'rh-aha-2025-pals-brady', 'rh-msd-avb'],
  },
];

/* ═══════════════════════════ assembly */
export const DOMAIN: Domain = {
  sources: SOURCES,
  topics: [TACHY, BRADY],
  questions: [...Q_TACHY, ...Q_BRADY],
  flashcards: [...F_TACHY, ...F_BRADY],
  cases: [...C_TACHY, ...C_BRADY],
  notConfirmed: [],
};
