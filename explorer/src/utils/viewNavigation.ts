import { jumpToSection } from '@/utils/sectionNavigation';

export type AppTab = 'primary' | 'studio';
export const TAB_EVENT = 'edge-fl:set-tab';

export interface TabRequest { tab: AppTab; scrollTo?: string }

/** Asks App to show a top-level view (and optionally scroll to an element in it). Replaces anchor links across views. */
export function requestTab(tab: AppTab, scrollTo?: string) {
  window.dispatchEvent(new CustomEvent<TabRequest>(TAB_EVENT, { detail: { tab, scrollTo } }));
}

/** Scrolls after the next paint so a freshly mounted view has laid out. */
export function scrollWhenReady(id: string | undefined) {
  window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
    if (id && document.getElementById(id)) jumpToSection(id);
    else window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }));
}
