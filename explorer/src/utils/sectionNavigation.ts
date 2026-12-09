export const SECTION_NAVIGATION_EVENT = 'edge-fl:section-navigation';

export function jumpToSection(id: string) {
  const target = document.getElementById(id);
  if (!target) return;

  window.dispatchEvent(new CustomEvent<string>(SECTION_NAVIGATION_EVENT, { detail: id }));

  const root = document.documentElement;
  const previousScrollBehavior = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';

  target.scrollIntoView({ block: 'start', behavior: 'auto' });
  window.history.replaceState(window.history.state, '', `#${id}`);

  window.requestAnimationFrame(() => {
    root.style.scrollBehavior = previousScrollBehavior;
  });
}
