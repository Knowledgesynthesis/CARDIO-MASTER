import type { Domain } from './types';
import { DOMAIN as physio } from './domains/physio';
import { DOMAIN as ecg } from './domains/ecg';
import { DOMAIN as rhythm } from './domains/rhythm';
import { DOMAIN as coronary } from './domains/coronary';
import { DOMAIN as hf } from './domains/hf';
import { DOMAIN as vascular } from './domains/vascular';
import { DOMAIN as vte } from './domains/vte';
import { DOMAIN as valves } from './domains/valves';
import { DOMAIN as peds } from './domains/peds';

export const DOMAINS: Domain[] = [physio, ecg, rhythm, coronary, hf, vascular, vte, valves, peds];
export const ALL_SOURCES = DOMAINS.flatMap((d) => d.sources);
export const ALL_NOT_CONFIRMED = DOMAINS.flatMap((d) => d.notConfirmed);
