import type { ReactElement } from 'react';
import { TOOLS_PHYSIO } from './Physio';
import { TOOLS_ECG } from './Ecg';
import { TOOLS_RHYTHM } from './Rhythm';
import { TOOLS_CORONARY } from './Coronary';
import { TOOLS_HF } from './Hf';
import { TOOLS_VASCULAR } from './Vascular';
import { TOOLS_VTE } from './Vte';
import { TOOLS_VALVES } from './Valves';
import { TOOLS_PEDS } from './Peds';

/** Every interactive tool, by the key topics use. */
export const TOOLS: Record<string, () => ReactElement> = {
  ...TOOLS_PHYSIO, ...TOOLS_ECG, ...TOOLS_RHYTHM, ...TOOLS_CORONARY, ...TOOLS_HF, ...TOOLS_VASCULAR, ...TOOLS_VTE, ...TOOLS_VALVES, ...TOOLS_PEDS,
};
