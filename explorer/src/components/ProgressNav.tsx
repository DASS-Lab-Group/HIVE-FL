import { SECTIONS, GROUPS } from '@/data/sections';
import { useActiveSection } from '@/hooks/useActiveSection';
import { motion } from 'framer-motion';

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export default function ProgressNav() {
  const activeId = useActiveSection();
  const activeIndex = SECTIONS.findIndex((s) => s.id === activeId);
  const activeSection = SECTIONS[activeIndex] ?? SECTIONS[0];
  const pct = ((activeIndex + 1) / SECTIONS.length) * 100;

  return (
    <>
      {/* Mobile: slim top progress bar */}
      <div className="fixed top-0 left-0 right-0 h-[3px] bg-ink-700 z-40 lg:hidden" aria-hidden="true">
        <div
          className="h-full bg-signal transition-[width] duration-300 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Desktop: fixed left rail. Only the active group's sections expand;
          every other group collapses to a single clickable tab, which both
          keeps the rail short (no scrollbar needed most of the time) and
          satisfies "collapse/expand cleanly" directly. */}
      <nav
        aria-label="Section progress"
        className="nav-scroll hidden lg:flex fixed left-6 top-1/2 -translate-y-1/2 z-40 flex-col items-start gap-1 max-h-[82vh] overflow-y-auto overflow-x-hidden pr-3 w-52"
      >
        {GROUPS.map((group) => {
          const members = SECTIONS.filter((s) => s.groupId === group.id);
          const groupActive = activeSection.groupId === group.id;
          return (
            <div key={group.id} className="w-full flex flex-col items-start">
              <button
                onClick={() => scrollToId(group.id)}
                aria-expanded={groupActive}
                className="relative w-full flex items-center gap-2 py-1.5 rounded-md transition-colors"
              >
                {groupActive && (
                  <motion.span
                    layoutId="active-group-pill"
                    className="absolute inset-0 rounded-md bg-ink-700/70"
                    transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  />
                )}
                <span
                  className={`relative eyebrow pl-[3px] transition-colors ${
                    groupActive ? 'text-paper' : 'text-fog/70 hover:text-fog'
                  }`}
                >
                  {group.label}
                </span>
              </button>

              <div className={`nav-collapse w-full ${groupActive ? 'expanded' : ''}`}>
                <div>
                  <div className="flex flex-col pt-0.5 pb-1">
                    {members.map((s) => {
                      const isActive = s.id === activeId;
                      return (
                        <button
                          key={s.id}
                          onClick={() => scrollToId(s.id)}
                          className="group relative flex w-full min-w-0 items-start gap-3 py-1.5 pl-[3px] pr-1 text-left"
                          aria-current={isActive ? 'true' : undefined}
                          aria-label={`Go to ${s.navLabel}`}
                        >
                          <span
                            className={`mt-[5px] h-[7px] w-[7px] rounded-full transition-all duration-300 shrink-0 ${
                              isActive ? 'bg-signal scale-[1.6]' : 'bg-line group-hover:bg-mist'
                            }`}
                          />
                          <span
                            className={`eyebrow min-w-0 flex-1 whitespace-normal break-words text-left leading-[1.45] transition-colors duration-200 ${
                              isActive ? 'text-paper' : 'text-fog opacity-80 group-hover:opacity-100 group-hover:text-paper'
                            }`}
                          >
                            {String(s.index).padStart(2, '0')} {s.navLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </nav>
    </>
  );
}
