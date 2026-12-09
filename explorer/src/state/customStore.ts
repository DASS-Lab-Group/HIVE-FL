import { useSyncExternalStore } from 'react';
import type { BuilderConfig } from '@/utils/methodBuilder';

/**
 * In-memory store for aggregation methods a reader adds in the browser. Nothing is persisted or sent
 * to a server: a page refresh clears it.
 */

export type CustomLanguage = 'javascript' | 'python' | 'text';

export interface CustomAlgorithm {
  id: string; // 'custom-<slug>'
  name: string;
  description: string;
  language: CustomLanguage;
  code: string;
  /** Optional JavaScript port of the aggregation step, used for the toy-problem sandbox when `code` is Python. */
  sandboxCode?: string;
  /** Present when the method was made in the visual builder; its parameters feed the simulation. */
  builder?: BuilderConfig;
  /** Only JavaScript can be run in the sandbox; other languages are shown, never executed. */
  runnable: boolean;
}

interface CustomState {
  version: number;
  algorithms: CustomAlgorithm[];
}

let state: CustomState = { version: 0, algorithms: [] };
const listeners = new Set<() => void>();

function commit(algorithms: CustomAlgorithm[]) {
  state = { version: state.version + 1, algorithms };
  listeners.forEach((listener) => listener());
}

export const getCustomState = () => state;
export function subscribeCustom(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const useCustomState = () => useSyncExternalStore(subscribeCustom, getCustomState, getCustomState);

const clean = (value: string, max: number) => value.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const slugify = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'method';

export interface NewCustomAlgorithm {
  name: string;
  description: string;
  language: CustomLanguage;
  code: string;
  sandboxCode?: string;
  builder?: BuilderConfig;
}

export function upsertCustomAlgorithm(input: NewCustomAlgorithm): CustomAlgorithm {
  const name = clean(input.name, 60);
  if (!name) throw new Error('Give the method a name.');
  const id = `custom-${slugify(name)}`;
  const algorithm: CustomAlgorithm = {
    id,
    name,
    description: clean(input.description, 200) || 'Custom aggregation method added in this browser.',
    language: input.language,
    code: input.code,
    sandboxCode: input.sandboxCode,
    builder: input.builder,
    runnable: input.language === 'javascript' || Boolean(input.sandboxCode),
  };
  commit([...state.algorithms.filter((a) => a.id !== id), algorithm]);
  return algorithm;
}

export function removeCustomAlgorithm(id: string) {
  commit(state.algorithms.filter((a) => a.id !== id));
}
