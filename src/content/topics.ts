import type { Pillar, Topic } from './types';
import { DOMAINS } from './all';

export const PILLARS: Record<Pillar, { name: string; blurb: string; hue: number }> = {
  foundations: { name: 'Foundations', blurb: 'Cardiac cycle, pressure-volume loops, hemodynamics, heart sounds', hue: 350 },
  ecg: { name: 'ECG', blurb: 'Waves, intervals, axis and the 12-lead patterns', hue: 200 },
  rhythm: { name: 'Rhythm', blurb: 'Tachycardias, bradycardias and blocks, atrial fibrillation', hue: 265 },
  coronary: { name: 'Coronary', blurb: 'Chest pain, acute coronary syndromes, risk and lipids', hue: 10 },
  failure: { name: 'Heart failure and shock', blurb: 'Diagnosis, guideline-directed therapy, cardiogenic shock', hue: 30 },
  vascular: { name: 'Vascular', blurb: 'Hypertension, aorta, peripheral artery disease, DVT and PE', hue: 215 },
  structural: { name: 'Valves and pericardium', blurb: 'Valve disease, endocarditis, pericarditis and tamponade', hue: 160 },
  children: { name: 'Children', blurb: 'Congenital heart disease, Kawasaki disease, the pediatric heart', hue: 140 },
};

export const PILLAR_ORDER: Pillar[] = ['foundations', 'ecg', 'rhythm', 'coronary', 'failure', 'vascular', 'structural', 'children'];

/** Topics in teaching order: grouped by pillar, domain order within a pillar. */
export const TOPICS: Topic[] = PILLAR_ORDER.flatMap((p) => DOMAINS.flatMap((d) => d.topics).filter((t) => t.pillar === p));
export const TOPIC: Record<string, Topic> = Object.fromEntries(TOPICS.map((t) => [t.id, t]));
