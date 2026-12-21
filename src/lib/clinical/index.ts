import type { SelfTest } from './types';
import { TESTS as physio } from './physio';
import { TESTS as ecg } from './ecg';
import { TESTS as rhythm } from './rhythm';
import { TESTS as coronary } from './coronary';
import { TESTS as hf } from './hf';
import { TESTS as vascular } from './vascular';
import { TESTS as vte } from './vte';
import { TESTS as valves } from './valves';
import { TESTS as peds } from './peds';

export type { SelfTest };
/** Hand-worked numbers every formula must reproduce; run by scripts/check-content.ts before each build. */
export const SELF_TESTS: SelfTest[] = [...physio, ...ecg, ...rhythm, ...coronary, ...hf, ...vascular, ...vte, ...valves, ...peds];
