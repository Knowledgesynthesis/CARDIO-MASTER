import type { Domain, Topic, Question, Flashcard, CaseFile } from '../types';

/* Domain rhythm (source prefix rh-). Every value checked in /mnt/project-files/cardio-work/verified-rhythm.md.
   Cross-references: QT, bundle branch blocks and channelopathies live in the ecg domain; HF drugs in hf. */

const SOURCES: Domain['sources'] = [
  { id: 'rh-acc-af-2023', label: 'Joglar JA et al. 2023 ACC/AHA/ACCP/HRS guideline for the diagnosis and management of atrial fibrillation. Circulation 2024', year: 2024, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11095842/', note: 'full text read to section 6.1 and recommendation tables; later sections via reviews' },
  { id: 'rh-af-ttk', label: 'American Heart Association. Top things to know: 2023 ACC/AHA/ACCP/HRS atrial fibrillation guideline', year: 2023, url: 'https://professional.heart.org/en/science-news/2023-acc-aha-accp-hrs-guideline-for-the-diagnosis-and-management-of-atrial-fibrillation/top-things-to-know', note: 'official summary' },
  { id: 'rh-ccjm-2025', label: 'Campbell LA et al. Review of the 2023 ACC/AHA/ACCP/HRS atrial fibrillation guideline. Cleve Clin J Med 2025', year: 2025, url: 'https://www.ccjm.org/content/92/5/291', note: 'review restating guideline tables' },
  { id: 'rh-af-measures-2026', label: 'AHA/ACC. 2026 clinical performance and quality measures for patients with atrial fibrillation (Top things to know)', year: 2026, url: 'https://professional.heart.org/en/science-news/2026-clinical-performance-and-quality-measures-for-patients-with-atrial-fibrillation/top-things-to-know', note: 'summary page' },
  { id: 'rh-esc-af-2024', label: 'Van Gelder IC et al. 2024 ESC guidelines for the management of atrial fibrillation (AF-CARE). Eur Heart J 2024', year: 2024, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11666470', note: 'full text partly read (PMC and a society-hosted copy: recommendation tables and figures 3-8); also ACC ten points to remember' },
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
  { id: 'rh-acc-af-2023-kp', label: 'American College of Cardiology. 2023 guideline for the diagnosis and management of atrial fibrillation: key perspectives (ten points to remember)', year: 2023, url: 'https://www.acc.org/latest-in-cardiology/ten-points-to-remember/2023/11/27/19/46/2023-acc-guideline-for-af-gl-af', note: 'official summary' },
  { id: 'rh-flecainide-label', label: 'Flecainide acetate tablets prescribing information. DailyMed', year: 2024, url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=5d6a4772-663e-468d-a8e1-4085e1b32bf7' },
  { id: 'rh-ceresnak-2013', label: 'Ceresnak SR et al. Lone atrial fibrillation in the young: perhaps not so "lone"? J Pediatr 2013', year: 2013, url: 'https://pubmed.ncbi.nlm.nih.gov/23092527/', note: 'abstract only' },
  { id: 'rh-peds-thyroid-af', label: 'Subramonian D et al. Hyperthyroidism with atrial fibrillation in children: a case report and review of the literature. Front Endocrinol 2021', year: 2021, url: 'https://pubmed.ncbi.nlm.nih.gov/34616360/', note: 'abstract only' },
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

/* ═══════════════════════════ topic 3: atrial fibrillation */
const AF: Topic = {
  id: 'af',
  name: 'Atrial fibrillation',
  short: 'AF',
  pillar: 'rhythm',
  hue: 255,
  icon: 'HeartPulse',
  oneLiner: 'Stage it, score the stroke risk, fix the risk factors, control the rate, and decide early on rhythm control: AF care as a long-term plan, not one ECG.',
  bigIdeas: [
    'AF is a progressive disease with stages: at risk, pre-AF, AF (paroxysmal, persistent, long-standing persistent, after ablation) and permanent. The goal is to slow progression, not only to treat the episode.',
    'Anticoagulation follows the stroke score, not the rhythm: paroxysmal, persistent and post-ablation AF carry the same decision. ACC/AHA 2023 acts at an annual risk of about 2% (CHA2DS2-VASc >= 2 men, >= 3 women); ESC 2024 drops the sex point (CHA2DS2-VA >= 2).',
    'Bleeding scores find the modifiable bleeding risks (blood pressure, NSAIDs, alcohol, labile INR); they are not a reason on their own to withhold anticoagulation.',
    'A DOAC beats warfarin except with a mechanical valve or moderate-severe mitral stenosis, and each DOAC has its own label rule for dose reduction. Under-dosing outside the rule is a common error.',
    'Early rhythm control (within a year of diagnosis) improves outcomes, and catheter ablation is first-line in selected patients and in selected HFrEF. Lenient rate control (< 110 /min at rest) is enough for many when symptoms allow.',
    'Pre-excited AF is the exception to every rate-control rule: no AV nodal blockers, no IV amiodarone; cardiovert or give procainamide.',
  ],
  tools: ['stroke-bleed', 'doac-dose', 'af-rate-sim', 'af-strategy'],
  facts: [
    { title: 'The words, defined', body: '- Atrial fibrillation (AF): supraventricular arrhythmia with uncoordinated atrial activation and ineffective atrial contraction; ECG: irregularly irregular RR intervals, no distinct P waves, fibrillatory (f) baseline\n- Clinical AF: AF documented on a surface ECG\n- Device-detected AF / atrial high-rate episodes (AHRE): atrial tachyarrhythmia recorded by a pacemaker, ICD or loop recorder; counts only after a clinician reviews the intracardiac tracing (1, B-NR)\n- Subclinical AF: device-detected AF with no symptoms and no ECG documentation\n- Rate control: slow AV nodal conduction; rhythm control: restore and keep sinus rhythm (cardioversion, drugs, ablation)', src: ['rh-acc-af-2023', 'rh-esc-af-2024'] },
    { title: 'Mechanism in two sentences', body: 'Triggers (most often from the pulmonary vein sleeves) fire into an atrial substrate that hypertension, obesity, sleep apnea, alcohol, valve disease and age have dilated and scarred; re-entrant wavelets then sustain fibrillation. AF itself remodels the atria electrically and structurally, so untreated AF tends to progress from paroxysmal to persistent to permanent.', src: ['rh-acc-af-2023'] },
    { title: 'Stages of AF (ACC/AHA 2023)', body: '- Stage 1, at risk: modifiable (obesity, inactivity, hypertension, sleep apnea, alcohol, diabetes) and fixed (age, sex, genetics) risk factors\n- Stage 2, pre-AF: structural or electrical atrial findings (atrial enlargement, frequent atrial ectopy, short atrial tachycardia runs, flutter)\n- Stage 3A paroxysmal: intermittent, terminates within 7 days\n- Stage 3B persistent: continuous > 7 days, needs intervention\n- Stage 3C long-standing persistent: continuous > 12 months\n- Stage 3D successful ablation: freedom from AF after ablation\n- Stage 4 permanent: no further attempts at rhythm control\nThe old "paroxysmal / persistent / permanent" labels still appear, now inside stage 3-4.', src: ['rh-acc-af-2023', 'rh-ccjm-2025'], updated: 'Updated 2023' },
    { title: 'AF-CARE and screening (ESC 2024)', body: '- C: comorbidity and risk factor management\n- A: avoid stroke and thromboembolism\n- R: reduce symptoms by rate and rhythm control\n- E: evaluation and dynamic reassessment\nScreening: prolonged ECG-based screening should be considered at age >= 75 y, or >= 65 y with additional CHA2DS2-VA risk factors (IIa, B). After an unexplained stroke or TIA, cardiac monitoring and then an implantable loop recorder are reasonable (ACC/AHA 2a).', src: ['rh-esc-af-2024', 'rh-acc-af-2023'], updated: 'Updated 2024', varies: true },
    { title: 'Device-detected AF: duration matters', body: '- ACC/AHA 2023: AHRE >= 24 h with CHA2DS2-VASc >= 2: OAC reasonable (shared decision); 5 min to 24 h with score >= 3: OAC may be reasonable; < 5 min and no other indication: no OAC\n- ARTESIA (episodes 6 min-24 h, mean CHA2DS2-VASc 3.9): apixaban vs aspirin, stroke or embolism 0.78 vs 1.24%/y (HR 0.63), major bleeding 1.71 vs 0.94%/y\n- NOAH-AFNET 6 (AHRE >= 6 min): edoxaban did not reduce the composite and raised death or major bleeding; stroke rate only about 1%/y in both arms\n- ESC 2024: a DOAC may be considered for device-detected subclinical AF with elevated stroke risk, excluding high bleeding risk (IIb, B)', src: ['rh-acc-af-2023-kp', 'rh-artesia', 'rh-noah', 'rh-esc-af-2024'], updated: 'Updated 2024', varies: true },
    { title: 'CHA2DS2-VASc and the 2023 thresholds', body: 'C heart failure or LV dysfunction 1; H hypertension 1; A2 age >= 75 y 2; D diabetes 1; S2 prior stroke, TIA or thromboembolism 2; V vascular disease (MI, PAD, aortic plaque) 1; A age 65-74 y 1; Sc female sex 1 (maximum 9).\nACC/AHA 2023 ties treatment to annual risk: >= 2%/y (score >= 2 men, >= 3 women): anticoagulation recommended (1, A); 1 to < 2%/y (score 1 men, 2 women): reasonable (2a, A). Reassess the score at least yearly (a 2026 AHA/ACC quality measure); ATRIA or GARFIELD-AF are acceptable alternatives.', src: ['rh-lip-2010', 'rh-acc-af-2023', 'rh-acc-af-2023-kp', 'rh-af-measures-2026'], updated: 'Updated 2023' },
    { title: 'CHA2DS2-VA (ESC 2024): sex removed', body: 'The same items without the female point (maximum 8). Female sex is a risk modifier that matters only in the presence of other risk factors, so ESC dropped it: CHA2DS2-VA >= 2: OAC recommended (I); = 1: OAC should be considered (IIa); 0: no OAC. A 68-year-old woman with no other factor scores 2 on CHA2DS2-VASc but 1 on CHA2DS2-VA.', src: ['rh-esc-af-2024'], updated: 'Updated 2024', varies: true },
    { title: 'What a score means in events per year', body: 'Untreated stroke or thromboembolism per 100 person-years by CHA2DS2-VASc in a Danish cohort (Olesen 2012, patients with CHADS2 0-1): 0: 0.84; 1: 1.79; 2: 3.67; 3: 5.75; 4: 8.18. ACC/AHA groups risk as low (about < 1%/y), intermediate (about 1-2%/y) and high (about > 2%/y) and warns that scores over- or underestimate absolute risk in a given cohort.', src: ['rh-olesen', 'rh-acc-af-2023'] },
    { title: 'HAS-BLED: a list of things to fix', body: 'H uncontrolled hypertension (SBP > 160 mmHg) 1; A abnormal renal 1 and liver 1; S stroke 1; B bleeding history or predisposition 1; L labile INR 1; E elderly > 65 y 1; D drugs (antiplatelet, NSAID) 1 and alcohol 1. Derivation (Pisters 2010): major bleeds per 100 patient-years 0: 1.13; 1: 1.02; 2: 1.88; 3: 3.74; 4: 8.70; >= 5: 12.50. Score >= 3 = high risk: see the patient more often and correct the modifiable items. ACC/AHA 2023: bleeding scores should not be used in isolation to decide eligibility for OAC (3: No Benefit).', src: ['rh-pisters', 'rh-acc-af-2023', 'rh-esc-af-2024'] },
    { title: 'Choosing the anticoagulant', body: '- DOAC over warfarin (1, A): lower mortality, stroke, systemic embolism and intracranial hemorrhage\n- Warfarin (INR 2.0-3.0) instead with a mechanical heart valve or moderate-severe mitral stenosis (DOACs not for these)\n- Aspirin, alone or with clopidogrel, is not an alternative to anticoagulation; adding antiplatelets to OAC for stroke prevention is not recommended; chronic coronary disease: OAC alone\n- CKD stage 3: DOAC preferred; stage 4: warfarin or labeled DOAC dose reasonable; CrCl < 15 or dialysis: warfarin or an evidence-based apixaban dose might be reasonable (2b)\n- Frail patients >= 75 y stable on warfarin: switching to a DOAC raised bleeding (FRAIL-AF)', src: ['rh-acc-af-2023', 'rh-acc-af-2023-kp', 'rh-esc-af-2024', 'rh-frail'] },
    { title: 'DOAC doses by label (nonvalvular AF)', body: '- Apixaban 5 mg BID; 2.5 mg BID if >= 2 of: age >= 80 y, weight <= 60 kg, SCr >= 1.5 mg/dL. Strong CYP3A4 + P-gp inhibitor: halve 5 mg; avoid if already on 2.5 mg\n- Rivaroxaban 20 mg daily with the evening meal if CrCl > 50 mL/min; 15 mg if CrCl <= 50\n- Dabigatran 150 mg BID if CrCl > 30; 75 mg BID if CrCl 15-30; CrCl 30-50 with dronedarone or systemic ketoconazole: 75 mg; CrCl < 30 with a P-gp inhibitor: avoid\n- Edoxaban 60 mg daily; 30 mg if CrCl 15-50; do not use if CrCl > 95 (more ischemic strokes than warfarin)\nCrCl = Cockcroft-Gault with actual body weight. ESC 2024: no reduced dose unless the drug-specific criteria are met (III, B).', src: ['rh-apixaban-label', 'rh-rivaroxaban-label', 'rh-dabigatran-label', 'rh-edoxaban-label', 'rh-esc-af-2024'] },
    { title: 'Left atrial appendage occlusion', body: 'Percutaneous LAAO is reasonable (2a, up from 2b in 2019) with CHA2DS2-VASc >= 2 and a contraindication to long-term OAC from a nonreversible cause; it may be a reasonable alternative (2b) in moderate-high stroke risk with high bleeding risk on OAC, by patient preference.', src: ['rh-acc-af-2023', 'rh-af-ttk'], updated: 'Updated 2023' },
    { title: 'Rate control: targets and drugs', body: '- Target: lenient resting HR < 110 /min, stricter if symptoms continue (ESC 2024 IIa); RACE II: lenient (< 110) was noninferior to strict (< 80) in permanent AF, 12.9% vs 14.9% events at 3 y\n- Acute (ACC/AHA 2023): beta-blocker or diltiazem/verapamil if LVEF > 40% (1); digoxin if those fail (2a); IV magnesium add-on (2a); IV amiodarone in the critically ill or decompensated (2b); IV non-DHP CCB harmful with moderate-severe LV dysfunction\n- IV doses: diltiazem 0.25 mg/kg over 2 min, infusion 5-15 mg/h; metoprolol 2.5-5 mg over 2 min, up to 3 doses; digoxin 0.25-0.5 mg, max 1.0 mg/24 h\n- Long term: beta-blocker or non-DHP CCB (1), not CCB if LVEF < 40% (3: Harm); digoxin with HF symptoms (2a), level < 1.2 ng/mL; never dronedarone for rate control in permanent AF (3: Harm)', src: ['rh-esc-af-2024', 'rh-race2', 'rh-acc-af-2023', 'rh-acc-svt-2015'], varies: true },
    { title: 'Rhythm control: early, and ablation first-line for some', body: '- EAST-AFNET 4 (AF <= 1 y plus CV conditions): early rhythm control cut CV death, stroke or HF/ACS admission, 3.9 vs 5.0 per 100 person-years (HR 0.79); ESC 2024: consider rhythm control within 12 months of diagnosis\n- Ablation: Class 1 first-line in selected (younger, symptomatic paroxysmal) patients and Class 1 in appropriate HFrEF\n- CASTLE-AF (LVEF <= 35%): death or HF admission 28.5% vs 44.6%; CASTLE-HTx (end-stage HF): death, LVAD or urgent transplant 8% vs 30%\n- Flecainide: only without structural heart disease, never after MI (CAST); it can organize AF into flutter with 1:1 conduction, which a beta-blocker or digoxin may prevent\n- OAC continues after ablation: >= 2 months for all, then by stroke score (ESC)', src: ['rh-east', 'rh-esc-af-2024', 'rh-af-ttk', 'rh-castle-af', 'rh-castle-htx', 'rh-flecainide-label'], updated: 'Updated 2023' },
    { title: 'Cardioversion and anticoagulation timing', body: '- Unstable from AF: synchronized cardioversion now (initial biphasic >= 200 J), anticoagulation started as soon as possible\n- ACC/AHA 2023: AF >= 48 h or unknown: 3 weeks of uninterrupted therapeutic OAC or imaging that excludes thrombus first (1); OAC for >= 4 weeks afterwards (1); thrombus seen: anticoagulate 3-6 weeks and re-image; < 48 h with CHA2DS2-VASc >= 2: imaging may be considered (2b); score 0-1 and < 12 h: benefit of imaging or OAC uncertain (2b)\n- ESC 2024: early cardioversion without 3 weeks of OAC or TEE only if known duration < 24 h; otherwise wait-and-see or delayed cardioversion\n- After cardioversion, long-term OAC follows the score, not the rhythm', src: ['rh-acc-af-2023', 'rh-esc-af-2024', 'rh-aha-2025-als'], updated: 'Updated 2024', varies: true },
    { title: 'Pre-excited AF', body: 'AF over a manifest accessory pathway: very fast, irregularly irregular, wide QRS that changes width beat to beat. Adenosine, beta-blockers, diltiazem, verapamil, digoxin and IV amiodarone can speed pathway conduction into VF (3: Harm). Unstable: synchronized cardioversion; stable: cardioversion or procainamide, then pathway ablation (SPERRI <= 250 ms marks a high-risk pathway).', src: ['rh-aha-2025-als', 'rh-esc-svt-2019'] },
    { title: 'Risk factors are treatment', body: '- Weight loss >= 10% if overweight or obese (ACC/AHA 1 for BMI > 27; ESC I)\n- Alcohol: minimize or abstain (ACC/AHA); <= 3 standard drinks (<= 30 g) per week (ESC I, B)\n- Exercise: 210 min/week moderate-to-vigorous\n- Blood pressure: treat; ESC target 120-129/70-79 mmHg in most adults\n- Sleep apnea: screen (ACC/AHA); ESC: management may be considered (IIb), symptom questionnaires alone not recommended for screening\n- Smoking cessation', src: ['rh-acc-af-2023-kp', 'rh-ccjm-2025', 'rh-esc-af-2024'], varies: true },
    { title: 'Postoperative AF, acute illness and children', body: '- AF first found during surgery or acute illness: arrange outpatient follow-up for stroke risk and AF surveillance; in sepsis-related critical illness the benefit of OAC is uncertain (ACC/AHA)\n- ESC 2024: long-term OAC should be considered after post-operative AF following cardiac and non-cardiac surgery (IIa, B)\n- Children: AF is rare in a structurally normal heart; think congenital heart disease, cardiomyopathy, WPW, hyperthyroidism. In "lone" AF up to age 21, EP study found inducible AVNRT or AVRT in 39%, and ablating it prevented recurrence', src: ['rh-acc-af-2023-kp', 'rh-esc-af-2024', 'rh-ceresnak-2013', 'rh-peds-thyroid-af'], varies: true },
  ],
  traps: [
    'Withholding anticoagulation because AF is "paroxysmal" or because sinus rhythm returned after cardioversion or ablation: the stroke score decides, not the rhythm.',
    'Giving a woman with no other risk factor anticoagulation for a CHA2DS2-VASc of 1: the sex point alone does not raise risk (ACC/AHA uses >= 3 for women; ESC removed the point).',
    'Using HAS-BLED >= 3 as a reason to stop anticoagulation: fix the blood pressure, NSAIDs, alcohol and labile INR instead.',
    'Halving apixaban for one criterion (age 82 alone, or CrCl 45): reduction needs 2 of age >= 80, weight <= 60 kg, SCr >= 1.5 mg/dL. Off-label under-dosing loses stroke protection.',
    'Choosing edoxaban for a young patient with CrCl > 95 mL/min, or a DOAC for a mechanical valve or moderate-severe mitral stenosis.',
    'Giving IV diltiazem to AF with LVEF 30%, or any AV nodal blocker to pre-excited AF.',
    'Cardioverting AF of 30 h without 3 weeks of anticoagulation or TEE under ESC 2024 (cut-off < 24 h), or AF of unknown duration under either guideline.',
    'Starting flecainide in a patient with prior MI or structural heart disease, and forgetting that it can convert AF to flutter with 1:1 conduction.',
  ],
};

const Q_AF: Question[] = [
  { id: 'af-1', topic: 'af', stem: 'A 78-year-old woman with treated hypertension has new AF. No diabetes, heart failure, vascular disease or prior stroke. What is her CHA2DS2-VASc score?', choices: ['2', '3', '4', '5'], answer: 2, why: 'Age >= 75 y scores 2, hypertension 1 and female sex 1: total 4. Scoring age 75 as 1 point (it is 2) gives 3, and forgetting the sex point also gives 3. Her CHA2DS2-VA (ESC 2024) is 3; either way anticoagulation is recommended.', src: ['rh-lip-2010', 'rh-esc-af-2024'] },
  { id: 'af-2', topic: 'af', stem: 'A 68-year-old woman has paroxysmal AF and no other risk factors. CHA2DS2-VASc is 2. What does the 2023 ACC/AHA/ACCP/HRS guideline advise?', choices: ['Anticoagulation recommended, Class 1', 'Aspirin 81 mg daily as a middle path', 'No therapy: paroxysmal AF carries no risk', 'Anticoagulation reasonable, Class 2a'], answer: 3, why: 'For women the sex point does not count toward the threshold: a score of 2 in a woman equals 1 in a man, an annual risk of about 1 to < 2%, where anticoagulation is reasonable (2a) after shared decision-making. Class 1 starts at >= 3 for women. Aspirin is not an alternative to anticoagulation, and paroxysmal AF carries the same stroke risk as other patterns.', src: ['rh-acc-af-2023', 'rh-acc-af-2023-kp'] },
  { id: 'af-3', topic: 'af', stem: 'An 83-year-old man with AF weighs 64 kg; serum creatinine is 1.6 mg/dL. He takes no interacting drugs. Which apixaban dose matches the label?', choices: ['2.5 mg twice daily', '5 mg twice daily', '2.5 mg once daily', '10 mg twice daily for 7 days, then 5 mg'], answer: 0, why: 'He meets two of the three criteria (age >= 80 y and SCr >= 1.5 mg/dL; weight is above 60 kg), so 2.5 mg twice daily. One criterion would keep 5 mg twice daily. 10 mg twice daily for 7 days is the VTE treatment start, not AF dosing, and once-daily apixaban is never the AF dose.', src: ['rh-apixaban-label'] },
  { id: 'af-4', topic: 'af', stem: 'A 44-year-old man, 92 kg, creatinine 0.8 mg/dL, has persistent AF and CHA2DS2-VASc 2. His insurer prefers edoxaban. His Cockcroft-Gault CrCl is about 153 mL/min. Best choice?', choices: ['Edoxaban 60 mg daily', 'Edoxaban 30 mg daily', 'Another anticoagulant: edoxaban not for CrCl > 95', 'Edoxaban 60 mg twice daily'], answer: 2, why: 'The edoxaban boxed warning says not to use it when CrCl is > 95 mL/min: in ENGAGE AF-TIMI 48 these patients had more ischemic strokes than with warfarin. A lower or a doubled dose does not fix reduced efficacy; choose apixaban, rivaroxaban or dabigatran.', src: ['rh-edoxaban-label'] },
  { id: 'af-5', topic: 'af', stem: 'A 22-year-old has palpitations. ECG: irregularly irregular rhythm at 240 /min, wide QRS complexes of varying width. BP 112/68 mmHg, alert. Best treatment?', choices: ['IV diltiazem 0.25 mg/kg', 'IV procainamide or synchronized cardioversion', 'Adenosine 6 mg rapid push', 'IV amiodarone 150 mg over 10 min, then infusion'], answer: 1, why: 'This is pre-excited AF. Blocking the AV node (diltiazem, adenosine, beta-blockers, digoxin) or giving IV amiodarone can speed conduction over the pathway and cause VF (3: Harm). Procainamide slows the pathway; cardioversion is always safe and is first choice if he becomes unstable.', src: ['rh-aha-2025-als', 'rh-esc-svt-2019'] },
  { id: 'af-6', topic: 'af', stem: 'A 59-year-old man noted palpitations starting exactly 30 hours ago. He is stable, not anticoagulated, CHA2DS2-VASc 1, and wants cardioversion today. TEE is not available. Under the ESC 2024 guideline, what fits?', choices: ['Cardiovert now, since AF began less than 48 hours ago', 'Cardiovert now without any anticoagulation', 'Ablate the pulmonary veins today', 'Rate control, start OAC, delayed cardioversion'], answer: 3, why: 'ESC 2024 lowered the cut-off for early cardioversion without 3 weeks of anticoagulation or TEE to a known duration < 24 h. At 30 h: rate control, start anticoagulation and cardiovert after 3 weeks (or after TEE), or wait for spontaneous conversion. The ACC/AHA 48 h rule would allow early cardioversion with anticoagulation started, which is why the question names the guideline.', src: ['rh-esc-af-2024', 'rh-acc-af-2023'] },
  { id: 'af-7', topic: 'af', stem: 'A 70-year-old with HFrEF (LVEF 30%) has AF at 132 /min. BP 124/78 mmHg, mild crackles, on oral furosemide. Which IV drug should not be given?', choices: ['Diltiazem', 'Metoprolol in small doses', 'Digoxin', 'Amiodarone'], answer: 0, why: 'Nondihydropyridine calcium channel blockers are negatively inotropic and are harmful with moderate-severe LV systolic dysfunction (3: Harm). A cautious beta-blocker, digoxin and, in the critically ill, IV amiodarone are the options.', src: ['rh-acc-af-2023'] },
  { id: 'af-8', topic: 'af', stem: 'A 76-year-old with a dual-chamber pacemaker for sinus node dysfunction has device-recorded atrial high-rate episodes lasting up to 3 hours, confirmed as AF on the stored electrograms. CHA2DS2-VASc 4, no prior bleeding. Best statement?', choices: ['No action: device-detected AF has no stroke risk', 'Aspirin is the evidence-based choice', 'OAC may be reasonable after shared decision-making', 'OAC required only if an episode exceeds 7 days'], answer: 2, why: 'ACC/AHA 2023: episodes of 5 min to 24 h with CHA2DS2-VASc >= 3 make OAC possibly reasonable after discussion. ARTESIA (episodes 6 min-24 h) showed apixaban lowered stroke or embolism vs aspirin (0.78 vs 1.24%/y) at the cost of more major bleeding. The 7-day mark defines persistent clinical AF, not the OAC threshold.', src: ['rh-acc-af-2023-kp', 'rh-artesia'] },
  { id: 'af-9', topic: 'af', stem: 'A 72-year-old man with AF has CHA2DS2-VASc 3 and HAS-BLED 4: SBP 172 mmHg, daily ibuprofen for knee pain, 14 drinks a week, age > 65. What should you do?', choices: ['Withhold OAC: HAS-BLED >= 3 forbids it', 'Aspirin instead of anticoagulation', 'Refer for LAA occlusion without anticoagulation', 'Start a DOAC and fix BP, NSAID and alcohol'], answer: 3, why: 'HAS-BLED is a list of things to fix: three of his four points (uncontrolled hypertension, NSAID, alcohol) are modifiable. Bleeding scores alone should not decide OAC eligibility. Aspirin is not an alternative, and LAAO is for a nonreversible contraindication to long-term OAC.', src: ['rh-acc-af-2023', 'rh-pisters', 'rh-esc-af-2024'] },
  { id: 'af-10', topic: 'af', stem: 'A 64-year-old with hypertension and diabetes was diagnosed with AF 4 months ago. On rate control he feels well. What did EAST-AFNET 4 show for patients like him?', choices: ['Rhythm control raised mortality versus rate control', 'Early rhythm control cut CV death, stroke and admissions', 'Ablation has no role until drugs fail twice', 'No difference: rate and rhythm control are always equivalent'], answer: 1, why: 'EAST-AFNET 4 randomized patients with AF diagnosed <= 1 year and CV conditions: early rhythm control (drugs or ablation) lowered CV death, stroke and HF or ACS admission (3.9 vs 5.0 per 100 person-years, HR 0.79), even in asymptomatic patients. AFFIRM-era equivalence predates early, ablation-inclusive strategies; ESC 2024 advises considering rhythm control within 12 months.', src: ['rh-east', 'rh-esc-af-2024'] },
];

const F_AF: Flashcard[] = [
  { id: 'fc-af-1', topic: 'af', front: 'AF stages (ACC/AHA 2023)', back: '1 at risk; 2 pre-AF; 3A paroxysmal (ends <= 7 d); 3B persistent (> 7 d); 3C long-standing persistent (> 12 mo); 3D successful ablation; 4 permanent.' },
  { id: 'fc-af-2', topic: 'af', front: 'AF-CARE (ESC 2024)', back: 'Comorbidity and risk factor management; Avoid stroke; Reduce symptoms (rate and rhythm); Evaluation and dynamic reassessment.' },
  { id: 'fc-af-3', topic: 'af', front: 'CHA2DS2-VASc items', back: 'CHF 1, HTN 1, Age >= 75 2, DM 1, Stroke/TIA/TE 2, Vascular disease 1, Age 65-74 1, Sex category (female) 1. Max 9.' },
  { id: 'fc-af-4', topic: 'af', front: 'ACC/AHA 2023 OAC thresholds', back: 'Annual risk >= 2% (score >= 2 men, >= 3 women): recommended (1). 1 to < 2% (1 men, 2 women): reasonable (2a).' },
  { id: 'fc-af-5', topic: 'af', front: 'CHA2DS2-VA (ESC 2024)', back: 'CHA2DS2-VASc without the sex point. >= 2: OAC recommended (I); 1: should be considered (IIa).' },
  { id: 'fc-af-6', topic: 'af', front: 'HAS-BLED items', back: 'Uncontrolled HTN (SBP > 160); abnormal renal, liver (1 each); stroke; bleeding; labile INR; elderly > 65; drugs, alcohol (1 each). Max 9; >= 3 high risk: fix modifiable items.' },
  { id: 'fc-af-7', topic: 'af', front: 'Apixaban AF dose reduction', back: '2.5 mg BID if >= 2 of: age >= 80 y, weight <= 60 kg, SCr >= 1.5 mg/dL. Otherwise 5 mg BID.' },
  { id: 'fc-af-8', topic: 'af', front: 'Rivaroxaban and edoxaban by CrCl', back: 'Rivaroxaban: > 50 mL/min 20 mg, <= 50 15 mg daily with the evening meal. Edoxaban: 60 mg; 30 mg if CrCl 15-50; not if CrCl > 95.' },
  { id: 'fc-af-9', topic: 'af', front: 'Dabigatran by CrCl', back: '> 30 mL/min 150 mg BID; 15-30 75 mg BID; < 15 or dialysis no dose. 30-50 with dronedarone or ketoconazole: 75 mg.' },
  { id: 'fc-af-10', topic: 'af', front: 'Who gets warfarin, not a DOAC', back: 'Mechanical heart valve or moderate-severe mitral stenosis. Target INR 2.0-3.0 for AF.' },
  { id: 'fc-af-11', topic: 'af', front: 'Cardioversion: 48 h vs 24 h', back: 'ACC/AHA 2023: >= 48 h or unknown needs 3 weeks of OAC or TEE. ESC 2024: early cardioversion only if known duration < 24 h. OAC >= 4 weeks after.' },
  { id: 'fc-af-12', topic: 'af', front: 'Lenient rate control', back: 'Resting HR < 110 /min (RACE II noninferior to < 80); ESC 2024 IIa, stricter if symptoms persist.' },
  { id: 'fc-af-13', topic: 'af', front: 'Device-detected AHRE and OAC (ACC/AHA 2023)', back: '>= 24 h with score >= 2: reasonable; 5 min-24 h with score >= 3: may be reasonable; < 5 min: no OAC.' },
  { id: 'fc-af-14', topic: 'af', front: 'Ablation in HFrEF', back: 'Class 1 in appropriate patients (ACC/AHA 2023). CASTLE-AF: death or HF admission 28.5% vs 44.6%; CASTLE-HTx: 8% vs 30%.' },
  { id: 'fc-af-15', topic: 'af', front: 'LAAO indication', back: 'CHA2DS2-VASc >= 2 with a nonreversible contraindication to long-term OAC: percutaneous LAAO reasonable (2a).' },
];

const C_AF: CaseFile[] = [
  {
    id: 'case-af-1', topic: 'af', title: 'Fast and irregular at 2 a.m.', setting: 'Emergency department, adult',
    steps: [
      {
        prompt: 'A 74-year-old woman with hypertension and type 2 diabetes woke with palpitations 6 hours ago. She is alert, no chest pain, lungs clear. First step?',
        data: [{ label: 'HR', value: '148 /min, irregularly irregular', flag: 'high' }, { label: 'BP', value: '132/84 mmHg' }, { label: 'ECG', value: 'AF, narrow QRS, no delta wave' }, { label: 'SpO2', value: '96%' }],
        choices: [
          { text: 'Assess stability, then rate control', correct: true, feedback: 'Right. No hypotension, altered mentation, shock, ischemic pain or acute HF: she is stable, so slow the rate and plan.' },
          { text: 'Synchronized cardioversion at 200 J now', feedback: 'Immediate cardioversion is for instability. She is stable, and timing of elective cardioversion depends on duration and anticoagulation.' },
          { text: 'Adenosine 6 mg to make the diagnosis', feedback: 'The ECG already shows AF; adenosine does not terminate AF and only causes transient block.' },
        ],
      },
      {
        prompt: 'Bedside echo: LVEF about 55%, no significant valve disease. Which IV agent fits?',
        data: [{ label: 'LVEF', value: '55%' }],
        choices: [
          { text: 'Diltiazem 0.25 mg/kg over 2 min', correct: true, feedback: 'Right. With LVEF > 40%, a nondihydropyridine CCB or a beta-blocker is Class 1 for acute rate control. Metoprolol 2.5-5 mg over 2 min is equally valid.' },
          { text: 'Amiodarone 150 mg over 10 min', feedback: 'IV amiodarone is kept for the critically ill or decompensated (2b), and it may cardiovert her before her anticoagulation plan is set.' },
          { text: 'Digoxin 0.5 mg as the first drug', feedback: 'Digoxin is slow and second-line when beta-blockers or CCBs fail or are unsuitable.' },
        ],
      },
      {
        prompt: 'Her rate falls to 96 /min. She asks for cardioversion now. Duration is clearly 6 hours. What does each guideline allow?',
        choices: [
          { text: 'Neither allows cardioversion before 3 weeks of OAC', feedback: 'Too strict: the 3-week rule applies from 48 h (ACC/AHA) or 24 h (ESC 2024).' },
          { text: 'Both allow it, with anticoagulation started', correct: true, feedback: 'Right. Six hours is under the ESC 24 h and ACC/AHA 48 h cut-offs. With CHA2DS2-VASc >= 2, start anticoagulation before cardioversion (ACC/AHA: imaging may be considered, 2b), and continue it for at least 4 weeks.' },
          { text: 'Only after TEE, whatever the duration', feedback: 'TEE is the alternative to 3 weeks of anticoagulation when AF is longer or of unknown duration; it is not mandatory at 6 hours.' },
        ],
      },
      {
        prompt: 'Calculate her stroke risk. What does it mean for long-term anticoagulation once she is back in sinus rhythm?',
        data: [{ label: 'Age', value: '74 y' }, { label: 'Hypertension, diabetes', value: 'yes' }, { label: 'Sex', value: 'female' }],
        choices: [
          { text: 'CHA2DS2-VASc 4: long-term OAC is recommended', correct: true, feedback: 'Right. Age 65-74 (1), HTN (1), DM (1), female (1) = 4; CHA2DS2-VA 3. Both guidelines recommend long-term OAC whatever the rhythm.' },
          { text: 'Stop OAC after 4 weeks if she stays in sinus', feedback: 'Four weeks covers post-cardioversion stunning; the long-term decision follows the score, and paroxysmal AF carries the same risk.' },
          { text: 'CHA2DS2-VASc 3: aspirin is enough', feedback: 'She scores 4 (the age 65-74 point and the sex point both count), and aspirin is not an alternative to anticoagulation.' },
        ],
      },
      {
        prompt: 'She weighs 72 kg, creatinine 1.1 mg/dL, no interacting drugs. Which apixaban dose?',
        data: [{ label: 'Weight', value: '72 kg' }, { label: 'Creatinine', value: '1.1 mg/dL' }, { label: 'CrCl (Cockcroft-Gault)', value: 'about 51 mL/min' }],
        choices: [
          { text: '2.5 mg twice daily because she is over 70', feedback: 'Under-dosing: none of the three criteria (age >= 80, weight <= 60 kg, SCr >= 1.5) applies. ESC 2024 warns against reductions outside the label rules.' },
          { text: '5 mg twice daily', correct: true, feedback: 'Right. Zero of three reduction criteria. CrCl is not an apixaban AF criterion.' },
          { text: '2.5 mg twice daily because CrCl is below 60', feedback: 'CrCl is not part of the apixaban AF reduction rule; it matters for rivaroxaban, dabigatran and edoxaban.' },
        ],
      },
    ],
    takeaway: 'Stable AF: rate control matched to the LVEF, cardioversion timing by duration (ESC < 24 h, ACC/AHA < 48 h), long-term anticoagulation by the score, and DOAC dose by the label criteria only.',
    src: ['rh-acc-af-2023', 'rh-esc-af-2024', 'rh-apixaban-label', 'rh-lip-2010'],
  },
  {
    id: 'case-af-2', topic: 'af', title: 'A teenager, a wide QRS and an irregular rhythm', setting: 'Pediatric emergency department, adolescent',
    steps: [
      {
        prompt: 'A 16-year-old boy who plays basketball collapsed briefly at practice and now has palpitations. What is the rhythm?',
        data: [{ label: 'HR', value: '230-280 /min, irregularly irregular', flag: 'high' }, { label: 'QRS', value: 'wide, width varies beat to beat', flag: 'high' }, { label: 'BP', value: '104/62 mmHg' }, { label: 'Mental status', value: 'alert' }],
        choices: [
          { text: 'Pre-excited AF over an accessory pathway', correct: true, feedback: 'Right. Irregularly irregular, very fast and wide with changing QRS width: AF conducting down a manifest pathway, the substrate for sudden death in WPW.' },
          { text: 'Polymorphic VT from a long QT', feedback: 'Torsades twists around the baseline after a long QT; here the rhythm is irregularly irregular with QRS width that varies with the degree of pre-excitation.' },
          { text: 'AF with rate-related bundle branch block', feedback: 'Aberrancy gives a fixed bundle branch shape and rates rarely this high; varying width at 250+ /min points to a pathway.' },
        ],
      },
      {
        prompt: 'The nurse draws up IV diltiazem. What do you do?',
        choices: [
          { text: 'Give it slowly, 0.1 mg/kg', feedback: 'Any AV nodal blocker can speed pathway conduction and degenerate the rhythm into VF (3: Harm). The dose does not change that.' },
          { text: 'Swap it for adenosine 0.1 mg/kg', feedback: 'Adenosine is also an AV nodal blocker and can precipitate VF in pre-excited AF.' },
          { text: 'Stop it: no AV nodal blockers here', correct: true, feedback: 'Right. No adenosine, beta-blocker, diltiazem, verapamil, digoxin or IV amiodarone. Pads on.' },
        ],
      },
      {
        prompt: 'He stays alert with BP 100/60 mmHg. Which option?',
        choices: [
          { text: 'Procainamide or synchronized cardioversion', correct: true, feedback: 'Right. Procainamide slows pathway conduction; synchronized cardioversion under sedation is always safe and first if he deteriorates.' },
          { text: 'IV amiodarone 5 mg/kg', feedback: 'IV amiodarone is listed as harmful in pre-excited AF (3: Harm) because its early effect can favor pathway conduction.' },
          { text: 'Oral metoprolol and observe', feedback: 'A beta-blocker is an AV nodal blocker; observation leaves a rhythm that can become VF.' },
        ],
      },
      {
        prompt: 'After cardioversion the sinus ECG shows a short PR and a delta wave. Next?',
        data: [{ label: 'PR', value: '90 ms', flag: 'low' }, { label: 'QRS', value: '120 ms with delta wave', flag: 'high' }],
        choices: [
          { text: 'Daily flecainide and return to sport', feedback: 'He has had pre-excited AF with syncope: the pathway itself must be assessed and treated, not suppressed.' },
          { text: 'EP study and catheter ablation of the pathway', correct: true, feedback: 'Right. Pre-excited AF with a fast response marks a high-risk pathway (a shortest pre-excited RR <= 250 ms is the EP marker); ablation is curative.' },
          { text: 'Long-term anticoagulation', feedback: 'He has no stroke risk factors (CHA2DS2-VASc 0). The danger here is sudden death, not stroke.' },
        ],
      },
      {
        prompt: 'His mother asks whether AF is common in teenagers. Best answer?',
        choices: [
          { text: 'Common; it is usually alcohol-related', feedback: 'AF is rare in adolescents with structurally normal hearts.' },
          { text: 'Rare; look for a trigger such as WPW or SVT', correct: true, feedback: 'Right. In young patients with "lone" AF, an EP study found inducible AVNRT or AVRT in 39%, and ablating it prevented recurrence. Check thyroid function and look for structural disease too.' },
          { text: 'Rare and always benign', feedback: 'He collapsed with pre-excited AF: in the young AF can signal a pathway that can cause sudden death.' },
        ],
      },
    ],
    takeaway: 'In a fast, irregular, wide rhythm with changing QRS width, think pre-excited AF: no AV nodal blockers or IV amiodarone; procainamide or cardioversion, then pathway ablation. AF in the young is rare and often has a treatable trigger.',
    src: ['rh-aha-2025-als', 'rh-esc-svt-2019', 'rh-ceresnak-2013'],
  },
];

/* ═══════════════════════════ assembly */
export const DOMAIN: Domain = {
  sources: SOURCES,
  topics: [TACHY, BRADY, AF],
  questions: [...Q_TACHY, ...Q_BRADY, ...Q_AF],
  flashcards: [...F_TACHY, ...F_BRADY, ...F_AF],
  cases: [...C_TACHY, ...C_BRADY, ...C_AF],
  notConfirmed: [
    'The 2023 ACC/AHA/ACCP/HRS AF guideline full text could be read only to section 6.1 plus individual recommendation tables; device-detected AF thresholds, lifestyle targets and the stage lists come from the ACC key-perspectives page and a Cleveland Clinic Journal of Medicine review.',
    'The 2023 ACC/AHA numeric heart-rate target for long-term rate control (section 7.1) was not read; the rate target shown is ESC 2024 (< 110 /min, IIa) and RACE II.',
    'The ESC 2024 AF guideline was read in partial copies (recommendation tables and figures 3-8); its 4-week post-cardioversion anticoagulation wording was not read, so the 4-week rule is cited from ACC/AHA 2023.',
    'Olesen 2012 stroke rates and the Lip 2010 derivation were read as abstracts; HAS-BLED bleeding rates by score come from a secondary table of the Pisters 2010 derivation.',
    'The AF mechanism summary (pulmonary vein triggers, atrial remodeling) is standard teaching cited to the 2023 guideline background sections, not a numbered recommendation.',
    'The rate change shown by the AF rate simulator for each drug is an illustrative teaching model, not trial data.',
    'Pediatric AF statements rest on two PubMed abstracts (a 2013 multicenter series of 18 patients and a 2021 case review); no pediatric AF guideline was found.',
    'Brugada 1991 steps 3-4 and Vereckei 2008 were read as abstracts; step details come from the published figures.',
    'The revised NBG pacing code was read as an abstract; letters of positions I-III come from the code table.',
    'Pediatric tachycardia doses were read in the American Red Cross algorithm aligned with the 2025 guidelines because the AHA PALS tachycardia page could not be opened.',
    'A magnesium sulfate dose for torsades is not given because the 2025 AHA text read states no dose.',
    'The 2018 bradycardia guideline was read through the ACC Guidelines Made Simple tool, not the full text.',
  ],
};
