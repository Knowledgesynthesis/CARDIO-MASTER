import type { Domain, Topic, Question, Flashcard, CaseFile } from '../types';

/* Domain `coronary`: chest pain and troponin; acute coronary syndromes; risk and lipids.
   Checked facts: /mnt/project-files/cardio-work/verified-coronary.md */

const sources: Domain['sources'] = [
  { id: 'co-acs2025', label: 'Rao SV et al. 2025 ACC/AHA/ACEP/NAEMSP/SCAI guideline for the management of patients with acute coronary syndromes. Circulation 2025;151:e771-e862', year: 2025, url: 'https://doi.org/10.1161/CIR.0000000000001309', note: 'full text refused at ahajournals.org and jacc.org; recommendations read in AHA, ACC-member and hospital summaries' },
  { id: 'co-acs2025-ttk', label: 'AHA. Top things to know: 2025 guideline for the management of patients with acute coronary syndromes', year: 2025, url: 'https://professional.heart.org/en/science-news/2025-guideline-for-the-management-of-patients-with-acute-coronary-syndromes/top-things-to-know', note: 'official summary' },
  { id: 'co-acs2025-glance', label: 'Hendrick Health. 2025 ACS guidelines at a glance (summary of the 2025 ACC/AHA and 2023 ESC recommendations with class)', year: 2025, url: 'https://www.hendrickhealth.org/documents/content/2025-ACS-Guidelines-at-a-Glance.pdf', note: 'hospital summary, secondary' },
  { id: 'co-gc-acs', label: 'Guideline Central. Management of ACS guidelines spotlight (2025 ACC/AHA ACS guideline)', year: 2025, url: 'https://www.guidelinecentral.com/insights/management-of-acs-guidelines-spotlight', note: 'secondary summary' },
  { id: 'co-ccf-acs', label: 'Cleveland Clinic Consult QD. New guideline on acute coronary syndromes: key takeaways for cardiologists', year: 2025, url: 'https://consultqd.clevelandclinic.org/new-guideline-on-acute-coronary-syndromes-key-takeaways-for-cardiologists', note: 'secondary summary' },
  { id: 'co-acp-acs', label: 'ACP Internist Weekly. ACC/AHA issue updated guideline on acute coronary syndromes (4 Mar 2025)', year: 2025, url: 'https://immattersacp.org/weekly/archives/2025/03/04/1.htm', note: 'secondary summary' },
  { id: 'co-esc2023', label: 'Byrne RA et al. 2023 ESC guidelines for the management of acute coronary syndromes. Eur Heart J 2023;44:3720-826', year: 2023, url: 'https://academic.oup.com/eurheartj/article/44/38/3720/7243210', note: 'publisher page read; text truncated before some tables' },
  { id: 'co-cp2021', label: 'Gulati M et al. 2021 AHA/ACC/ASE/CHEST/SAEM/SCCT/SCMR guideline for the evaluation and diagnosis of chest pain. Circulation 2021;144:e368-e454', year: 2021, url: 'https://pubmed.ncbi.nlm.nih.gov/34709879/', note: 'full text refused; recommendations read as quoted in the ACC 2022 expert consensus decision pathway' },
  { id: 'co-ecdp2022', label: 'Kontos MC et al. 2022 ACC expert consensus decision pathway on the evaluation and disposition of acute chest pain in the emergency department. J Am Coll Cardiol 2022;80:1925-60', year: 2022, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10691881/' },
  { id: 'co-esc-cutoffs', label: 'Rubini Gimenez M et al. Implementation of the ESC 0 h/1 h high-sensitivity troponin algorithm for decision-making in the emergency department. Rev Esp Cardiol 2023;76:468-72', year: 2023, url: 'https://www.revespcardiol.org/en-implementation-of-the-esc--h-h-high-sens-articulo-S1885585723000270-pdf-file' },
  { id: 'co-restan2025', label: 'Restan IZ et al. Clinical derivation and data-simulated validation of rule-out and rule-in algorithms for the Siemens Atellica hs-cTnI assay. Eur Heart J Acute Cardiovasc Care 2025', year: 2025, url: 'https://doi.org/10.1093/ehjacc/zuaf017', note: 'read in the St George\'s University repository copy' },
  { id: 'co-udmi4', label: 'Thygesen K et al. Fourth universal definition of myocardial infarction (2018). Eur Heart J 2019;40:237-69', year: 2018, url: 'https://academic.oup.com/eurheartj/article/40/3/237/5079081', note: 'publisher page read; ECG and MINOCA sections not reached' },
  { id: 'co-udmi5', label: 'Mills NL, Newby LK, Zaman S et al. Fifth universal definition of myocardial infarction (2026). Eur Heart J 2026 (ESC/ACC/AHA/WHF)', year: 2026, url: 'https://doi.org/10.1093/eurheartj/ehag101', note: 'read in ESC, AHA and TCTMD summaries only' },
  { id: 'co-six2008', label: 'Six AJ, Backus BE, Kelder JC. Chest pain in the emergency room: value of the HEART score. Neth Heart J 2008;16:191-6', year: 2008, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2442661/' },
  { id: 'co-backus2013', label: 'Backus BE et al. A prospective validation of the HEART score for chest pain patients at the emergency department. Int J Cardiol 2013;168:2153-8', year: 2013, url: 'https://pubmed.ncbi.nlm.nih.gov/23465250/', note: 'abstract only' },
  { id: 'co-mahler2015', label: 'Mahler SA et al. The HEART Pathway randomized trial. Circ Cardiovasc Qual Outcomes 2015;8:195-203', year: 2015, url: 'https://pubmed.ncbi.nlm.nih.gov/25737484/', note: 'abstract only' },
  { id: 'co-than2014', label: 'Than M et al. Development and validation of the Emergency Department Assessment of Chest pain Score (EDACS) and 2 h accelerated diagnostic protocol. Emerg Med Australas 2014;26:34-44', year: 2014, url: 'https://pubmed.ncbi.nlm.nih.gov/24428678/', note: 'abstract only' },
  { id: 'co-fox2006', label: 'Fox KAA et al. Prediction of risk of death and myocardial infarction in the six months after presentation with ACS (GRACE). BMJ 2006;333:1091', year: 2006, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1661748/' },
  { id: 'co-grace-table', label: 'Review. The use of risk scores for stratification of non-ST elevation acute coronary syndrome patients. Exp Clin Cardiol 2009;14:e25-30 (Table 3, GRACE points)', year: 2009, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2722456/', note: 'secondary source for the GRACE point table' },
  { id: 'co-ticagrelor', label: 'BRILINTA (ticagrelor) prescribing information, revised 5/2026. AstraZeneca / FDA', year: 2026, url: 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/022433s039lbl.pdf' },
  { id: 'co-prasugrel', label: 'EFFIENT (prasugrel) prescribing information, revised 3/2019. Lilly / FDA', year: 2019, url: 'https://uspl.lilly.com/effient/effient.html' },
  { id: 'co-enox', label: 'LOVENOX (enoxaparin) prescribing information. DailyMed', year: 2025, url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=3d263380-4f44-4fd8-aa2a-e69702ab258f' },
  { id: 'co-bival', label: 'Bivalirudin for injection prescribing information. DailyMed', year: 2025, url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=50975be1-6d1f-497c-b989-1825a0fae1a7' },
  { id: 'co-mech2021', label: 'Damluji AA et al. Mechanical complications of acute myocardial infarction: a scientific statement from the AHA. Circulation 2021;144:e16-e35', year: 2021, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9364424/' },
  { id: 'co-reduce', label: 'REDUCE-AMI investigators. Beta-blockers after myocardial infarction and preserved ejection fraction. N Engl J Med 2024;390:1372-81', year: 2024, url: 'https://doi.org/10.1056/NEJMoa2401479', note: 'abstract only' },
  { id: 'co-reboot', label: 'REBOOT investigators. Beta-blockers after myocardial infarction without reduced ejection fraction. N Engl J Med 2025', year: 2025, url: 'https://doi.org/10.1056/NEJMoa2504735', note: 'abstract only' },
  { id: 'co-betami', label: 'BETAMI-DANBLOCK investigators. Beta-blockers after myocardial infarction in patients without heart failure. N Engl J Med 2025', year: 2025, url: 'https://doi.org/10.1056/NEJMoa2505985', note: 'abstract only' },
  { id: 'co-bb-ipd', label: 'Beta-blockers after myocardial infarction with normal ejection fraction: individual-patient meta-analysis of 5 trials. N Engl J Med 2026', year: 2026, url: 'https://doi.org/10.1056/NEJMoa2512686', note: 'abstract only' },
  { id: 'co-clear-syn', label: 'Jolly SS et al. Colchicine in acute myocardial infarction (CLEAR SYNERGY). N Engl J Med 2025;392:633-42', year: 2025, url: 'https://doi.org/10.1056/NEJMoa2405922', note: 'abstract only' },
  { id: 'co-prevent', label: 'Khan SS et al. Development and validation of the American Heart Association PREVENT equations. Circulation 2024;149:430-49', year: 2024, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10910659/', note: 'coefficients cross-checked against two open implementations; male HF coefficients not confirmed' },
  { id: 'co-lipid2026', label: 'Blumenthal RS, Morris PB, Gaudino M et al. 2026 ACC/AHA/AACVPR/ABC/ACPM/ADA/AGS/APhA/ASPC/NLA/PCNA guideline on the management of dyslipidemia. J Am Coll Cardiol 2026', year: 2026, url: 'https://doi.org/10.1016/j.jacc.2025.11.016', note: 'read in the UIC Drug Information Group and EBSCO summaries' },
  { id: 'co-lipid2018', label: 'Grundy SM et al. 2018 AHA/ACC/multisociety guideline on the management of blood cholesterol. Circulation 2019;139:e1082-e1143', year: 2018, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7403606/' },
  { id: 'co-fourier', label: 'Sabatine MS et al. Evolocumab and clinical outcomes in patients with cardiovascular disease (FOURIER). N Engl J Med 2017;376:1713-22', year: 2017, url: 'https://doi.org/10.1056/NEJMoa1615664', note: 'abstract only' },
  { id: 'co-improveit', label: 'Cannon CP et al. Ezetimibe added to statin therapy after acute coronary syndromes (IMPROVE-IT). N Engl J Med 2015;372:2387-97', year: 2015, url: 'https://doi.org/10.1056/NEJMoa1410489', note: 'abstract only' },
  { id: 'co-clearout', label: 'CLEAR Outcomes investigators. Bempedoic acid and cardiovascular outcomes in statin-intolerant patients. N Engl J Med 2023;388:1353-64', year: 2023, url: 'https://doi.org/10.1056/NEJMoa2215024', note: 'abstract only' },
  { id: 'co-orion', label: 'ORION-10 and ORION-11 investigators. Two phase 3 trials of inclisiran in patients with elevated LDL cholesterol. N Engl J Med 2020;382:1507-19', year: 2020, url: 'https://doi.org/10.1056/NEJMoa1912387', note: 'abstract only' },
  { id: 'co-dlcn', label: 'Nordestgaard BG et al. Familial hypercholesterolaemia is underdiagnosed and undertreated in the general population: EAS consensus statement. Eur Heart J 2013;34:3478-90 (Table 1, Dutch Lipid Clinic Network criteria)', year: 2013, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3844152/' },
  { id: 'co-uspstf', label: 'USPSTF. Aspirin use to prevent cardiovascular disease: recommendation statement. 2022', year: 2022, url: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/aspirin-to-prevent-cardiovascular-disease-preventive-medication' },
];

/* ═══════════════════════════════ Topic 1: chest pain and troponin */

const chestPain: Topic = {
  id: 'chest-pain',
  name: 'Chest pain and troponin',
  short: 'Chest pain',
  pillar: 'coronary',
  hue: 10,
  icon: 'Activity',
  oneLiner: 'An ECG in 10 minutes, a high-sensitivity troponin at 0 and 1 or 2 hours, a risk score for the middle, and the four noncardiac killers never forgotten.',
  bigIdeas: [
    'Troponin above the 99th percentile is myocardial injury. It becomes myocardial infarction only when the value rises or falls and ischemia shows itself in symptoms, ECG, imaging or angiography.',
    'High-sensitivity assays let you decide in 1-2 hours: a very low first value or a low value that does not move rules out; a high value or a big change rules in; the rest are observed. The cut-offs belong to each assay.',
    'Time since symptom onset matters: a single very low value rules out only when pain began more than 3 hours ago, because troponin has not yet risen in an early presenter.',
    'HEART and EDACS turn history, ECG, age, risk factors and troponin into a number that sorts patients into discharge, observation or admission, with 30-day event risk below 1% as the low-risk target.',
    'The 2026 Fifth Universal Definition replaces types 1-5 with primary, secondary and procedure-related MI; learn both, since charts and exams still use the numbers.',
    'Describe pain as cardiac, possible cardiac or noncardiac; "atypical" hides women and older adults with real ischemia.',
  ],
  tools: ['troponin-algo', 'heart-score', 'chest-pain-dx', 'mi-types'],
  facts: [
    { title: 'Words for chest pain', body: 'The 2021 AHA/ACC chest pain guideline discourages "atypical chest pain". Describe the likely cause instead:\n- Cardiac\n- Possible cardiac\n- Noncardiac\nChest pain includes pressure, tightness or discomfort in the chest, shoulders, arms, neck, back, upper abdomen or jaw, and dyspnea or fatigue as equivalents.', src: ['co-cp2021', 'co-ecdp2022'] },
    { title: 'Myocardial injury and myocardial infarction', body: '- Myocardial injury: a cardiac troponin (cTn) value above the 99th percentile upper reference limit (URL)\n- Acute injury: a rise and/or fall of cTn values\n- Chronic injury: stable elevated values (for example chronic kidney disease, heart failure)\n- Myocardial infarction: acute injury plus clinical evidence of ischemia (symptoms, new ischemic ECG changes, new Q waves, new regional wall motion loss or viable myocardium loss on imaging, or coronary thrombus)', src: ['co-udmi4'] },
    { title: 'The 99th percentile URL and sex', body: 'Each assay has its own 99th percentile URL, measured in a healthy reference population. Sex-specific 99th percentiles are endorsed by the Fourth Universal Definition and the 2021 guideline, and the Fifth Universal Definition (2026) builds them into the definition, because one shared cut-off under-recognizes MI in women.', src: ['co-ecdp2022', 'co-udmi5'], updated: 'Updated 2026' },
    { title: 'MI types, Fourth Universal Definition (2018)', body: '- Type 1: atherothrombotic plaque rupture or erosion\n- Type 2: oxygen supply-demand imbalance unrelated to acute atherothrombosis (tachyarrhythmia, hypotension, anemia, hypoxemia, spasm)\n- Type 3: cardiac death with ischemic symptoms before troponin could be obtained\n- Type 4a: PCI-related, cTn > 5 x the 99th percentile URL within 48 h with new ischemic evidence (if baseline was raised and stable or falling: rise > 20% and above 5 x URL)\n- Type 4b: stent thrombosis; 4c: restenosis\n- Type 5: CABG-related, cTn > 10 x URL within 48 h with new evidence', src: ['co-udmi4'] },
    { title: 'Fifth Universal Definition (2026): three clinical types', body: '- Primary MI (former type 1): acute coronary pathology, including atherothrombosis, spontaneous coronary artery dissection (SCAD), coronary embolism and vasospasm, and stent thrombosis, restenosis or graft failure more than 30 days after a procedure\n- Secondary MI (former type 2): supply-demand imbalance from another acute condition\n- Procedure-related MI (former types 4 and 5): a coronary complication within 30 days of PCI or CABG causing acute injury, with new wall motion loss or loss of viable myocardium; one definition for PCI and CABG\nFormer type 3 is no longer a category; such deaths are assigned to one of the three.', src: ['co-udmi5'], updated: 'Updated 2026' },
    { title: 'MINOCA is now injury', body: 'In the Fifth Universal Definition, MINOCA stands for myocardial injury with non-obstructive coronary arteries: a working diagnosis that prompts a search for the cause (plaque disruption, SCAD, spasm, embolism, myocarditis, Takotsubo) rather than a final label.', src: ['co-udmi5'], updated: 'Updated 2026' },
    { title: 'First 10 minutes', body: 'Acquire and read a 12-lead ECG within 10 minutes of first medical contact or emergency department arrival. Repeat it with new or changing symptoms. Give oxygen only for hypoxemia (SaO2 < 90%).', src: ['co-ecdp2022', 'co-esc2023', 'co-gc-acs'] },
    { title: 'Repeat troponin timing', body: 'With hs-cTn, repeat at 1-2 h (ESC 0/1 h is the best option, 0/2 h the second best). With conventional cTn, repeat at 3-6 h. Patients left in the observation zone get a further hs-cTn at 3-6 h (ACC pathway).', src: ['co-gc-acs', 'co-esc2023', 'co-ecdp2022'], updated: 'Updated 2025' },
    { title: 'ESC 0/1 h logic', body: '- Rule-out: 0 h value below the "very low" cut-off when chest pain began more than 3 h earlier, or 0 h below the "low" cut-off with a 0-1 h change below the "no change" cut-off\n- Rule-in: 0 h value at or above the "high" cut-off, or a 0-1 h change at or above the "delta" cut-off\n- Observe: everyone else\nThe rule-out has a negative predictive value of at least 99% for MI; the rule-in a positive predictive value of at least 70%.', src: ['co-esc2023', 'co-esc-cutoffs'] },
    { title: 'Assay-specific cut-offs (ng/L)', body: '0/1 h: very low / low + no change / high / delta\n- hs-cTnT Elecsys: < 5 / < 12 and < 3 / ≥ 52 / ≥ 5\n- hs-cTnI Architect: < 4 / < 5 and < 2 / ≥ 64 / ≥ 6\n- hs-cTnI Centaur or Atellica: < 3 / < 6 and < 3 / ≥ 120 / ≥ 12\n- hs-cTnI Access: < 4 / < 5 and < 4 / ≥ 50 / ≥ 15\n0/2 h deltas are larger: Elecsys < 14 and < 4, rule-in change ≥ 10; Architect < 6 and < 2, ≥ 15; Centaur < 8 and < 7, ≥ 20; Access < 5 and < 5, ≥ 20.', src: ['co-esc-cutoffs', 'co-restan2025'] },
    { title: 'Why troponin can be high without MI', body: 'Chronic elevations occur with chronic kidney disease, heart failure, structural heart disease and older age; acute non-ischemic injury occurs with myocarditis, pulmonary embolism, sepsis, Takotsubo syndrome and cardiac contusion. The change over time separates acute from chronic; the clinical picture separates MI from injury.', src: ['co-udmi4'] },
    { title: 'HEART score items', body: 'Each item scores 0, 1 or 2:\n- History: slightly, moderately or highly suspicious\n- ECG: normal; nonspecific repolarization change, bundle branch block, LVH or digoxin effect; significant ST deviation\n- Age: < 45 y; 45-64 y; ≥ 65 y\n- Risk factors (treated diabetes, smoking now or within 1 month, hypertension, hypercholesterolemia, family history, obesity): none; 1-2; ≥ 3 or known atherosclerotic disease\n- Troponin: ≤ normal limit; 1-2 x; > 2 x', src: ['co-six2008'] },
    { title: 'HEART bands', body: '- 0-3: low; 6-week MACE 1.7% in the 2440-patient validation (36% of patients)\n- 4-6: moderate; 16.6%\n- 7-10: high; 50.1%\nIn the derivation cohort the event rates were 2.5%, 20.3% and 72.7%. The c-statistic, 0.83, beat TIMI (0.75) and GRACE (0.70) for this purpose.', src: ['co-backus2013', 'co-six2008'] },
    { title: 'HEART Pathway and EDACS', body: '- HEART Pathway: HEART score ≤ 3 plus negative troponins at 0 and 3 h means early discharge; in a 282-patient randomized trial it cut objective testing by 12.1 points and stay by 12 h, with no 30-day MACE among those discharged early\n- EDACS: low risk 0-15 points (≥ 16 not low); combined with ECG and troponins at 0 and 2 h it classified about half of patients as low risk with sensitivity 99-100%', src: ['co-mahler2015', 'co-than2014', 'co-ecdp2022'] },
    { title: 'Who gets which test after ACS is excluded', body: '- Low risk (30-day death or MACE < 1%): discharge without further testing in most\n- Intermediate risk, no known CAD: coronary CT angiography (CCTA) is the preferred test, also after a prior normal or inconclusive stress test; heavy calcification limits it\n- Known CAD or heavy calcification: stress imaging (SPECT, PET, CMR)\n- Obstructive stenosis ≥ 50% on CCTA or moderate-severe ischemia with ACS-type symptoms: invasive angiography', src: ['co-ecdp2022', 'co-cp2021'], varies: true },
    { title: 'Noncardiac killers', body: 'Before anchoring on ACS, think of: acute aortic syndrome (tearing pain, pulse or BP differential, new aortic regurgitation), pulmonary embolism (pleuritic pain, hypoxemia, tachycardia), tension pneumothorax (absent breath sounds, hypotension), esophageal rupture (vomiting, subcutaneous emphysema) and tamponade. Each needs its own test, and troponin can be raised in PE and dissection.', src: ['co-cp2021'] },
  ],
  traps: [
    'Ruling out on a single very low hs-cTn in someone whose pain began 1 hour ago: the single-sample rule-out applies only when onset was more than 3 hours earlier.',
    'Using one assay\'s cut-offs with another assay. A 0 h value of 50 ng/L is a rule-in on Access, observation on Architect and Atellica.',
    'Calling every troponin above the 99th percentile an MI. Without a rise or fall and ischemic evidence it is myocardial injury.',
    'Treating a type 2 (secondary) MI with antithrombotics and urgent angiography instead of fixing the tachyarrhythmia, anemia or hypotension that caused it.',
    'Labelling chest pain "atypical": women, older adults and people with diabetes more often report dyspnea, fatigue or jaw and arm pain and still have ACS.',
    'Discharging a HEART score of 3 with a rising troponin: the pathway needs serial negative troponins as well as the low score.',
    'Forgetting that an ECG within 10 minutes is a recommendation, not a suggestion: repeat it when pain recurs.',
  ],
};

/* ═══════════════════════════════ Topic 2: ACS */

const acs: Topic = {
  id: 'acs',
  name: 'Acute coronary syndromes',
  short: 'ACS',
  pillar: 'coronary',
  hue: 0,
  icon: 'HeartPulse',
  oneLiner: 'Open the artery fast in STEMI, risk-stratify and catheterize in NSTE-ACS, load two antiplatelets and an anticoagulant, then protect for life with lipids, rehab and the right duration of DAPT.',
  bigIdeas: [
    'STEMI is a clock: first-medical-contact-to-device within 90 min (120 min with transfer), otherwise fibrinolysis within 30 min and transfer for angiography.',
    'NSTE-ACS is a risk decision: very high risk (shock, refractory pain, arrhythmia, mechanical complication, acute HF) goes to the lab immediately; high risk within 24 h in ESC terms; intermediate or high risk during the admission in the 2025 ACC/AHA guideline.',
    'Antiplatelet therapy is aspirin plus a potent P2Y12 inhibitor; the 2025 guideline makes ticagrelor monotherapy after 1 month a Class 1 way to cut bleeding.',
    'After MI, LDL-C goes as low as you can get it: high-intensity statin for all, add nonstatins at LDL-C ≥ 70 mg/dL, and keep going if 55-69 mg/dL.',
    'Routine long-term beta-blockers after MI with preserved EF lost their evidence between 2024 and 2026; early oral beta-blockers within 24 h remain in the 2025 guideline.',
    'Days 3-5 are the danger window for mechanical complications: a new murmur or sudden shock means echo now.',
  ],
  tools: ['stemi-clock', 'acs-meds', 'grace-risk', 'killip-complications'],
  facts: [
    { title: 'The ACS spectrum', body: '- STEMI: ischemic symptoms with persistent ST elevation (or equivalent) from acute coronary occlusion\n- NSTEMI: ischemic symptoms, no persistent ST elevation, troponin rise and/or fall above the 99th percentile\n- Unstable angina: ischemic symptoms at rest or crescendo without a troponin rise; rarer since hs-cTn\nNSTE-ACS covers NSTEMI and unstable angina.', src: ['co-acs2025', 'co-udmi4'] },
    { title: 'STEMI ECG thresholds', body: 'New ST elevation at the J point in 2 contiguous leads: ≥ 1 mm in leads other than V2-V3; in V2-V3 ≥ 2 mm in men ≥ 40 y, ≥ 2.5 mm in men < 40 y, ≥ 1.5 mm in women. Equivalents include posterior MI (ST depression V1-V3), new LBBB with ischemic features and de Winter T waves (see the ECG pillar).', src: ['co-udmi4'] },
    { title: 'Reperfusion clocks', body: '- ECG within 10 min of first medical contact (FMC)\n- FMC-to-device ≤ 90 min at a PCI-capable center\n- Transfer for primary PCI when FMC-to-device can be ≤ 120 min; door-in-door-out ≤ 30 min (ESC)\n- If primary PCI within 120 min is not feasible: fibrinolysis, door-to-needle within 30 min (ESC: aim for treatment within 10 min)', src: ['co-gc-acs', 'co-esc2023', 'co-acs2025'], varies: true },
    { title: 'After fibrinolysis', body: '- Pharmaco-invasive strategy: transfer everyone to a PCI center\n- Successful lysis: routine angiography 2-24 h later\n- Failed lysis (< 50% ST resolution at 60-90 min, ongoing pain, instability): rescue PCI as soon as possible\n- Absolute contraindications include prior intracranial hemorrhage, ischemic stroke within 3 months, intracranial neoplasm or vascular lesion, suspected aortic dissection and active bleeding', src: ['co-esc2023'] },
    { title: 'Aspirin and P2Y12 inhibitors', body: '- Aspirin: 162-325 mg chewed, then 75-100 mg daily (≤ 100 mg with ticagrelor)\n- Ticagrelor: 180 mg, then 90 mg twice daily for 1 year, 60 mg twice daily after; contraindicated after intracranial hemorrhage; dyspnea about 14%\n- Prasugrel (PCI only): 60 mg, then 10 mg daily; consider 5 mg if < 60 kg\n- Clopidogrel: 300-600 mg, then 75 mg daily; for anticoagulated patients or when potent agents cannot be used\nTicagrelor or prasugrel is preferred over clopidogrel with PCI.', src: ['co-ticagrelor', 'co-prasugrel', 'co-acs2025-ttk'] },
    { title: 'Prasugrel restrictions', body: '- Contraindicated after any prior stroke or TIA\n- Generally not recommended at age ≥ 75 y (except diabetes or prior MI)\n- Consider 5 mg maintenance if weight < 60 kg\n- Do not start if urgent CABG is likely; stop at least 7 days before CABG (ticagrelor 5 days)', src: ['co-prasugrel', 'co-ticagrelor'] },
    { title: 'DAPT duration and bleeding-reduction options (2025)', body: '- Default without high bleeding risk: aspirin + P2Y12 inhibitor for at least 12 months (Class 1)\n- Switch to ticagrelor monotherapy at ≥ 1 month after PCI in those tolerating ticagrelor DAPT (Class 1)\n- High bleeding risk: single antiplatelet therapy after 1 month may be reasonable (2b)\n- De-escalation from ticagrelor or prasugrel to clopidogrel after 1 month may be reasonable (2b)\n- Proton pump inhibitor for those at GI bleeding risk', src: ['co-acs2025-ttk', 'co-acs2025-glance'], updated: 'Updated 2025' },
    { title: 'ACS with atrial fibrillation or another anticoagulant indication', body: 'Stop aspirin 1-4 weeks after PCI and continue the oral anticoagulant with a P2Y12 inhibitor, preferably clopidogrel (Class 1). Triple therapy beyond that adds bleeding without fewer ischemic events.', src: ['co-acs2025-ttk', 'co-acs2025-glance'] },
    { title: 'Parenteral anticoagulants', body: '- Enoxaparin NSTE-ACS: 1 mg/kg SC every 12 h (CrCl < 30 mL/min: once daily)\n- Enoxaparin STEMI < 75 y: 30 mg IV bolus + 1 mg/kg SC, then every 12 h (max 100 mg for the first 2 doses)\n- Enoxaparin STEMI ≥ 75 y: no bolus, 0.75 mg/kg every 12 h (max 75 mg for the first 2 doses)\n- Bivalirudin for PCI: 0.75 mg/kg IV bolus + 1.75 mg/kg/h (CrCl < 30: 1 mg/kg/h; dialysis 0.25 mg/kg/h); may continue up to 4 h after PCI in STEMI\n- Unfractionated heparin: weight-based bolus and infusion, the usual choice at primary PCI', src: ['co-enox', 'co-bival'] },
    { title: 'NSTE-ACS: when to catheterize', body: '- Immediate (very high risk): hemodynamic instability or shock, refractory pain, life-threatening arrhythmia or arrest, mechanical complication, acute heart failure, recurrent dynamic ST changes\n- Within 24 h (ESC, IIa): high risk such as confirmed NSTEMI, dynamic ST-T change, resuscitated arrest without ST elevation, GRACE > 140\n- 2025 ACC/AHA: intermediate or high risk get an invasive approach with intent to revascularize during the hospitalization; low risk a routine or selective invasive approach\n- Upstream P2Y12 may be considered if angiography is > 24 h away', src: ['co-esc2023', 'co-acs2025-ttk', 'co-acs2025-glance'], varies: true },
    { title: 'Revascularization and shock', body: '- Complete revascularization of significant non-culprit lesions in STEMI and NSTE-ACS (Class 1); significant = ≥ 70% (≥ 50% left main)\n- Cardiogenic shock: emergency culprit-vessel PCI; routine non-culprit PCI not recommended\n- Microaxial flow pump reasonable in selected AMI shock (2a), with more bleeding, limb ischemia and renal failure\n- Routine IABP or VA-ECMO in AMI shock: Class 3 (no benefit)\n- Radial access preferred; intravascular imaging Class 1 for complex lesions', src: ['co-acs2025-ttk', 'co-ccf-acs', 'co-acs2025-glance'], updated: 'Updated 2025' },
    { title: 'Beta-blockers after MI', body: '- 2025 ACC/AHA: start an oral beta-blocker within 24 h if no contraindication (shock, heart failure signs, high-grade block, bronchospasm)\n- Long-term in LVEF ≥ 50%: REDUCE-AMI (HR 0.96), REBOOT (HR 1.04) and a 5-trial meta-analysis of 17,801 patients (HR 0.97) found no reduction in death, MI or HF\n- BETAMI-DANBLOCK (LVEF ≥ 40%) found fewer MIs (HR 0.85 for the composite)\n- LVEF ≤ 40%: beta-blockers remain HF therapy', src: ['co-gc-acs', 'co-reduce', 'co-reboot', 'co-betami', 'co-bb-ipd'], updated: 'Updated 2026', varies: true },
    { title: 'Lipids after ACS', body: '- High-intensity statin for all (atorvastatin 40-80 mg or rosuvastatin 20-40 mg); ezetimibe may start at the same time (2b)\n- LDL-C ≥ 70 mg/dL (1.8 mmol/L) on maximal statin: add a nonstatin (ezetimibe, evolocumab, alirocumab, inclisiran or bempedoic acid) (Class 1)\n- LDL-C 55-69 mg/dL: further intensification is reasonable (2a)\n- ESC 2023: LDL-C < 55 mg/dL and ≥ 50% reduction; < 40 mg/dL if a second event within 2 y\n- Fasting lipid panel 4-8 weeks after each change', src: ['co-acs2025-ttk', 'co-acs2025-glance', 'co-lipid2018'], updated: 'Updated 2025', varies: true },
    { title: 'Colchicine, rehab and the rest of secondary prevention', body: '- Low-dose colchicine after ACS "may be reasonable" (2b); the CLEAR SYNERGY trial (7062 patients) found no reduction in CV death, MI, stroke or revascularization (HR 0.99) and more diarrhea\n- Cardiac rehabilitation referral for all (Class 1); home-based programs are an option\n- Transfusion to hemoglobin 10 g/dL may be reasonable in anemic ACS patients without active bleeding', src: ['co-acp-acs', 'co-clear-syn', 'co-acs2025-ttk'], updated: 'Updated 2025' },
    { title: 'Mechanical complications', body: '- Ventricular septal rupture: about 0.3%, days 3-5, 70% after anterior MI; new pansystolic murmur at the lower left sternal edge, O2 step-up RA to PA; operative mortality about 40%, uncorrected about 80% at 30 days\n- Papillary muscle rupture: 0.05-0.26%, usually posteromedial (single blood supply) after inferior or lateral MI; flash pulmonary edema, murmur may be absent; emergency mitral surgery\n- Free wall rupture: days 3-5, more with late reperfusion; tamponade, PEA; immediate surgery\n- Pseudoaneurysm: weeks to years, narrow neck, inferolateral; urgent surgery. True aneurysm: anterior, mostly medical', src: ['co-mech2021'] },
    { title: 'Killip class and right ventricular infarction', body: '- Killip I: no heart failure; II: rales or S3; III: pulmonary edema; IV: cardiogenic shock. Each class adds GRACE points (II 21, III 43, IV 64)\n- RV infarction (proximal RCA): hypotension with clear lungs and raised JVP; record V4R; avoid nitrates and diuretics, give cautious fluid, reperfuse; RV-predominant shock may need temporary RV support', src: ['co-grace-table', 'co-mech2021'] },
    { title: 'Non-atherosclerotic ACS', body: '- SCAD: young and middle-aged women, peripartum; a primary MI cause in the 2026 definition; usually managed conservatively when stable\n- Vasospasm and coronary embolism (for example atrial fibrillation, endocarditis)\n- Takotsubo syndrome: apical ballooning after emotional or physical stress, mimics STEMI, troponin modest for the wall motion loss\n- Cocaine: vasospasm plus thrombosis; benzodiazepines and nitrates first', src: ['co-udmi5', 'co-esc2023'] },
  ],
  traps: [
    'Choosing clopidogrel by habit for a STEMI going to PCI: ticagrelor or prasugrel is preferred unless the patient needs an oral anticoagulant.',
    'Giving prasugrel to a patient with a prior TIA or stroke: it is contraindicated.',
    'Waiting for a transfer that will take 150 minutes instead of giving fibrinolysis: when FMC-to-device cannot be ≤ 120 min, lyse within 30 min and then transfer.',
    'Pushing nitrates or morphine in an inferior STEMI with hypotension and clear lungs: suspect RV infarction, get V4R, give fluid.',
    'Stopping at "LDL-C below 70 mg/dL" after ACS: the 2025 guideline supports further intensification at 55-69 mg/dL and ESC targets below 55 mg/dL.',
    'Prescribing indefinite beta-blockers after a small MI with LVEF 60% as if mandatory: trials since 2024 show no mortality or HF benefit at preserved EF.',
    'Missing papillary muscle rupture because there is no loud murmur: flash pulmonary edema 3-5 days after an inferior MI is enough to order an echo.',
    'Continuing triple therapy for 12 months after PCI in a patient with AF: drop aspirin at 1-4 weeks.',
  ],
};

/* ═══════════════════════════════ Topic 3: risk and lipids */

const prevention: Topic = {
  id: 'prevention',
  name: 'Risk and lipids',
  short: 'Prevention',
  pillar: 'coronary',
  hue: 20,
  icon: 'Shield',
  oneLiner: 'Estimate 10-year risk with PREVENT, sharpen it with risk enhancers, Lp(a) and calcium, then lower LDL-C to a numeric goal with statins first and nonstatins next.',
  bigIdeas: [
    'The 2026 ACC/AHA dyslipidemia guideline replaced the Pooled Cohort Equations with PREVENT (ages 30-79, no race, kidney function included) and brought back numeric LDL-C goals.',
    'Risk thresholds moved down: borderline now starts at 3% and high at 10% 10-year PREVENT-ASCVD, because PREVENT estimates lower absolute risk than the old equations.',
    'Coronary calcium reclassifies the uncertain middle: 0 lets many defer a statin, ≥ 100 or ≥ 75th percentile means treat.',
    'Measure Lp(a) once in every adult; it is mostly genetic and raises risk at ≥ 50 mg/dL (≥ 125 nmol/L).',
    'Statins cut LDL-C by 30-49% (moderate) or ≥ 50% (high); ezetimibe adds about 23%, PCSK9 antibodies about 59%, inclisiran about 50%, bempedoic acid about 21%. Multiply, do not add.',
    'Familial hypercholesterolemia is a pediatric diagnosis: screen every child once at 9-11 years, earlier with a family history, and do not use PREVENT in FH.',
  ],
  tools: ['prevent-calc', 'cac-risk', 'lipid-planner', 'fh-score'],
  facts: [
    { title: 'PREVENT, defined', body: 'The AHA Predicting Risk of cardiovascular disease EVENTs equations (Khan 2024) estimate 10- and 30-year risk of total CVD, ASCVD (coronary heart disease and stroke) and heart failure in adults 30-79 years old without known ASCVD or HF. Total CVD = ASCVD + HF. Non-CVD death is modeled as a competing risk.', src: ['co-prevent'] },
    { title: 'PREVENT inputs', body: '- Age, sex, total and HDL cholesterol (as non-HDL-C), systolic BP (spline with a knot at 110 mmHg), antihypertensive use, statin use, diabetes, current smoking, eGFR (spline with a knot at 60 mL/min/1.73 m2)\n- BMI enters the HF model\n- No race term; optional add-ons are urine albumin-to-creatinine ratio, HbA1c and a social deprivation index', src: ['co-prevent', 'co-lipid2026'] },
    { title: 'Risk categories (2026)', body: '10-year PREVENT-ASCVD:\n- Low < 3%: lifestyle; consider a moderate-intensity statin if LDL-C 160-189 mg/dL or 30-year risk ≥ 10%\n- Borderline 3 to < 5%: weigh risk enhancers; statin reasonable\n- Intermediate 5 to < 10%: statin recommended (moderate to high intensity)\n- High ≥ 10%: high-intensity statin\nThe 2018 guideline used the Pooled Cohort Equations with 5%, 7.5% and 20% cut-points for ages 40-75.', src: ['co-lipid2026'], updated: 'Updated 2026', varies: true },
    { title: 'Groups treated without a risk calculation', body: '- Clinical ASCVD: high-intensity statin\n- LDL-C ≥ 190 mg/dL: maximally tolerated (high-intensity) statin\n- Diabetes 40-75 y: at least moderate intensity; high intensity with PREVENT ≥ 10% or multiple risk factors\n- CKD stage 3-4 or HIV at 40-75 y: moderate intensity regardless of calculated risk', src: ['co-lipid2026', 'co-lipid2018'], updated: 'Updated 2026' },
    { title: 'Risk enhancers', body: '- Premature ASCVD in a parent or sibling (men < 55, women < 65 y)\n- South Asian or Filipino ancestry\n- Chronic inflammatory disease (lupus, rheumatoid arthritis, psoriasis), HIV\n- Lp(a) ≥ 50 mg/dL (≥ 125 nmol/L); hsCRP ≥ 2 mg/L on repeat\n- Persistent triglycerides ≥ 175 mg/dL nonfasting (≥ 150 fasting)\n- LDL-C 160-189, non-HDL-C 190-219 or apoB ≥ 120 mg/dL\n- Menopause < 45 y, preeclampsia, gestational diabetes or hypertension, preterm delivery\n- Cardiovascular-kidney-metabolic syndrome', src: ['co-lipid2026', 'co-lipid2018'] },
    { title: 'Coronary artery calcium (CAC)', body: 'Consider in men ≥ 40 and women ≥ 45 at borderline or intermediate risk when the decision is uncertain.\n- CAC 0: deferring a statin and repeating in 3-7 years is reasonable, except in smokers, diabetes or strong family history\n- 1-99 and < 75th percentile: moderate-intensity statin, LDL-C < 100 mg/dL\n- ≥ 100 or ≥ 75th percentile: start therapy, LDL-C < 70 mg/dL\n- 300-999: consider more intensive lowering\n- ≥ 1000: LDL-C < 55 mg/dL', src: ['co-lipid2026', 'co-lipid2018'], updated: 'Updated 2026' },
    { title: 'LDL-C goals (2026)', body: '- Primary prevention, PREVENT < 10%: LDL-C < 100 mg/dL\n- PREVENT ≥ 10%, diabetes with risk factors, CAC ≥ 100: < 70 mg/dL\n- Clinical ASCVD: < 70 mg/dL (optional < 55)\n- Very high-risk ASCVD (≥ 2 major events, or 1 plus ≥ 2 high-risk conditions), CKD with ASCVD, CAC ≥ 1000: < 55 mg/dL\n- Non-HDL-C goal = LDL-C goal + 30 mg/dL; apoB < 90, < 70 or < 55 mg/dL in parallel', src: ['co-lipid2026'], updated: 'Updated 2026', varies: true },
    { title: 'Statin intensity', body: '- High (≥ 50% LDL-C lowering): atorvastatin 40-80 mg, rosuvastatin 20-40 mg\n- Moderate (30-49%): atorvastatin 10-20, rosuvastatin 5-10, simvastatin 20-40, pravastatin 40-80, lovastatin 40-80, fluvastatin XL 80, pitavastatin 1-4 mg\n- Low (< 30%): simvastatin 10, pravastatin 10-20, lovastatin 20, fluvastatin 20-40 mg\nSimvastatin 80 mg is not recommended (myopathy).', src: ['co-lipid2018'] },
    { title: 'Nonstatin drugs', body: '- Ezetimibe 10 mg: LDL-C about 23% lower on top of simvastatin (53.7 vs 69.5 mg/dL); IMPROVE-IT HR 0.936\n- Evolocumab or alirocumab (PCSK9 antibodies): about 59% lower; FOURIER HR 0.85\n- Inclisiran (siRNA, SC at 0, 3 months, then every 6 months): about 50% lower\n- Bempedoic acid 180 mg: 21 points lower than placebo in statin intolerance; CLEAR Outcomes MACE HR 0.87; gout 3.1 vs 2.1%\n2026: ezetimibe is no longer required before a PCSK9 antibody.', src: ['co-improveit', 'co-fourier', 'co-orion', 'co-clearout', 'co-lipid2026'], updated: 'Updated 2026' },
    { title: 'Lipoprotein(a)', body: 'Measure Lp(a) once in every adult (2026). It is mostly genetically determined, so one value generally suffices. ≥ 50 mg/dL (≥ 125 nmol/L) carries about 1.4-fold, ≥ 100 mg/dL about 2-fold ASCVD risk. No approved drug targets it; high Lp(a) argues for lower LDL-C goals and tighter control of other risk factors.', src: ['co-lipid2026', 'co-lipid2018'], updated: 'Updated 2026' },
    { title: 'Severe hypercholesterolemia and FH', body: '- LDL-C ≥ 190 mg/dL without a secondary cause: genetic testing recommended (consider at 160-189)\n- Do not use PREVENT or other calculators in FH: risk is 2-4 times higher than predicted\n- Heterozygous FH affects about 1 in 250 children; homozygous FH needs combination therapy from diagnosis\n- Rule out secondary causes first: hypothyroidism, nephrotic syndrome, cholestasis, drugs', src: ['co-lipid2026'] },
    { title: 'Dutch Lipid Clinic Network criteria', body: 'Use the highest score in each group:\n- Family history: first-degree relative with premature CHD or LDL-C > 95th percentile 1; relative with xanthoma or arcus, or child < 18 y with LDL-C > 95th percentile 2\n- Personal history: premature CHD 2; premature cerebral or peripheral disease 1\n- Exam: tendon xanthoma 6; corneal arcus < 45 y 4\n- LDL-C: > 325 mg/dL 8; 251-325 5; 191-250 3; 155-190 1\n- Causal variant (LDLR, APOB, PCSK9) 8\nDefinite > 8, probable 6-8, possible 3-5, unlikely < 3.', src: ['co-dlcn'] },
    { title: 'Children and screening', body: '- Universal lipid screening once at 9-11 years; as early as 2 years with a first- or second-degree relative with premature ASCVD, severe hypercholesterolemia or FH\n- Adults: lipid panel at least every 5 years from age 19\n- Children with LDL-C ≥ 160 mg/dL, especially with risk enhancers: consider early statin therapy\n- Children with FH started on statins in adolescence: 99% free of CVD at age 39 vs 74% of their affected parents (20-year follow-up)', src: ['co-lipid2026'], updated: 'Updated 2026', varies: true },
    { title: 'Monitoring and statin intolerance', body: '- Lipid panel 4-12 weeks after starting or changing therapy, then every 6-12 months\n- Statin-associated muscle symptoms: 1-5% in randomized trials vs 5-20% in observational reports; rechallenge with another statin or lower dose before labeling intolerance\n- Truly statin-intolerant patients: bempedoic acid has outcome evidence', src: ['co-lipid2026', 'co-lipid2018', 'co-clearout'] },
    { title: 'Aspirin for primary prevention', body: 'USPSTF 2022: adults 40-59 y with 10-year CVD risk ≥ 10%: an individual decision (grade C), most benefit when bleeding risk is low; adults ≥ 60 y: do not start aspirin for primary prevention (grade D). Aspirin remains standard after an ASCVD event.', src: ['co-uspstf'] },
    { title: 'Triglycerides', body: 'Persistent triglycerides ≥ 175 mg/dL nonfasting or ≥ 150 mg/dL fasting are a risk enhancer. With triglycerides 150-499 mg/dL, follow non-HDL-C and apoB, which capture triglyceride-rich remnant particles that LDL-C misses.', src: ['co-lipid2026'] },
  ],
  traps: [
    'Applying the old 7.5% Pooled Cohort threshold to a PREVENT number: PREVENT gives lower absolute risks, so the 2026 cut-points are 3%, 5% and 10%.',
    'Running a risk calculator on a patient with LDL-C ≥ 190 mg/dL or FH: treat without calculating, and test for FH.',
    'Adding percentages: a 50% statin and a 23% ezetimibe lower LDL-C by about 62% (1 - 0.50 x 0.77), not 73%.',
    'Ordering CAC to decide on a statin in a smoker or a person with diabetes: a score of 0 does not remove their risk.',
    'Repeating Lp(a) yearly: one measurement suffices for life.',
    'Starting aspirin for primary prevention in a healthy 65-year-old: USPSTF advises against starting at ≥ 60 years.',
    'Waiting until adulthood to look for FH in a child whose parent had an MI at 42: screening can begin at age 2.',
  ],
};

/* ═══════════════════════════════ Questions */

const questions: Question[] = [
  // chest pain: answers 2,0,3,1,4,2,1,3,0,2
  { id: 'chest-pain-1', topic: 'chest-pain', stem: 'A 58-year-old man arrives 5 hours after 40 minutes of central chest pressure that has resolved. ECG is normal. hs-cTnT (Elecsys) at presentation is 4 ng/L. What does the ESC 0/1 h algorithm allow?', choices: ['Observe and repeat hs-cTnT at 3 hours', 'Rule-in and start heparin', 'Rule-out on the single sample', 'Admit for stress testing before any decision', 'Repeat hs-cTnT at 1 hour before deciding'], answer: 2, why: 'A 0 h hs-cTnT below 5 ng/L rules out NSTEMI on one sample when pain began more than 3 hours earlier, as here. A 1 h repeat is needed only when onset was within 3 hours or the value is above the very-low cut-off; observation and rule-in need higher values or a change.', src: ['co-esc-cutoffs', 'co-esc2023'] },
  { id: 'chest-pain-2', topic: 'chest-pain', stem: 'A 66-year-old woman with chest pain has hs-cTnI (Architect) of 9 ng/L at 0 h and 17 ng/L at 1 h. Which is the correct ESC category?', choices: ['Rule-in, because the 1 h change is at least 6 ng/L', 'Observe, because neither value exceeds 64 ng/L', 'Rule-out, because both values are below the 99th percentile', 'Observe, because she is a woman', 'Rule-out, because the 0 h value is below 12 ng/L'], answer: 0, why: 'For Architect the rule-in delta at 1 h is 6 ng/L; a change of 8 ng/L meets it even though both values are below the high cut-off of 64 ng/L. The 12 ng/L figure is the Elecsys low cut-off, not Architect, and values under the 99th percentile can still rule in by their change.', src: ['co-esc-cutoffs'] },
  { id: 'chest-pain-3', topic: 'chest-pain', stem: 'A 74-year-old woman with sepsis and atrial fibrillation at 160/min has hs-cTn rising from 40 to 95 ng/L, with ST depression that resolves when the rate is controlled. Coronary angiography 1 year ago was normal. How is this best classified under the 2026 Fifth Universal Definition?', choices: ['Primary MI', 'Chronic myocardial injury', 'Procedure-related MI', 'Secondary MI', 'Acute myocardial injury without infarction'], answer: 3, why: 'A rising troponin with ischemic ECG change caused by a supply-demand mismatch from another acute illness is secondary MI (former type 2). Primary MI needs an acute coronary pathology; chronic injury has stable values; pure acute injury lacks ischemic evidence.', src: ['co-udmi5', 'co-udmi4'] },
  { id: 'chest-pain-4', topic: 'chest-pain', stem: 'Under the Fourth Universal Definition, which troponin threshold defines a PCI-related (type 4a) MI in a patient with a normal baseline value, given new ischemic evidence?', choices: ['Any rise above the 99th percentile within 24 h', 'More than 5 times the 99th percentile URL within 48 h', 'More than 3 times the 99th percentile URL within 72 h', 'More than 10 times the 99th percentile URL within 48 h'], answer: 1, why: 'Type 4a requires cTn above 5 times the URL within 48 h of PCI plus new ischemic evidence. Ten times the URL is the CABG-related (type 5) threshold; the other choices are not criteria. The 2026 definition replaces these multiples with a complication-based procedure-related category.', src: ['co-udmi4'] },
  { id: 'chest-pain-5', topic: 'chest-pain', stem: 'A 52-year-old man has moderately suspicious chest pain, a normal ECG, treated hypertension and current smoking, and a normal troponin. What is his HEART score and 6-week MACE in the validation study?', choices: ['2 points, about 1%', '4 points, about 16.6%', '5 points, about 16.6%', '3 points, about 2.5%', '3 points, about 1.7%'], answer: 4, why: 'History 1, ECG 0, age 45-64 gives 1, two risk factors give 1, troponin 0: total 3. Scores 0-3 had 1.7% MACE at 6 weeks in the 2440-patient validation (2.5% was the derivation rate). A score of 4 would move him to the 16.6% band.', src: ['co-six2008', 'co-backus2013'] },
  { id: 'chest-pain-6', topic: 'chest-pain', stem: 'A 45-year-old woman presents 1 hour after onset of chest pain. hs-cTnT (Elecsys) at 0 h is 3 ng/L. What is the next step?', choices: ['Discharge, since the value is below 5 ng/L', 'Start fondaparinux and admit', 'Repeat hs-cTnT at 1 hour', 'Order a CT coronary angiogram now', 'Repeat hs-cTnT at 6 hours'], answer: 2, why: 'The single-sample very-low rule-out applies only when symptoms began more than 3 hours earlier; at 1 hour troponin may not have risen. The 0/1 h algorithm continues with a 1 h sample. Discharge now is unsafe, and anticoagulation or imaging is premature without an abnormal value.', src: ['co-esc2023', 'co-ecdp2022'] },
  { id: 'chest-pain-7', topic: 'chest-pain', stem: 'A 50-year-old man with no known coronary disease is in the intermediate-risk group after serial hs-cTn are normal; his ECG is nonspecific. Which test does the ACC chest pain pathway prefer?', choices: ['Exercise ECG without imaging', 'Coronary CT angiography', 'Invasive coronary angiography', 'Stand-alone coronary calcium score', 'No test; discharge'], answer: 1, why: 'For intermediate-risk patients without known CAD, coronary CT angiography is the preferred noninvasive test. Stand-alone calcium scoring cannot assess stenosis; invasive angiography is reserved for high-risk findings; intermediate risk is a reason to test rather than discharge without one.', src: ['co-ecdp2022'] },
  { id: 'chest-pain-8', topic: 'chest-pain', stem: 'Which term does the 2021 AHA/ACC chest pain guideline recommend against?', choices: ['Cardiac chest pain', 'Possible cardiac chest pain', 'Noncardiac chest pain', 'Atypical chest pain'], answer: 3, why: 'The guideline discourages "atypical", which is misread as benign and under-calls ischemia in women and older adults. It recommends cardiac, possible cardiac and noncardiac, which describe the suspected cause.', src: ['co-cp2021', 'co-ecdp2022'] },
  { id: 'chest-pain-9', topic: 'chest-pain', stem: 'A 70-year-old on hemodialysis has hs-cTnT of 48 ng/L at 0 h and 49 ng/L at 1 h, with 2 hours of chest pain and a normal ECG. What is the correct interpretation?', choices: ['Observe zone: elevated but stable values; repeat at 3 h and consider chronic injury', 'Rule-in NSTEMI, because 48 ng/L exceeds the 99th percentile', 'Rule-out, because the 1 h change is under 3 ng/L', 'Type 2 MI, because of kidney failure'], answer: 0, why: 'The 0 h value is below 52 ng/L and the change (1 ng/L) is below 5 ng/L, so neither rule-in criterion is met; the 0 h value is far above 12 ng/L, so rule-out fails. A stable elevation suggests chronic injury, but the observe zone needs a later sample and clinical judgment.', src: ['co-esc-cutoffs', 'co-udmi4'] },
  { id: 'chest-pain-10', topic: 'chest-pain', stem: 'A 41-year-old man has tearing chest pain radiating to the back, a BP of 168/90 mmHg in the right arm and 128/70 mmHg in the left, and a mildly raised troponin. ECG shows nonspecific ST changes. What is the next step?', choices: ['Ticagrelor 180 mg and heparin', 'Repeat troponin at 1 hour', 'CT angiography of the aorta', 'Urgent coronary angiography', 'Exercise stress test'], answer: 2, why: 'Tearing pain with an arm BP difference points to acute aortic syndrome, which can raise troponin and mimic ACS. Antithrombotics could be lethal, and coronary pathways delay the diagnosis; CT aortography is the test.', src: ['co-cp2021'] },

  // ACS: answers 1,3,0,2,4,1,2,0,3,1
  { id: 'acs-1', topic: 'acs', stem: 'A 60-year-old with an anterior STEMI presents to a hospital without PCI. The nearest PCI center is 150 minutes away by the fastest transport, and there are no contraindications to fibrinolysis. Symptoms began 2 hours ago. What is the best strategy?', choices: ['Transfer for primary PCI regardless of the delay', 'Fibrinolysis within 30 minutes, then transfer to a PCI center', 'Heparin alone and transfer for elective angiography', 'Fibrinolysis, then keep the patient locally if the pain and ST elevation resolve', 'Wait for troponin before deciding'], answer: 1, why: 'When first-medical-contact-to-device cannot be within 120 minutes, give fibrinolysis promptly and transfer everyone (pharmaco-invasive strategy) for angiography at 2-24 h, or rescue PCI if lysis fails. Keeping the patient locally abandons routine angiography; waiting for troponin wastes myocardium.', src: ['co-esc2023', 'co-acs2025'] },
  { id: 'acs-2', topic: 'acs', stem: 'A 79-year-old man (68 kg) with a prior TIA has NSTEMI and is going to PCI. He has no bleeding history and no indication for anticoagulation. Which P2Y12 inhibitor fits best?', choices: ['Prasugrel 60 mg, then 10 mg daily', 'Prasugrel 60 mg, then 5 mg daily', 'No P2Y12 inhibitor until after CABG is excluded', 'Ticagrelor 180 mg, then 90 mg twice daily'], answer: 3, why: 'Prasugrel is contraindicated after any stroke or TIA and generally not recommended at 75 years or older, at any dose. Ticagrelor is preferred over clopidogrel with PCI and has no TIA contraindication (only prior intracranial hemorrhage).', src: ['co-prasugrel', 'co-ticagrelor', 'co-acs2025-ttk'] },
  { id: 'acs-3', topic: 'acs', stem: 'A 64-year-old woman tolerated aspirin plus ticagrelor for 6 weeks after PCI for NSTEMI and has had a minor GI bleed. Which change has a Class 1 recommendation in the 2025 ACC/AHA guideline?', choices: ['Stop aspirin and continue ticagrelor alone', 'Stop ticagrelor and continue aspirin alone', 'Switch ticagrelor to prasugrel', 'Stop both antiplatelet drugs for 3 months to let the bleed heal'], answer: 0, why: 'Switching to ticagrelor monotherapy at 1 month or later after PCI in patients tolerating ticagrelor DAPT is Class 1 for bleeding reduction. Aspirin alone loses the potent P2Y12 effect; prasugrel adds bleeding; stopping both risks stent thrombosis.', src: ['co-acs2025-ttk', 'co-acs2025-glance'] },
  { id: 'acs-4', topic: 'acs', stem: 'An 81-year-old woman (55 kg, creatinine 1.0 mg/dL) with STEMI receives fibrinolysis. Which enoxaparin regimen matches the label?', choices: ['30 mg IV bolus, then 1 mg/kg SC every 12 h', '1 mg/kg SC once daily with no bolus', 'No IV bolus, 0.75 mg/kg SC every 12 h (max 75 mg for the first two doses)', '30 mg IV bolus, then 0.75 mg/kg SC every 12 h', 'Enoxaparin is contraindicated after age 80'], answer: 2, why: 'In STEMI at 75 years or older the label omits the IV bolus and uses 0.75 mg/kg every 12 h, capped at 75 mg for the first two doses. Her Cockcroft-Gault clearance is about 38 mL/min, so once-daily dosing (CrCl below 30) does not apply.', src: ['co-enox'] },
  { id: 'acs-5', topic: 'acs', stem: 'Four days after an inferior STEMI treated late, a 68-year-old develops sudden pulmonary edema and hypotension. There is no loud murmur. What is the most likely cause?', choices: ['Ventricular septal rupture', 'Left ventricular true aneurysm', 'Recurrent MI in the same territory from stent thrombosis', 'Dressler syndrome', 'Posteromedial papillary muscle rupture'], answer: 4, why: 'The posteromedial papillary muscle has a single blood supply and ruptures after inferior or lateral MI, typically on days 3-5; torrential MR may produce little murmur because pressures equalize. Septal rupture usually gives a loud pansystolic murmur; aneurysm and Dressler syndrome come later.', src: ['co-mech2021'] },
  { id: 'acs-6', topic: 'acs', stem: 'A 55-year-old has NSTEMI with ongoing chest pain despite nitrates, BP 85/50 mmHg and new pulmonary crackles. When should angiography be done?', choices: ['Within 72 hours', 'Immediately (within 2 hours)', 'Within 24 hours', 'After a stress test', 'Before discharge, electively, after medical stabilization'], answer: 1, why: 'Hemodynamic instability, refractory pain and acute heart failure are very-high-risk features that call for an immediate invasive strategy. Within 24 h is for high-risk features without instability, and later or stress-guided strategies are for lower risk.', src: ['co-esc2023'] },
  { id: 'acs-7', topic: 'acs', stem: 'A 62-year-old man is on atorvastatin 80 mg 6 weeks after NSTEMI. His LDL-C is 82 mg/dL. What does the 2025 ACC/AHA guideline recommend?', choices: ['Continue the statin and recheck in 1 year', 'Switch to rosuvastatin 40 mg', 'Add a nonstatin agent such as ezetimibe', 'Add icosapent ethyl', 'Halve the statin to reduce side effects'], answer: 2, why: 'On maximally tolerated statin with LDL-C at or above 70 mg/dL, adding a nonstatin (ezetimibe, a PCSK9 antibody, inclisiran or bempedoic acid) is Class 1. Switching between high-intensity statins adds little; icosapent ethyl targets triglycerides, not LDL-C.', src: ['co-acs2025-ttk', 'co-acs2025-glance'] },
  { id: 'acs-8', topic: 'acs', stem: 'A 57-year-old had an uncomplicated NSTEMI treated with PCI. LVEF is 60%, without arrhythmia or angina. What do trials published 2024-2026 show about long-term beta-blocker therapy for patients like him?', choices: ['No reduction in death, reinfarction or heart failure at preserved EF', 'A 25% reduction in all-cause death', 'Harm in men but benefit in women', 'Benefit only with carvedilol'], answer: 0, why: 'REDUCE-AMI (HR 0.96), REBOOT (HR 1.04) and a 5-trial individual-patient meta-analysis (HR 0.97) found no benefit with normal LVEF. A REBOOT sex analysis suggested harm in women, the reverse of choice 3, and no trial compared agents.', src: ['co-reduce', 'co-reboot', 'co-bb-ipd'] },
  { id: 'acs-9', topic: 'acs', stem: 'A 70-year-old with inferior STEMI has BP 82/50 mmHg, clear lungs, raised JVP and ST elevation in V4R. Which initial step is most appropriate while preparing for PCI?', choices: ['Sublingual nitroglycerin', 'IV furosemide', 'IV morphine', 'A cautious IV fluid bolus', 'IV metoprolol to lower myocardial oxygen demand'], answer: 3, why: 'Right ventricular infarction is preload-dependent: give cautious fluid and reperfuse. Nitrates, diuretics and morphine reduce preload and can cause collapse; a beta-blocker is contraindicated with hypotension.', src: ['co-mech2021'] },
  { id: 'acs-10', topic: 'acs', stem: 'A 66-year-old with STEMI and new atrial fibrillation (CHA2DS2-VASc 4) undergoes PCI. Which antithrombotic plan follows the 2025 guideline?', choices: ['Triple therapy with aspirin, prasugrel and apixaban for 12 months', 'Apixaban plus clopidogrel, stopping aspirin 1-4 weeks after PCI', 'Aspirin plus ticagrelor without anticoagulation', 'Apixaban alone from day 1'], answer: 1, why: 'With a long-term anticoagulant indication, stop aspirin 1-4 weeks after PCI and continue the anticoagulant with a P2Y12 inhibitor, preferably clopidogrel. Prolonged triple therapy and prasugrel increase bleeding; omitting the anticoagulant leaves stroke risk untreated; anticoagulant alone leaves the stent unprotected.', src: ['co-acs2025-ttk', 'co-acs2025-glance'] },

  // prevention: answers 3,1,0,2,4,0,3,1,2,4
  { id: 'prevention-1', topic: 'prevention', stem: 'A 52-year-old woman has a 10-year PREVENT-ASCVD risk of 6.2%, LDL-C 142 mg/dL and no diabetes. How does the 2026 ACC/AHA guideline classify her?', choices: ['Low risk; lifestyle only', 'Borderline risk; statin only with enhancers', 'High risk; high-intensity statin', 'Intermediate risk; statin recommended, LDL-C goal < 100 mg/dL', 'Not eligible, because PREVENT starts at age 55'], answer: 3, why: 'PREVENT-ASCVD 5 to < 10% is intermediate risk, where a moderate- to high-intensity statin is recommended with an LDL-C goal below 100 mg/dL. Borderline is 3 to < 5% and high is 10% or more; PREVENT covers ages 30-79.', src: ['co-lipid2026'] },
  { id: 'prevention-2', topic: 'prevention', stem: 'A 48-year-old nonsmoker without diabetes at intermediate risk is unsure about a statin. CAC score is 0. Which approach is reasonable?', choices: ['High-intensity statin, because CAC does not change the decision', 'Defer the statin and repeat assessment in 3-7 years', 'Start ezetimibe instead of a statin', 'Repeat the CAC scan in 1 year', 'Order invasive angiography'], answer: 1, why: 'A CAC of 0 in a nonsmoker without diabetes or strong family history makes deferring the statin with reassessment in 3-7 years reasonable. Repeating within a year adds radiation with little change expected; ezetimibe alone is not a substitute for a statin decision.', src: ['co-lipid2026', 'co-lipid2018'] },
  { id: 'prevention-3', topic: 'prevention', stem: 'An untreated LDL-C is 180 mg/dL. Using typical effects, what LDL-C would you expect after a high-intensity statin plus ezetimibe?', choices: ['About 69 mg/dL', 'About 49 mg/dL', 'About 90 mg/dL', 'About 108 mg/dL'], answer: 0, why: 'Effects multiply: 180 x 0.50 = 90 mg/dL on a high-intensity statin, then x 0.77 for ezetimibe = about 69 mg/dL. Adding the percentages (50% + 23% = 73%) would wrongly predict about 49 mg/dL.', src: ['co-lipid2018', 'co-improveit'] },
  { id: 'prevention-4', topic: 'prevention', stem: 'A 34-year-old man has LDL-C 268 mg/dL, Achilles tendon xanthomas and a father with MI at 50. No genetic test has been done. What is his Dutch Lipid Clinic Network category?', choices: ['Possible FH', 'Probable FH (xanthoma alone qualifies)', 'Definite FH', 'Unlikely FH'], answer: 2, why: 'Tendon xanthoma 6 + LDL-C 251-325 mg/dL 5 + first-degree relative with premature CHD 1 = 12 points, above 8: definite FH. The xanthoma alone puts him at probable FH, and the LDL-C carries him over the line.', src: ['co-dlcn'] },
  { id: 'prevention-5', topic: 'prevention', stem: 'A 40-year-old woman has LDL-C 205 mg/dL with normal TSH, glucose, liver tests and urine protein. Which step does the 2026 guideline recommend?', choices: ['Calculate PREVENT risk to decide on a statin', 'Repeat the lipid panel in 5 years', 'Start a low-intensity statin', 'Measure apoB and treat only if above 130 mg/dL', 'Maximally tolerated statin and genetic testing for FH'], answer: 4, why: 'LDL-C of 190 mg/dL or more without a secondary cause calls for a maximally tolerated statin without a risk calculation, and genetic testing for FH is recommended. PREVENT underestimates risk in FH; delay and low intensity under-treat.', src: ['co-lipid2026', 'co-lipid2018'] },
  { id: 'prevention-6', topic: 'prevention', stem: 'How often should lipoprotein(a) be measured in adults under the 2026 guideline?', choices: ['Once in a lifetime', 'Every 5 years with the lipid panel', 'Yearly after age 40', 'Only when LDL-C exceeds 190 mg/dL'], answer: 0, why: 'Lp(a) is mostly genetically determined, so one measurement is generally enough; the 2026 guideline recommends measuring it at least once in all adults. Repeating it or limiting it to severe hypercholesterolemia misses the many people with high Lp(a) and normal LDL-C.', src: ['co-lipid2026'] },
  { id: 'prevention-7', topic: 'prevention', stem: 'A healthy 66-year-old man with a 10-year CVD risk of 12% and no bleeding history asks about daily aspirin to prevent a first heart attack. What does USPSTF 2022 advise?', choices: ['Start 81 mg daily', 'Start 325 mg daily', 'Start if LDL-C is above 100 mg/dL', 'Do not start aspirin for primary prevention', 'Start only if the CAC score is above 100 Agatston units'], answer: 3, why: 'USPSTF recommends against initiating low-dose aspirin for primary prevention at 60 years or older (grade D) because bleeding offsets benefit. The individual-decision grade C applies only to ages 40-59 with risk of 10% or more.', src: ['co-uspstf'] },
  { id: 'prevention-8', topic: 'prevention', stem: 'Which statement about the PREVENT equations is correct?', choices: ['They include race and require age 40-75 years', 'They include eGFR and omit race, for ages 30-79 years', 'They predict ASCVD only, not heart failure', 'They are validated for use in familial hypercholesterolemia'], answer: 1, why: 'PREVENT adds kidney function (eGFR), removes race, covers ages 30-79 and predicts total CVD, ASCVD and HF. The 2026 guideline says not to use PREVENT in FH, where risk is 2-4 times higher than predicted.', src: ['co-prevent', 'co-lipid2026'] },
  { id: 'prevention-9', topic: 'prevention', stem: 'A 12-year-old girl was never screened. Her mother had a stent at 44 years and an LDL-C of 240 mg/dL. When should the girl have had her first lipid screen according to the 2026 guideline?', choices: ['At 9-11 years only', 'At 17-21 years', 'As early as 2 years of age', 'At 19 years, with adults', 'Only if she develops xanthomas'], answer: 2, why: 'With a first-degree relative with premature ASCVD or severe hypercholesterolemia, screening may start at age 2; universal screening at 9-11 years is for everyone else. Waiting for adult screening or xanthomas delays treatment that prevents events in FH.', src: ['co-lipid2026'] },
  { id: 'prevention-10', topic: 'prevention', stem: 'A 59-year-old with prior MI and statin-associated myopathy on two statins has LDL-C 128 mg/dL on ezetimibe. Which agent has cardiovascular outcome data specifically in statin-intolerant patients?', choices: ['Niacin', 'Fenofibrate', 'Icosapent ethyl', 'Cholestyramine', 'Bempedoic acid'], answer: 4, why: 'CLEAR Outcomes enrolled statin-intolerant patients: bempedoic acid 180 mg lowered LDL-C by 21 points and MACE by 13% (HR 0.87), with more gout and gallstones. The other drugs lack outcome trials in statin intolerance; a PCSK9 antibody is another strong option here.', src: ['co-clearout'] },
];

/* ═══════════════════════════════ Flashcards */

const fc = (topic: string, items: [string, string][]): Flashcard[] => items.map(([front, back], i) => ({ id: `fc-${topic}-${i + 1}`, topic, front, back }));

const flashcards: Flashcard[] = [
  ...fc('chest-pain', [
    ['Myocardial injury', 'Any cardiac troponin value above the 99th percentile upper reference limit; acute if it rises or falls, chronic if stable.'],
    ['Myocardial infarction (Universal Definition)', 'Acute myocardial injury (rise and/or fall of cTn, at least one value > 99th percentile) plus clinical evidence of ischemia.'],
    ['99th percentile URL', 'The troponin value that 99% of a healthy reference population falls below; assay-specific and ideally sex-specific.'],
    ['ESC 0/1 h rule-in, Elecsys hs-cTnT', '0 h ≥ 52 ng/L or 0-1 h change ≥ 5 ng/L.'],
    ['ESC 0/1 h rule-out, Elecsys hs-cTnT', '0 h < 5 ng/L if pain began > 3 h earlier, or 0 h < 12 ng/L with 0-1 h change < 3 ng/L.'],
    ['ESC 0/1 h cut-offs, Architect hs-cTnI', 'Very low < 4; low < 5 with change < 2; rule-in ≥ 64 or change ≥ 6 ng/L.'],
    ['Single-sample rule-out condition', 'Chest pain onset more than 3 hours before the sample.'],
    ['HEART score components', 'History, ECG, Age, Risk factors, Troponin; 0-2 points each, total 0-10.'],
    ['HEART 0-3 / 4-6 / 7-10 MACE (validation)', '1.7% / 16.6% / 50.1% at 6 weeks.'],
    ['EDACS low-risk threshold', 'EDACS < 16 points, with no new ischemia on ECG and negative troponins at 0 and 2 h.'],
    ['Type 2 MI (Fourth UDMI) = in 2026?', 'Secondary MI: supply-demand imbalance from another acute condition.'],
    ['MINOCA in 2026', 'Myocardial injury with non-obstructive coronary arteries: a working diagnosis that needs a cause.'],
    ['Preferred test, intermediate risk, no known CAD', 'Coronary CT angiography.'],
    ['Why not "atypical chest pain"?', 'It is misread as benign; use cardiac, possible cardiac or noncardiac.'],
  ]),
  ...fc('acs', [
    ['FMC-to-device goal', '≤ 90 min at a PCI-capable center; ≤ 120 min when transfer is needed.'],
    ['When to give fibrinolysis in STEMI', 'Primary PCI not achievable within 120 min of first medical contact, symptoms < 12 h, no contraindication; door-to-needle within 30 min.'],
    ['Angiography after successful fibrinolysis', 'Routinely 2-24 h later (pharmaco-invasive strategy); rescue PCI at once if lysis fails.'],
    ['Ticagrelor dosing in ACS', '180 mg load; 90 mg twice daily for 1 year; 60 mg twice daily after. Aspirin ≤ 100 mg/day.'],
    ['Prasugrel dosing and limits', '60 mg load, 10 mg daily (consider 5 mg if < 60 kg); contraindicated after stroke or TIA; generally not at ≥ 75 y.'],
    ['Class 1 bleeding-reduction strategy after PCI (2025)', 'Ticagrelor monotherapy after ≥ 1 month of ticagrelor-based DAPT.'],
    ['ACS plus oral anticoagulant', 'Stop aspirin 1-4 weeks after PCI; continue OAC + P2Y12 inhibitor, preferably clopidogrel.'],
    ['Enoxaparin STEMI ≥ 75 y', 'No IV bolus; 0.75 mg/kg SC every 12 h, max 75 mg for the first 2 doses.'],
    ['Bivalirudin PCI dose', '0.75 mg/kg IV bolus + 1.75 mg/kg/h; 1 mg/kg/h if CrCl < 30 mL/min.'],
    ['Very-high-risk NSTE-ACS', 'Shock or instability, refractory pain, life-threatening arrhythmia, mechanical complication, acute HF: immediate angiography.'],
    ['LDL-C trigger to add a nonstatin after ACS (2025)', '≥ 70 mg/dL on maximally tolerated statin (Class 1); intensification reasonable at 55-69 mg/dL.'],
    ['Ventricular septal rupture clues', 'Days 3-5, anterior MI, new harsh pansystolic murmur at the lower left sternal edge, O2 step-up RA to PA.'],
    ['Papillary muscle rupture clues', 'Days 3-5, inferior or lateral MI (posteromedial muscle), flash pulmonary edema, murmur may be soft or absent.'],
    ['Killip classes', 'I no HF; II rales or S3; III pulmonary edema; IV cardiogenic shock.'],
    ['CLEAR SYNERGY result', 'Colchicine after MI did not reduce CV death, MI, stroke or revascularization (HR 0.99).'],
  ]),
  ...fc('prevention', [
    ['PREVENT age range and outcomes', 'Ages 30-79; 10- and 30-year total CVD, ASCVD and heart failure.'],
    ['2026 risk categories (10-y PREVENT-ASCVD)', 'Low < 3%, borderline 3 to < 5%, intermediate 5 to < 10%, high ≥ 10%.'],
    ['High-intensity statin', '≥ 50% LDL-C lowering: atorvastatin 40-80 mg or rosuvastatin 20-40 mg.'],
    ['Moderate-intensity statin', '30-49% lowering: e.g. atorvastatin 10-20, rosuvastatin 5-10, simvastatin 20-40 mg.'],
    ['LDL-C goal, clinical ASCVD not very high risk (2026)', '< 70 mg/dL (optional < 55); non-HDL-C < 100 mg/dL.'],
    ['LDL-C goal, very high-risk ASCVD (2026)', '< 55 mg/dL; non-HDL-C < 85 mg/dL.'],
    ['Non-HDL-C goal rule', 'LDL-C goal + 30 mg/dL.'],
    ['CAC 0 in a nonsmoker without diabetes', 'Deferring a statin and reassessing in 3-7 years is reasonable.'],
    ['CAC ≥ 100 or ≥ 75th percentile', 'Start lipid-lowering therapy; LDL-C goal < 70 mg/dL.'],
    ['Lp(a) risk-enhancing level', '≥ 50 mg/dL or ≥ 125 nmol/L; measure once in every adult.'],
    ['Expected extra LDL-C lowering: ezetimibe / PCSK9 antibody / inclisiran / bempedoic acid', 'About 23% / 59% / 50% / 21%.'],
    ['Dutch Lipid Clinic Network: definite FH', 'More than 8 points (probable 6-8, possible 3-5).'],
    ['Pediatric lipid screening (2026)', 'Universal once at 9-11 years; from age 2 with family history of premature ASCVD or FH.'],
    ['USPSTF aspirin, age ≥ 60', 'Do not start for primary prevention (grade D).'],
  ]),
];

/* ═══════════════════════════════ Cases (synthetic patients) */

const cases: CaseFile[] = [
  {
    id: 'case-chest-pain-1', topic: 'chest-pain', title: 'Pressure at the gym', setting: 'Emergency department, adult',
    steps: [
      {
        prompt: 'A 57-year-old man had 30 minutes of central chest pressure on the treadmill 2 hours ago; it has eased. He has treated hypertension and quit smoking 5 years ago. What comes first?',
        data: [{ label: 'BP', value: '148/88 mmHg' }, { label: 'HR', value: '84/min' }, { label: 'SpO2', value: '97% on room air' }],
        choices: [
          { text: '12-lead ECG within 10 minutes', correct: true, feedback: 'Right. The ECG decides between the STEMI pathway and the troponin pathway and must be read within 10 minutes of arrival.' },
          { text: 'Oxygen by mask at 4 L/min', feedback: 'SpO2 is 97%; oxygen is for SaO2 below 90%.' },
          { text: 'CT coronary angiography', feedback: 'Imaging comes after ACS is excluded and only for the right risk group.' },
          { text: 'Single troponin, then discharge if normal', feedback: 'Pain began only 2 hours ago, so a single low value cannot rule out MI.' },
        ],
      },
      {
        prompt: 'ECG shows sinus rhythm without ST deviation. hs-cTnT (Elecsys) at 0 h is 9 ng/L. What next?',
        data: [{ label: 'hs-cTnT 0 h', value: '9 ng/L' }],
        choices: [
          { text: 'Rule-out now: 9 ng/L is below the 99th percentile', feedback: 'The single-sample rule-out needs < 5 ng/L and onset > 3 h; neither applies.' },
          { text: 'Repeat hs-cTnT at 1 h', correct: true, feedback: 'Right. A 0 h value of 5-11 ng/L needs the 1 h value: rule-out if the change is < 3 ng/L.' },
          { text: 'Load ticagrelor and heparin', feedback: 'Nothing yet meets rule-in criteria.' },
          { text: 'Repeat at 6 h with a conventional assay', feedback: 'With hs-cTn the ESC algorithm decides at 1-2 h; 3-6 h is for conventional assays or the observe zone.' },
        ],
      },
      {
        prompt: 'At 1 h hs-cTnT is 16 ng/L. How does the algorithm classify him?',
        data: [{ label: 'hs-cTnT 1 h', value: '16 ng/L', flag: 'high' }, { label: 'Change', value: '7 ng/L', flag: 'high' }],
        choices: [
          { text: 'Observe: neither value reaches 52 ng/L', feedback: 'A change of 7 ng/L reaches the 5 ng/L rule-in delta, which works even at low absolute values.' },
          { text: 'Rule-in by the 1 h change', correct: true, feedback: 'Right. A 0-1 h change of at least 5 ng/L rules in on Elecsys. Treat as NSTEMI unless another cause explains it.' },
          { text: 'Rule-out: 16 ng/L is near normal', feedback: 'The change matters more than the absolute value here.' },
          { text: 'Chronic myocardial injury', feedback: 'Chronic injury has stable values; this one moved by 7 ng/L in an hour.' },
        ],
      },
      {
        prompt: 'He has no ongoing pain, is hemodynamically stable and has no heart failure. Planned management?',
        choices: [
          { text: 'Invasive strategy during the admission, with antithrombotic therapy', correct: true, feedback: 'Right. NSTEMI makes him at least intermediate risk; the 2025 ACC/AHA guideline calls for an invasive approach in hospital, and ESC would consider angiography within 24 h.' },
          { text: 'Immediate angiography within 2 hours', feedback: 'Immediate angiography is for very high-risk features such as shock or refractory pain.' },
          { text: 'Discharge with outpatient stress test', feedback: 'A confirmed rise rules him in; he needs inpatient care.' },
          { text: 'CT coronary angiography and discharge if clear', feedback: 'CCTA is for intermediate-risk patients after ACS is excluded, not after rule-in.' },
        ],
      },
    ],
    takeaway: 'Low absolute hs-cTn values can still rule in when the 1-hour change crosses the assay-specific delta; the time since onset decides whether one sample is enough.',
    src: ['co-esc2023', 'co-esc-cutoffs', 'co-acs2025-ttk', 'co-ecdp2022'],
  },
  {
    id: 'case-chest-pain-2', topic: 'chest-pain', title: 'A teenager with chest pain after a cold', setting: 'Pediatric emergency department',
    steps: [
      {
        prompt: 'A 16-year-old boy has sharp substernal pain for 1 day, worse lying flat, after a viral illness last week. He has no drug use. Which feature most lowers the chance of ACS?',
        data: [{ label: 'HR', value: '112/min', flag: 'high' }, { label: 'Temp', value: '38.1 °C', flag: 'high' }, { label: 'BP', value: '118/70 mmHg' }],
        choices: [
          { text: 'Pleuritic, positional pain after a viral illness in a teenager', correct: true, feedback: 'Right. Coronary atherothrombosis is very rare at 16; this history points to pericarditis or myocarditis.' },
          { text: 'Heart rate of 112/min with a temperature of 38.1 °C', feedback: 'Tachycardia is nonspecific and occurs with fever, pain or myocarditis.' },
          { text: 'Normal blood pressure', feedback: 'Normal BP does not exclude any cause.' },
          { text: 'Absence of risk factors alone', feedback: 'Absent risk factors help, but the description of the pain carries more weight.' },
        ],
      },
      {
        prompt: 'ECG shows diffuse concave ST elevation with PR depression. hs-cTnI is 820 ng/L and 1100 ng/L 3 h later. How do you label the troponin finding?',
        data: [{ label: 'hs-cTnI 0 h', value: '820 ng/L', flag: 'high' }, { label: 'hs-cTnI 3 h', value: '1100 ng/L', flag: 'high' }],
        choices: [
          { text: 'Primary (type 1) MI, because troponin is rising above the 99th percentile', feedback: 'There is no evidence of acute coronary pathology; diffuse ST elevation with PR depression fits myopericarditis.' },
          { text: 'Chronic myocardial injury', feedback: 'The values rise, so the injury is acute.' },
          { text: 'Acute non-ischemic myocardial injury', correct: true, feedback: 'Right. A rising troponin is acute injury; MI needs evidence of ischemia. Myocarditis causes injury without infarction.' },
          { text: 'Laboratory error to be ignored', feedback: 'A consistent rise is real and needs explanation.' },
        ],
      },
      {
        prompt: 'What is the best next investigation?',
        choices: [
          { text: 'Emergency coronary angiography to exclude a coronary occlusion', feedback: 'Unless there is a coronary territory, wall motion pattern or instability pointing to occlusion, angiography is not first-line in a teenager with this picture.' },
          { text: 'Echocardiogram, then cardiac MRI', correct: true, feedback: 'Right. Echo assesses function and effusion; cardiac MRI characterizes myocarditis.' },
          { text: 'Exercise stress test', feedback: 'Exercise is avoided in suspected myocarditis.' },
          { text: 'Start ticagrelor and heparin', feedback: 'Antithrombotics treat atherothrombosis, not myocarditis, and heparin can worsen a pericardial effusion.' },
        ],
      },
      {
        prompt: 'Which statement about the troponin cut-offs is correct for teaching this patient\'s team?',
        choices: [
          { text: 'Adult ESC 0/1 h algorithms were derived in adults with suspected MI; in teenagers the clinical picture decides', correct: true, feedback: 'Right. The algorithms were built for adults with suspected NSTEMI; they do not diagnose myocarditis.' },
          { text: 'Pediatric troponin is always normal unless there is MI', feedback: 'Myocarditis, contusion, arrhythmia and other causes raise troponin in children.' },
          { text: 'Any troponin above the 99th percentile in a child is MI and needs angiography and antiplatelet therapy', feedback: 'Elevation is myocardial injury; MI requires ischemia.' },
          { text: 'Troponin has no role in pediatric chest pain', feedback: 'Troponin detects injury, which changes management here.' },
        ],
      },
    ],
    takeaway: 'Troponin above the 99th percentile means injury; in a teenager with positional pain after a virus, the usual cause is myocarditis or myopericarditis, investigated with echo and MRI rather than antithrombotics.',
    src: ['co-udmi4', 'co-cp2021'],
  },
  {
    id: 'case-acs-1', topic: 'acs', title: 'STEMI 150 minutes from the cath lab', setting: 'Rural hospital without PCI',
    steps: [
      {
        prompt: 'A 61-year-old woman has 90 minutes of crushing chest pain. ECG shows 3 mm ST elevation in V1-V4. The nearest PCI center is 150 minutes away. No contraindications to fibrinolysis. Strategy?',
        data: [{ label: 'BP', value: '132/80 mmHg' }, { label: 'HR', value: '92/min' }, { label: 'Weight', value: '72 kg' }],
        choices: [
          { text: 'Transfer for primary PCI, since PCI is superior to fibrinolysis', feedback: 'First-medical-contact-to-device would exceed 120 minutes; fibrinolysis is better.' },
          { text: 'Fibrinolysis within 30 minutes, then transfer', correct: true, feedback: 'Right. With PCI not achievable within 120 minutes, lyse now and transfer for angiography.' },
          { text: 'Heparin and observe', feedback: 'STEMI within 12 h needs reperfusion.' },
          { text: 'Wait for troponin', feedback: 'STEMI is an ECG diagnosis; troponin delays reperfusion.' },
        ],
      },
      {
        prompt: 'Which antithrombotic regimen goes with fibrinolysis in this 61-year-old with normal kidney function?',
        choices: [
          { text: 'Aspirin, clopidogrel and enoxaparin 30 mg IV + 1 mg/kg SC', correct: true, feedback: 'Right. Clopidogrel is the P2Y12 inhibitor studied with fibrinolysis; under 75 years enoxaparin starts with a 30 mg IV bolus.' },
          { text: 'Aspirin, prasugrel 60 mg and bivalirudin infusion before transfer', feedback: 'Prasugrel is for PCI once the anatomy is known; bivalirudin is a PCI anticoagulant.' },
          { text: 'Aspirin alone', feedback: 'Fibrinolysis needs a P2Y12 inhibitor and an anticoagulant.' },
          { text: 'Ticagrelor and apixaban', feedback: 'Neither is the regimen studied with fibrinolysis.' },
        ],
      },
      {
        prompt: 'At 90 minutes after lysis her pain persists and ST elevation has fallen by only 20%. What now?',
        data: [{ label: 'ST resolution', value: '20%', flag: 'low' }],
        choices: [
          { text: 'Repeat fibrinolysis', feedback: 'Repeat lysis is not effective; rescue PCI is.' },
          { text: 'Wait for routine angiography at 24 h', feedback: 'Routine angiography at 2-24 h is for successful lysis.' },
          { text: 'Emergency transfer for rescue PCI', correct: true, feedback: 'Right. Failed fibrinolysis calls for rescue PCI as soon as possible.' },
          { text: 'Start IV metoprolol and observe', feedback: 'This does not reopen the artery.' },
        ],
      },
      {
        prompt: 'After PCI of the LAD, LVEF is 50%, LDL-C 118 mg/dL untreated. Which discharge plan fits the 2025 guideline?',
        choices: [
          { text: 'High-intensity statin, DAPT ≥ 12 months, cardiac rehab, lipid panel in 4-8 weeks', correct: true, feedback: 'Right. Add a nonstatin if LDL-C remains ≥ 70 mg/dL on the statin.' },
          { text: 'Moderate-intensity statin and aspirin alone', feedback: 'ACS needs high-intensity statin and DAPT.' },
          { text: 'Colchicine 0.5 mg daily instead of a statin, given the inflammation after MI', feedback: 'Colchicine is at most 2b and never replaces LDL lowering.' },
          { text: 'DAPT for 1 month, then stop all antiplatelets', feedback: 'Even with shortened DAPT, single antiplatelet therapy continues.' },
        ],
      },
    ],
    takeaway: 'If first-medical-contact-to-device cannot be within 120 minutes, lyse within 30 minutes and transfer everyone; failed lysis means rescue PCI.',
    src: ['co-esc2023', 'co-gc-acs', 'co-enox', 'co-acs2025-ttk'],
  },
  {
    id: 'case-acs-2', topic: 'acs', title: 'NSTEMI, atrial fibrillation and day 4', setting: 'Coronary care unit',
    steps: [
      {
        prompt: 'A 77-year-old man (64 kg) with atrial fibrillation on apixaban and a TIA 2 years ago has NSTEMI. He is stable, pain-free, Killip I. GRACE score 152. Timing of angiography (ESC)?',
        data: [{ label: 'GRACE', value: '152', flag: 'high' }, { label: 'hs-cTnI', value: 'Rule-in' }],
        choices: [
          { text: 'Immediate, within 2 h', feedback: 'He has no very-high-risk feature.' },
          { text: 'Within 24 h', correct: true, feedback: 'Right. NSTEMI and GRACE above 140 are high-risk features: early invasive within 24 h should be considered (ESC); the 2025 ACC/AHA guideline asks for invasive care during the admission.' },
          { text: 'Only if a stress test is positive', feedback: 'A selective strategy is for low-risk patients.' },
          { text: 'No angiography at his age', feedback: 'Age alone does not exclude an invasive strategy.' },
        ],
      },
      {
        prompt: 'He has PCI to the circumflex. Which antithrombotic plan fits?',
        choices: [
          { text: 'Aspirin + prasugrel + apixaban (triple therapy) for 12 months after PCI', feedback: 'Prasugrel is contraindicated after TIA, and 12 months of triple therapy causes bleeding.' },
          { text: 'Aspirin + ticagrelor, stop apixaban', feedback: 'AF still needs anticoagulation.' },
          { text: 'Apixaban + clopidogrel; stop aspirin 1-4 weeks after PCI', correct: true, feedback: 'Right. Clopidogrel is the preferred P2Y12 partner with an anticoagulant.' },
          { text: 'Apixaban alone after PCI', feedback: 'A fresh stent needs antiplatelet protection.' },
        ],
      },
      {
        prompt: 'On day 4 he becomes acutely breathless with BP 84/50 mmHg. A soft systolic murmur is heard at the apex. Bedside echo is requested. What is the leading concern?',
        data: [{ label: 'BP', value: '84/50 mmHg', flag: 'low' }, { label: 'SpO2', value: '86%', flag: 'low' }],
        choices: [
          { text: 'Papillary muscle rupture with acute mitral regurgitation', correct: true, feedback: 'Right. Days 3-5 after an inferolateral MI with flash pulmonary edema; the murmur may be soft.' },
          { text: 'Dressler syndrome', feedback: 'Post-MI pericarditis comes weeks later and rarely causes shock.' },
          { text: 'Acute stent thrombosis of the circumflex causing ischemic LV failure', feedback: 'Possible, but sudden pulmonary edema with a new murmur points to a mechanical lesion first.' },
          { text: 'True LV aneurysm', feedback: 'Aneurysm is a late complication.' },
        ],
      },
      {
        prompt: 'Echo confirms a flail posterior mitral leaflet with severe MR. Management?',
        choices: [
          { text: 'IV furosemide and discharge planning', feedback: 'This is a surgical emergency.' },
          { text: 'Emergency surgery, with afterload reduction and mechanical support as a bridge', correct: true, feedback: 'Right. Emergency mitral valve replacement, ideally within 24 hours; transcatheter edge-to-edge repair only if surgery is prohibitive.' },
          { text: 'Repeat echo in 1 week', feedback: 'Mortality without surgery is very high.' },
          { text: 'IV metoprolol to slow the heart and lengthen diastolic filling time', feedback: 'Beta-blockade worsens cardiogenic shock.' },
        ],
      },
    ],
    takeaway: 'With AF, drop aspirin early and pair the anticoagulant with clopidogrel; a new murmur or sudden shock on days 3-5 is a mechanical complication until echo proves otherwise.',
    src: ['co-esc2023', 'co-acs2025-ttk', 'co-acs2025-glance', 'co-prasugrel', 'co-mech2021'],
  },
  {
    id: 'case-prevention-1', topic: 'prevention', title: 'A borderline number', setting: 'Primary care',
    steps: [
      {
        prompt: 'A 58-year-old woman, nonsmoker, no diabetes. Total cholesterol 220, HDL 50 mg/dL; untreated SBP 128 mmHg; eGFR 85 mL/min/1.73 m2; BMI 27. Her PREVENT 10-year ASCVD risk is 2.8%. Category under the 2026 guideline?',
        data: [{ label: 'PREVENT-ASCVD 10 y', value: '2.8%' }, { label: 'LDL-C', value: '142 mg/dL' }],
        choices: [
          { text: 'Low risk', correct: true, feedback: 'Right. Below 3% is low risk: lifestyle, unless LDL-C is 160-189 mg/dL or 30-year risk is ≥ 10%.' },
          { text: 'Borderline risk', feedback: 'Borderline starts at 3%.' },
          { text: 'Intermediate risk', feedback: 'Intermediate is 5 to < 10%.' },
          { text: 'High risk', feedback: 'High is ≥ 10%.' },
        ],
      },
      {
        prompt: 'Her mother had an MI at 58 and her Lp(a) is 140 nmol/L. Five years later, with SBP 132 mmHg, her PREVENT-ASCVD is 4.2%. What do these findings do?',
        data: [{ label: 'Lp(a)', value: '140 nmol/L', flag: 'high' }, { label: 'PREVENT-ASCVD', value: '4.2%' }],
        choices: [
          { text: 'Nothing; enhancers apply only to high risk', feedback: 'Enhancers matter most in the borderline and intermediate range.' },
          { text: 'They favor a statin in this borderline-risk woman', correct: true, feedback: 'Right. Premature ASCVD in a mother (< 65 y) and Lp(a) ≥ 125 nmol/L are risk enhancers.' },
          { text: 'They require a PCSK9 antibody because Lp(a) is above 125 nmol/L', feedback: 'Statins come first in primary prevention.' },
          { text: 'They mean she has FH', feedback: 'LDL-C 142 mg/dL does not suggest FH.' },
        ],
      },
      {
        prompt: 'She is hesitant. Which test can reclassify her?',
        choices: [
          { text: 'Exercise ECG', feedback: 'Stress testing does not guide primary prevention in asymptomatic people.' },
          { text: 'Repeat Lp(a)', feedback: 'Lp(a) is stable; one measurement is enough.' },
          { text: 'Coronary artery calcium score', correct: true, feedback: 'Right. CAC is reasonable for women ≥ 45 at borderline or intermediate risk when the decision is uncertain.' },
          { text: 'Carotid intima-media thickness', feedback: 'Not recommended for routine risk assessment.' },
        ],
      },
      {
        prompt: 'CAC is 140 Agatston units. Plan?',
        data: [{ label: 'CAC', value: '140 AU', flag: 'high' }],
        choices: [
          { text: 'Defer and rescan in 5 years', feedback: 'Deferral is for CAC 0.' },
          { text: 'Aspirin only', feedback: 'Aspirin for primary prevention is not the answer to calcified plaque.' },
          { text: 'Ezetimibe alone, avoiding statin side effects', feedback: 'Statins are first line.' },
          { text: 'Start a statin with LDL-C goal < 70 mg/dL', correct: true, feedback: 'Right. CAC ≥ 100 means subclinical atherosclerosis: treat, aiming for LDL-C < 70 mg/dL.' },
        ],
      },
    ],
    takeaway: 'PREVENT gives the starting number; risk enhancers and CAC move the decision. CAC ≥ 100 means treat to LDL-C < 70 mg/dL.',
    src: ['co-lipid2026', 'co-prevent'],
  },
  {
    id: 'case-prevention-2', topic: 'prevention', title: 'The 10-year-old with a father who had a stent at 41', setting: 'Pediatric clinic',
    steps: [
      {
        prompt: 'A healthy 10-year-old girl comes for a well visit. Her father had a stent at 41 years. She has never had lipids checked. What is indicated?',
        choices: [
          { text: 'No testing until 17-21 years, when a second screen is due', feedback: 'With a family history of premature ASCVD, screening could have begun at 2 years, and universal screening is due at 9-11 years anyway.' },
          { text: 'Fasting or nonfasting lipid panel now', correct: true, feedback: 'Right. She is in the universal 9-11-year window and has a family history.' },
          { text: 'Genetic testing before any lipid test', feedback: 'Start with LDL-C; genetic testing follows a high value.' },
          { text: 'CAC scan', feedback: 'CAC has no role in a child.' },
        ],
      },
      {
        prompt: 'LDL-C is 252 mg/dL on two occasions. TSH, liver tests and urinalysis are normal. What is the most likely diagnosis?',
        data: [{ label: 'LDL-C', value: '252 mg/dL', flag: 'high' }, { label: 'TSH', value: 'Normal' }],
        choices: [
          { text: 'Heterozygous familial hypercholesterolemia', correct: true, feedback: 'Right. LDL-C this high in a child with premature ASCVD in a parent strongly suggests HeFH (about 1 in 250 children).' },
          { text: 'Secondary hyperlipidemia from hypothyroidism', feedback: 'TSH is normal.' },
          { text: 'Normal for age', feedback: 'Pediatric LDL-C of 252 mg/dL is far above normal.' },
          { text: 'Homozygous FH', feedback: 'HoFH usually gives far higher LDL-C and xanthomas in early childhood.' },
        ],
      },
      {
        prompt: 'Which next step adds the most for the family?',
        choices: [
          { text: 'Repeat lipids in 5 years', feedback: 'Delay forfeits years of protection.' },
          { text: 'Calculate her PREVENT score to decide whether to treat', feedback: 'PREVENT is for ages 30-79 and is not used in FH.' },
          { text: 'Genetic testing and cascade screening of relatives', correct: true, feedback: 'Right. Genetic testing is recommended at LDL-C ≥ 190 mg/dL, and testing relatives finds more affected people.' },
          { text: 'Aspirin for the child', feedback: 'Aspirin has no role in pediatric FH.' },
        ],
      },
      {
        prompt: 'Diet and activity have been optimized and LDL-C stays above 160 mg/dL. What does the 2026 guideline support?',
        choices: [
          { text: 'Wait until age 20 to start drug therapy', feedback: 'Statins started in adolescence prevent events.' },
          { text: 'Fibrate therapy', feedback: 'Fibrates target triglycerides.' },
          { text: 'Consider statin therapy now', correct: true, feedback: 'Right. Children with LDL-C ≥ 160 mg/dL, especially with risk enhancers, may be considered for early statins; in a 20-year follow-up 99% of statin-treated FH children were CVD-free at 39 years vs 74% of their parents.' },
          { text: 'Start a PCSK9 antibody first', feedback: 'Statins are first line in children.' },
        ],
      },
    ],
    takeaway: 'Screen every child at 9-11 years (from 2 years with a family history); an LDL-C near 250 mg/dL means FH, genetic and cascade testing, and early statins.',
    src: ['co-lipid2026', 'co-dlcn'],
  },
];

/* ═══════════════════════════════ Not confirmed in full primary text */

const notConfirmed: string[] = [
  '2025 ACC/AHA ACS guideline: full text could not be opened (ahajournals.org and jacc.org refused); class of recommendation and wording were read in AHA, ACC-member and hospital summaries. Door-to-needle "within 30 min", fibrinolysis contraindications, the 12-h window, failed-lysis criteria (< 50% ST resolution at 60-90 min), the very-high-risk and high-risk NSTE-ACS lists (other than GRACE > 140), beta-blocker contraindications and unfractionated heparin dosing were not read in the 2025 text.',
  'Clopidogrel 300-600 mg loading and aspirin 162-325 mg loading were not read in the 2025 guideline dose table; the clopidogrel label loading dose is 300 mg.',
  'STEMI J-point thresholds (V2-V3 by sex and age) are the Fourth Universal Definition values, from memory; that section of the document was not reached in this session.',
  'Fifth Universal Definition of MI (2026): only summaries were read (ESC, AHA, TCTMD); its numeric troponin criteria for procedure-related MI and for acute injury were not available.',
  'GRACE point table: read in a 2009 review (Exp Clin Cardiol Table 3); the review does not state which GRACE model it reproduces, and the score-to-probability nomogram was not read. The GRACE > 140 high-risk cut-off comes from the ESC 2023 text.',
  'Killip class definitions, the bedside definition of cardiogenic shock, right ventricular infarction management (V4R, avoid nitrates and diuretics, fluids), SCAD demographics, Takotsubo features, cocaine-associated ACS management, and exercise restriction and heparin caution in myocarditis are stated from standard teaching, not read in a primary text in this session.',
  'PREVENT male 10-year heart-failure coefficients are from memory of the published supplement and could not be cross-checked; female coefficients reproduce the paper\'s worked examples and male total CVD and ASCVD coefficients match an independent implementation. The 30-year equations are not implemented.',
  '2026 ACC/AHA dyslipidemia guideline: full text not read; values come from the UIC Drug Information Group and EBSCO summaries.',
  'EDACS item weights were not read (abstract only); only the low-risk threshold (< 16) is used, confirmed in the ACC 2022 pathway.',
  'The 2021 chest pain guideline was read only as quoted in the ACC 2022 pathway; its list of anginal equivalents and any age split for CCTA versus stress testing were not confirmed.',
  'The 2018 Pooled Cohort cut-points (5%, 7.5%, 20%) and the list of secondary causes of hypercholesterolemia are from memory.',
  'Clopidogrel as the P2Y12 inhibitor paired with fibrinolysis is from standard teaching (CLARITY/COMMIT trials), not read here.',
  'Expected LDL-C lowering for nonstatins uses single trials (IMPROVE-IT, FOURIER, ORION-10/11, CLEAR Outcomes); individual responses vary.',
];

export const DOMAIN: Domain = { sources, topics: [chestPain, acs, prevention], questions, flashcards, cases, notConfirmed };
