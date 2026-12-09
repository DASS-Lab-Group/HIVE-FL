import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import ResetControl from '@/components/ResetControl';

const A = { name: 'Algorithm A', color: 'rgb(var(--agx))', minPerRound: 5, kjPerRound: 4, totalRounds: 60 };
const B = { name: 'Algorithm B', color: 'rgb(var(--azure))', minPerRound: 1, kjPerRound: 0.7, totalRounds: 240 };
const MAX_ENERGY = Math.max(A.totalRounds * A.kjPerRound, B.totalRounds * B.kjPerRound); // kJ axis maximum
const MAX_T = 300; // T = 300 min: Algorithm A (60 rounds x 5 min) finishes exactly here.

function stateAt(t: number, algo: typeof A) {
  const rounds = Math.min(algo.totalRounds, Math.floor(t / algo.minPerRound));
  const done = rounds >= algo.totalRounds;
  const finishTime = algo.totalRounds * algo.minPerRound;
  const clampedT = Math.min(t, finishTime);
  return {
    rounds,
    energy: Math.round(rounds * algo.kjPerRound * 10) / 10,
    done,
    finishTime,
    // Both bars share one time axis (0 to MAX_T), so B stops at 80% while A reaches 100%.
    progress: Math.min(clampedT, finishTime) / MAX_T,
  };
}

function Track({ algo, t }: { algo: typeof A; t: number }) {
  const s = stateAt(t, algo);
  return (
    <div className="rounded-lg border border-line bg-ink-900 p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="font-display text-base" style={{ color: algo.color }}>
          {algo.name}
        </span>
        <span className="text-[0.7rem] text-fog font-mono">
          {algo.minPerRound} min/round · {algo.kjPerRound} kJ/round
        </span>
      </div>
      <div className="mb-3 grid gap-2" data-testid={`bars-${algo.name.slice(-1)}`}>
        {([['Time', Math.min(t, s.finishTime), MAX_T, 'min', s.progress * 100], ['Energy', s.energy, MAX_ENERGY, 'kJ', (s.energy / MAX_ENERGY) * 100]] as const).map(([label, value, maxVal, unit, pct]) => (
          <div key={label} className="grid grid-cols-[3.2rem_1fr_4.2rem] items-center gap-2 text-[10px] text-fog tabular-nums">
            <span>{label}</span>
            <span className="relative block h-2.5 w-full overflow-hidden rounded-full bg-ink-700">
              <span className="absolute inset-y-0 left-0 rounded-full" data-testid={`${label.toLowerCase()}-fill-${algo.name.slice(-1)}`} style={{ width: `${pct}%`, background: algo.color }} />
            </span>
            <span className="text-right">{value.toFixed(0)} / {maxVal} {unit}</span>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3 text-center">
        <div>
          <div className="text-lg font-display text-paper tabular-nums">{s.rounds}</div>
          <div className="eyebrow text-fog">of {algo.totalRounds} rounds</div>
        </div>
        <div>
          <div className="text-lg font-display text-paper tabular-nums">{Math.min(t, s.finishTime).toFixed(0)}</div>
          <div className="eyebrow text-fog">minutes elapsed</div>
        </div>
        <div>
          <div className="text-lg font-display text-paper tabular-nums">{s.energy}</div>
          <div className="eyebrow text-fog">kJ spent</div>
        </div>
      </div>
      {s.done && <div className="mt-3 text-xs text-signal font-medium">Finished at t = {s.finishTime} min</div>}
    </div>
  );
}

export default function RoundVsTime() {
  const reduced = useReducedMotion();
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const raf = useRef<number>();

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setT((prev) => {
        const next = prev + dt * 55;
        if (next >= MAX_T) {
          setPlaying(false);
          return MAX_T;
        }
        return next;
      });
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [playing]);

  const aFinished = stateAt(t, A).done;
  const bFinished = stateAt(t, B).done;

  return (
    <div>
      <div className="grid sm:grid-cols-2 gap-4">
        <Track algo={A} t={t} />
        <Track algo={B} t={t} />
      </div>

      <div className="mt-5 flex items-center gap-4">
        <button
          onClick={() => {
            if (t >= MAX_T) setT(0);
            setPlaying((p) => !p);
          }}
          className="eyebrow rounded-full border border-line px-4 py-2 text-paper hover:border-signal transition-colors shrink-0"
        >
          {playing ? 'Pause' : t >= MAX_T ? 'Replay' : 'Play'}
        </button>
        <ResetControl
          disabled={t === 0 && !playing}
          onReset={() => {
            setPlaying(false);
            setT(0);
          }}
        />
        <input
          type="range"
          min={0}
          max={MAX_T}
          step={1}
          value={t}
          onChange={(e) => {
            setPlaying(false);
            setT(Number(e.target.value));
          }}
          aria-label="Elapsed minutes"
          className="flex-1"
        />
        <span className="eyebrow text-fog shrink-0 text-right tabular-nums">WALL-CLOCK TIMELINE · T = {t.toFixed(0)} MIN</span>
      </div>

      {(aFinished || bFinished) && (
        <p className="mt-4 text-sm text-paper/85 leading-relaxed max-w-2xl">
          {bFinished && !aFinished && (
            <>
              <strong className="text-azure">Algorithm B</strong> just finished. Despite completing{' '}
              <strong>4× more rounds</strong> than A, it finished first and spent less energy
              because each round was less expensive. Counting rounds alone gives an incomplete
              comparison.
            </>
          )}
          {aFinished && !bFinished && (
            <>
              <strong className="text-agx">Algorithm A</strong> finished first this time, despite
              running far fewer rounds. Its rounds are more expensive. Keep watching B.
            </>
          )}
          {aFinished && bFinished && (
            <>
              <strong className="text-azure">Both algorithms have finished.</strong> Algorithm B
              completed training 60 minutes earlier and used 72 kJ less energy, despite completing
              four times as many rounds. Rounds, elapsed time, and energy therefore describe
              different aspects of efficiency.
            </>
          )}
        </p>
      )}
      {!reduced && (
        <p className="mt-2 text-xs text-fog">Tip: drag the slider to scrub through time manually.</p>
      )}
    </div>
  );
}
