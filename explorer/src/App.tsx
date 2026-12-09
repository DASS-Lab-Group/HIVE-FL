import { useEffect, useRef, useState } from 'react';
import { SelectionProvider } from '@/hooks/useSelection';
import Footer from '@/components/Footer';
import Navigation from '@/components/Navigation';
import PrimaryView from '@/pages/PrimaryView';
import ScreenshotPage, { readShot } from '@/pages/ScreenshotPage';
import ExperimentStudioPage from '@/pages/ExperimentStudioPage';
import { TAB_EVENT, scrollWhenReady, type AppTab, type TabRequest } from '@/utils/viewNavigation';

// Two top-level views, switched with state (no routing): the scrolling primary dashboard and the full-width Configure and Decide view.
export default function App() {
  // ?shot=s1|s2|s3 renders one paper screenshot state and nothing else (no nav, footer or logos).
  const shot = readShot(window.location.search);
  if (shot) return <SelectionProvider><ScreenshotPage {...shot} /></SelectionProvider>;
  return <Dashboard />;
}

function Dashboard() {
  const [activeTab, setActiveTab] = useState<AppTab>('primary');
  const pendingScroll = useRef<string | undefined>(undefined);
  const first = useRef(true);

  useEffect(() => {
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';

    const returnToOverview = () => {
      if (window.location.hash) {
        window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`);
      }
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    };

    returnToOverview();
    const frame = window.requestAnimationFrame(returnToOverview);
    window.addEventListener('pageshow', returnToOverview);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('pageshow', returnToOverview);
      window.history.scrollRestoration = previousRestoration;
    };
  }, []);

  // Links elsewhere in the app ask for a view through requestTab(); App owns the state.
  const sameTabScroll = useRef<(id?: string) => void>(() => undefined);
  sameTabScroll.current = (id) => scrollWhenReady(id);
  const current = useRef(activeTab);
  current.current = activeTab;
  useEffect(() => {
    const onRequest = (event: Event) => {
      const { tab, scrollTo } = (event as CustomEvent<TabRequest>).detail;
      pendingScroll.current = scrollTo;
      if (tab === current.current) { pendingScroll.current = undefined; sameTabScroll.current(scrollTo); }
      else setActiveTab(tab);
    };
    window.addEventListener(TAB_EVENT, onRequest);
    return () => window.removeEventListener(TAB_EVENT, onRequest);
  }, []);

  // After a view switch, land on the requested element (or the top of the new view).
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    scrollWhenReady(pendingScroll.current);
    pendingScroll.current = undefined;
  }, [activeTab]);

  return (
    <SelectionProvider>
      <div className={`min-h-screen bg-ink-900 ${activeTab === 'primary' ? 'content-gutter' : ''}`}>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:rounded-md focus:bg-signal focus:px-4 focus:py-2 focus:text-ink-900 focus:font-medium"
        >
          Skip to content
        </a>
        <Navigation activeTab={activeTab} setActiveTab={setActiveTab} />
        <main id="main">
          {activeTab === 'primary' ? <PrimaryView /> : <ExperimentStudioPage />}
        </main>
        <Footer />
      </div>
    </SelectionProvider>
  );
}
