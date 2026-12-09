import { useTheme } from '@/hooks/useTheme';
import { requestTab, type AppTab } from '@/utils/viewNavigation';

const TABS: Array<{ id: AppTab; label: string }> = [
  { id: 'primary', label: 'Explore' },
  { id: 'studio', label: 'Configure and Decide' },
];

/** Top header: Explore, and Configure and Decide. Light by default, with a light/dark switch. */
export default function Navigation({ activeTab, setActiveTab }: { activeTab: AppTab; setActiveTab: (tab: AppTab) => void }) {
  const { theme, setTheme } = useTheme();
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-line bg-ink-900/90 backdrop-blur-md" data-testid="top-nav">
      <div className="mx-auto flex h-14 w-full max-w-[1600px] items-center justify-between gap-3 px-3 sm:px-6">
        <nav aria-label="Views" className="flex items-center gap-1">
          <div role="tablist" aria-label="Top-level view" className="flex items-center rounded-lg bg-ink-800 p-0.5">
            {TABS.map((tab) => {
              const on = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  data-testid={`tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-md px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider transition sm:px-4 ${on ? 'bg-paper text-ink-900 shadow-sm' : 'text-mist hover:bg-ink-700 hover:text-paper'}`}
                >
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.id === 'primary' ? 'Explore' : 'Decide'}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => requestTab('primary', 'fl-intro')}
            className="ml-1 hidden rounded-md px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-fog transition hover:bg-ink-700 hover:text-paper md:block"
          >
            Tutorial
          </button>
        </nav>
        <div className="flex items-center rounded-lg border border-line bg-ink-800 p-0.5" role="group" aria-label="Colour mode" data-testid="theme-toggle">
          {([['light', '☀', 'Light'], ['dark', '☾', 'Dark']] as const).map(([id, icon, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTheme(id)}
              aria-pressed={theme === id}
              data-testid={`theme-${id}`}
              title={`Use ${label.toLowerCase()} mode`}
              className={`rounded-md px-2 py-1.5 text-xs font-medium transition ${theme === id ? 'bg-paper text-ink-900 shadow-sm' : 'text-fog hover:text-paper'}`}
            >
              <span aria-hidden="true">{icon}</span><span className="sr-only sm:not-sr-only sm:ml-1.5">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
