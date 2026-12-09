import { useHiveflData } from '@/hooks/useHiveflData';
import PhotoSlot from '@/components/PhotoSlot';

/** Fed-ISIC2019 training images per hospital (H0 to H5), from the platform brief. */
export const ISIC_TRAIN_IMAGES = [9930, 3163, 2691, 1807, 655, 351];
const total = ISIC_TRAIN_IMAGES.reduce((a, b) => a + b, 0);

/** The two real datasets: FEMNIST writers (cross-device) and Fed-ISIC2019 hospitals (cross-silo), with client sample counts. */
export default function DatasetPanels() {
  const { payload } = useHiveflData();
  const site = (h: number) => payload?.cluster.isicHospitalSite[String(h)];
  const max = Math.max(...ISIC_TRAIN_IMAGES);
  const clients = payload?.datasets.femnist.clients ?? 100;
  const perRound = payload?.datasets.femnist.perRound ?? 8;
  return (
    <div className="grid gap-6" data-testid="dataset-panels">
      <PhotoSlot file="datasets_panel.png" alt="Six FEMNIST writers drawing the same letter, and one image from each of the six Fed-ISIC2019 hospitals" />
      <div className="grid gap-4 md:grid-cols-2">
        <article className="rounded-lg border border-line bg-ink-900/55 p-4" data-testid="femnist-panel">
          <div className="eyebrow text-signal">FEMNIST · cross-device</div>
          <h4 className="mt-1 font-display text-lg text-paper">100 clients, 8 per round</h4>
          <p className="mt-1 text-sm text-mist">Each client pools the handwriting of 32–33 writers (100 clients from 3,238 writers). Metric: accuracy; default target τ = 87%.</p>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs" data-testid="femnist-spread">
            <div className="rounded-md border border-line p-2"><dt className="text-[10px] text-fog">Writers</dt><dd className="font-mono text-sm text-paper">{clients}</dd></div>
            <div className="rounded-md border border-line p-2"><dt className="text-[10px] text-fog">Sampled per round</dt><dd className="font-mono text-sm text-paper">{perRound} ({Math.round((perRound / clients) * 100)}%)</dd></div>
            <div className="rounded-md border border-line p-2"><dt className="text-[10px] text-fog">Expected rounds per client</dt><dd className="font-mono text-sm text-paper">≈ {Math.round((perRound / clients) * 100)} of 100</dd></div>
          </dl>
        </article>
        <article className="rounded-lg border border-line bg-ink-900/55 p-4" data-testid="isic-panel">
          <div className="eyebrow text-signal">Fed-ISIC2019 · cross-silo</div>
          <h4 className="mt-1 font-display text-lg text-paper">6 hospitals, all every round</h4>
          <p className="mt-1 text-sm text-mist">Each hospital is one client. Metric: balanced accuracy; default target τ = 55%.</p>
          <ul className="mt-3 grid gap-1.5" aria-label="Training images per hospital">
            {ISIC_TRAIN_IMAGES.map((n, h) => (
              <li key={h} className="grid grid-cols-[2rem_1fr_5.5rem] items-center gap-2 text-xs" data-testid={`isic-hospital-${h}`}>
                <span className="font-mono text-paper">H{h}</span>
                <span className="h-3 rounded-sm bg-ink-600"><span className="block h-3 rounded-sm bg-signal" style={{ width: `${(n / max) * 100}%` }} /></span>
                <span className="text-right text-mist">{n.toLocaleString('en-US')}{site(h) ? ` · ${site(h)}` : ''}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-fog">H0 holds {Math.round((ISIC_TRAIN_IMAGES[0] / total) * 100)}% of the {total.toLocaleString('en-US')} training images.</p>
        </article>
      </div>
    </div>
  );
}
