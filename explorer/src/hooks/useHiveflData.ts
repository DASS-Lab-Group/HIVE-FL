import { useEffect, useState } from 'react';
import type { HiveflPayload } from '@/types/hivefl';

let cache: Promise<HiveflPayload> | undefined;

/** Loads hivefl-results.json (schema v2) once. operational-results.json is no longer read anywhere. */
export function loadHiveflData() {
  cache ??= fetch(new URL('data/hivefl-results.json', document.baseURI).href).then((response) => {
    if (!response.ok) { cache = undefined; throw new Error(`Data request failed (${response.status})`); }
    return response.json() as Promise<HiveflPayload>;
  }).then((data) => {
    if (data.schemaVersion !== 2) { cache = undefined; throw new Error(`Unsupported results schema ${data.schemaVersion}; expected 2.`); }
    return data;
  });
  return cache;
}

export function useHiveflData() {
  const [payload, setPayload] = useState<HiveflPayload>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    let active = true;
    loadHiveflData().then((d) => active && setPayload(d)).catch((e: Error) => active && setError(e.message));
    return () => { active = false; };
  }, []);
  return { payload, error };
}
