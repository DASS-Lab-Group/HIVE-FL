import { useSyncExternalStore } from 'react';
import type { StudioRequest } from '@/types/hivefl';
import { requestTab } from '@/utils/viewNavigation';

/** Studio state: the draft request (edited by Configure), the committed request (shown by Decide), and the open step. */

export type StudioStep = 1 | 2 | 3;
export const RUN_DELAY_MS = 0;

/** Defaults to the paper's case study: Fed-ISIC2019, DeiT-Tiny, tau = 55% balanced accuracy held for w = 5, 45% worst-hospital floor. */
export const INITIAL_REQUEST: StudioRequest = {
  dataset: 'isic', model: 'deit_tiny', tau: 55, w: 5, worstFloor: 45, priority: 'energy',
};

export interface StudioState {
  request: StudioRequest;
  applied: StudioRequest;
  openStep: StudioStep | null;
  running: boolean;
  runCount: number;
  plotRevision: number;
}

const fresh = (): StudioState => ({ request: INITIAL_REQUEST, applied: INITIAL_REQUEST, openStep: 1, running: false, runCount: 0, plotRevision: 0 });
let state: StudioState = fresh();
const listeners = new Set<() => void>();
function set(patch: Partial<StudioState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export const getStudioState = () => state;
export const subscribeStudio = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useStudioState = () => useSyncExternalStore(subscribeStudio, getStudioState, getStudioState);

export function setStudioRequest(next: StudioRequest | ((current: StudioRequest) => StudioRequest)) {
  set({ request: typeof next === 'function' ? next(state.request) : next });
}
/** Sets the draft and the committed request together (the Agent chat uses this so Decide updates live). */
export function commitRequest(next: StudioRequest) { set({ request: next, applied: next, plotRevision: state.plotRevision + 1 }); }
export function setOpenStep(step: StudioStep | null) { set({ openStep: step }); }
export function bumpPlotRevision() { set({ plotRevision: state.plotRevision + 1 }); }
/** Back to the paper case study. Resets the draft and the committed request together, like commitRequest, so Decide and the form cannot disagree. */
export function resetRequest() { set({ request: INITIAL_REQUEST, applied: INITIAL_REQUEST, plotRevision: state.plotRevision + 1 }); }

/** Expands a Configure step and scrolls to it. */
export function openStudioStep(step: StudioStep) {
  set({ openStep: step });
  requestTab('studio', 'studio-setup');
}
export function showDecide() { requestTab('studio', 'studio-ranking'); }
export const showAnalytics = showDecide;

/** Commits the draft so Decide shows it, then scrolls to the cards. */
export async function runExperiment(minMs = RUN_DELAY_MS): Promise<void> {
  if (state.running) return;
  set({ running: true });
  try { if (minMs > 0) await new Promise((resolve) => setTimeout(resolve, minMs)); }
  finally { set({ running: false, runCount: state.runCount + 1 }); }
  set({ applied: state.request });
  showDecide();
}

/** Test helper. */
export function resetStudioStore() { state = fresh(); listeners.forEach((l) => l()); }
