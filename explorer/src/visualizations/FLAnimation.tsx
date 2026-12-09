import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import ResetControl from '@/components/ResetControl';

const STEPS = [
  { key: 'broadcast', label: 'Broadcast model', desc: 'The server sends the current global model out to every client.' },
  { key: 'local', label: 'Local training', desc: 'Each client trains the model on its own private data. No data ever leaves the device.' },
  { key: 'select', label: 'Client selection', desc: 'The server randomly selects a subset of clients to participate in this round.' },
  { key: 'upload', label: 'Upload model', desc: 'Only the selected clients send their updated weights back \u2014 never their raw data.' },
  { key: 'aggregate', label: 'Server aggregation', desc: 'The server combines the uploaded updates into a new global model, and the round counter advances.' },
] as const;

const N_CLIENTS = 8;
const N_SELECTED = 4;
const RADIUS = 128;
const CENTER = 160;

function getRandomClients(total: number, count: number): number[] {
  const pool = Array.from({ length: total }, (_, i) => i);
  const picked: number[] = [];
  while (picked.length < count && pool.length) {
    const idx = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}

function clientPosition(i: number, n: number) {
  const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
  return { x: CENTER + RADIUS * Math.cos(angle), y: CENTER + RADIUS * Math.sin(angle) };
}

export default function FLAnimation() {
  const reduced = useReducedMotion();
  const [tick, setTick] = useState(0); // monotonically increasing; step/round derive from it
  const [playing, setPlaying] = useState(!reduced);
  const [selectedClients, setSelectedClients] = useState<number[]>(() => getRandomClients(N_CLIENTS, N_SELECTED));

  const stepIndex = tick % STEPS.length;
  const round = Math.floor(tick / STEPS.length) + 1;

  // Infinite loop: every 1900ms advance one step; wrapping past step 5
  // (index 4 -> 0) is handled purely by the modulo above, which also rolls
  // the round counter forward - runs indefinitely while `playing`.
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setTick((n) => n + 1), 1900);
    return () => clearInterval(t);
  }, [playing]);

  // Re-roll the 4-of-8 client sample every time Step 3 is (re)entered.
  useEffect(() => {
    if (STEPS[stepIndex].key === 'select') {
      setSelectedClients(getRandomClients(N_CLIENTS, N_SELECTED));
    }
  }, [tick, stepIndex]);
  const step = STEPS[stepIndex].key;

  return (
    <div className="flex flex-col md:flex-row gap-8 items-center">
      <div className="relative shrink-0 mx-auto">
        <svg width={320} height={320} viewBox="0 0 320 320" role="img" aria-label="Federated learning round diagram">
          {/* connecting spokes */}
          {Array.from({ length: N_CLIENTS }).map((_, i) => {
            const p = clientPosition(i, N_CLIENTS);
            return (
              <line
                key={`spoke-${i}`}
                x1={CENTER}
                y1={CENTER}
                x2={p.x}
                y2={p.y}
                stroke="rgb(var(--line))"
                strokeWidth={1.5}
              />
            );
          })}

          {/* traveling packets: Step 1 broadcasts to all 8; Step 4 uploads from only the 4 selected */}
          {step === 'broadcast' &&
            Array.from({ length: N_CLIENTS }).map((_, i) => {
              const p = clientPosition(i, N_CLIENTS);
              return (
                <motion.circle
                  key={`bcast-${i}`}
                  r={4}
                  fill="rgb(var(--signal))"
                  initial={{ cx: CENTER, cy: CENTER, opacity: 0 }}
                  animate={
                    reduced
                      ? { cx: p.x, cy: p.y, opacity: 1 }
                      : { cx: [CENTER, p.x], cy: [CENTER, p.y], opacity: [0, 1, 1, 0] }
                  }
                  transition={{ duration: 1.5, ease: 'easeInOut' }}
                />
              );
            })}
            {step === 'upload' &&
            selectedClients.map((i) => {
              const p = clientPosition(i, N_CLIENTS);
              return (
                <motion.circle
                  key={`upload-${i}`}
                  r={4}
                  fill="rgb(var(--signal))"
                  initial={{ cx: p.x, cy: p.y, opacity: 0 }}
                  animate={
                    reduced
                      ? { cx: CENTER, cy: CENTER, opacity: 1 }
                      : { cx: [p.x, CENTER], cy: [p.y, CENTER], opacity: [0, 1, 1, 0] }
                  }
                  transition={{ duration: 1.5, ease: 'easeInOut' }}
                />
              );
            })}

          {/* client nodes: Step 2 fills all; Step 3 glows the 4 selected only; Step 4 keeps them lit while uploading */}
          {Array.from({ length: N_CLIENTS }).map((_, i) => {
            const p = clientPosition(i, N_CLIENTS);
            const isTraining = step === 'local';
            const isSelected = (step === 'select' || step === 'upload') && selectedClients.includes(i);
            const active = isTraining || isSelected;
            return (
              <g key={`client-${i}`}>
                {step === 'select' && selectedClients.includes(i) && (
                  <motion.circle
                    cx={p.x}
                    cy={p.y}
                    r={18}
                    fill="none"
                    stroke="rgb(var(--signal))"
                    strokeWidth={1}
                    initial={{ opacity: 0.6, scale: 0.9 }}
                    animate={reduced ? { opacity: 0.5 } : { opacity: [0.6, 0.15, 0.6], scale: [0.9, 1.15, 0.9] }}
                    transition={{ duration: 1.3, repeat: Infinity }}
                  />
                )}
                <motion.rect
                  x={p.x - 12}
                  y={p.y - 12}
                  width={24}
                  height={24}
                  rx={6}
                  fill={active ? 'rgb(var(--ink-600))' : 'rgb(var(--ink-700))'}
                  stroke={active ? 'rgb(var(--signal))' : 'rgb(var(--chart-grid-strong))'}
                  strokeWidth={active ? 1.6 : 1.2}
                  animate={active && !reduced ? { scale: [1, 1.08, 1] } : { scale: 1 }}
                  transition={{ duration: 1.1, repeat: active ? Infinity : 0 }}
                  style={{ transformOrigin: `${p.x}px ${p.y}px` }}
                />
              </g>
            );
          })}

          {/* server node: fills/pulses on broadcast (Step 1) and aggregation (Step 5) */}
          <motion.g
            animate={(step === 'aggregate' || step === 'broadcast') && !reduced ? { scale: [1, 1.12, 1] } : { scale: 1 }}
            transition={{ duration: 1.1, repeat: step === 'aggregate' || step === 'broadcast' ? Infinity : 0 }}
            style={{ transformOrigin: `${CENTER}px ${CENTER}px` }}
          >
            <circle
              cx={CENTER}
              cy={CENTER}
              r={26}
              fill={step === 'aggregate' ? 'rgb(var(--signal-dim))' : 'rgb(var(--ink-700))'}
              stroke="rgb(var(--signal))"
              strokeWidth={1.8}
            />
            <text x={CENTER} y={CENTER + 4} textAnchor="middle" fontSize="9" fill="rgb(var(--signal))" fontFamily="JetBrains Mono, monospace">
              SERVER
            </text>
          </motion.g>
        </svg>
        <p className="text-center text-[0.7rem] text-fog mt-1 font-mono tabular-nums">
          Round {round} - Step {stepIndex + 1}/5: {STEPS[stepIndex].label}
        </p>
      </div>

      <div className="flex-1 w-full">
        <div className="flex flex-wrap gap-2 mb-4" role="tablist" aria-label="Federated learning round steps">
          {STEPS.map((s, i) => (
            <button
              key={s.key}
              role="tab"
              aria-selected={i === stepIndex}
              onClick={() => {
                setPlaying(false);
                setTick(Math.floor(tick / STEPS.length) * STEPS.length + i);
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-medium border transition-colors ${
                i === stepIndex
                  ? 'border-signal/60 bg-signal/10 text-paper'
                  : 'border-line text-mist hover:text-paper'
              }`}
            >
              {i + 1}. {s.label}
            </button>
          ))}
        </div>
        <AnimatePresence mode="wait">
          <motion.p
            key={step}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.35 }}
            className="text-paper/85 leading-relaxed min-h-[4.5rem]"
          >
            {STEPS[stepIndex].desc}
          </motion.p>
        </AnimatePresence>
        <div className="mt-3 flex items-center gap-3">
          <button
            onClick={() => setPlaying((p) => !p)}
            className="eyebrow text-fog hover:text-signal transition-colors"
          >
            {playing ? 'Pause ⏸' : 'Play ▶'}
          </button>
          <ResetControl
            disabled={stepIndex === 0 && playing === !reduced}
            onReset={() => {
              setPlaying(!reduced);
            }}
          />
        </div>
        <p className="text-sm text-mist mt-4 leading-relaxed max-w-md">
          This repeats for many rounds. Everyone is learning the same task — but as the next
          panel shows, nobody sees exactly the same data.
        </p>
      </div>
    </div>
  );
}
