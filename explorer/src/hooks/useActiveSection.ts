import { useEffect, useState } from 'react';
import { SECTIONS } from '@/data/sections';
import { SECTION_NAVIGATION_EVENT } from '@/utils/sectionNavigation';

export function useActiveSection() {
  const [activeId, setActiveId] = useState<string>(SECTIONS[0].id);

  useEffect(() => {
    const elements = SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => !!el
    );
    if (elements.length === 0) return;

    let frame: number | undefined;

    const updateActiveSection = () => {
      frame = undefined;
      const readingLine = window.innerHeight * 0.34;
      let current = elements[0];

      for (const element of elements) {
        if (element.getBoundingClientRect().top <= readingLine) current = element;
        else break;
      }

      setActiveId((previous) => previous === current.id ? previous : current.id);
    };

    const scheduleUpdate = () => {
      if (frame === undefined) frame = window.requestAnimationFrame(updateActiveSection);
    };

    const handleSectionNavigation = (event: Event) => {
      const requestedId = (event as CustomEvent<string>).detail;
      if (SECTIONS.some((section) => section.id === requestedId)) {
        setActiveId(requestedId);
      }
    };

    updateActiveSection();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener(SECTION_NAVIGATION_EVENT, handleSectionNavigation);

    return () => {
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener(SECTION_NAVIGATION_EVENT, handleSectionNavigation);
      if (frame !== undefined) window.cancelAnimationFrame(frame);
    };
  }, []);

  return activeId;
}
