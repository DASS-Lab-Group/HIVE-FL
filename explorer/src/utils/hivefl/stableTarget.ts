import type { RoundRow } from '@/types/hivefl';

export interface StableStop { round: number; timeS: number; energyJ: number }

/**
 * Stable target r*: the first round whose accuracy is at least tau and stays there for w rounds in a row.
 * Time and energy are the cumulative values at r*. Returns null when no such window exists ("not reached").
 */
export function stableTarget(rounds: RoundRow[], tau: number, w: number): StableStop | null {
  const win = Math.max(1, Math.round(w));
  // run[i] = number of consecutive qualifying rows starting at row i.
  const run = new Array<number>(rounds.length).fill(0);
  let streak = 0;
  for (let i = rounds.length - 1; i >= 0; i -= 1) {
    streak = rounds[i][1] >= tau ? streak + 1 : 0;
    run[i] = streak;
  }
  for (let i = 0; i < rounds.length; i += 1) {
    if (run[i] >= win) return { round: rounds[i][0], timeS: rounds[i][2], energyJ: rounds[i][3] };
  }
  return null;
}
