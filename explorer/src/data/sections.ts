export interface SectionMeta {
  id: string;
  index: number;
  navLabel: string;
  eyebrow: string;
  groupId: string;
}

export interface GroupMeta {
  id: string;
  index: number;
  label: string;
  description: string;
}

/**
 * Groups let a visitor skip an entire cluster of related sections at once —
 * each renders as its own <section id="..."> wrapper in App.tsx, and each
 * gets its own entry point in ProgressNav.
 */
export const GROUPS: GroupMeta[] = [
  { id: 'group-start', index: 0, label: 'Overview', description: 'Study overview' },
  { id: 'group-tutorial', index: 1, label: 'Tutorial', description: 'FL basics, metrics, and algorithms' },
  { id: 'group-explore', index: 2, label: 'Explore', description: 'Explore the measured findings' },
  { id: 'group-configure', index: 3, label: 'Configure and Decide', description: 'Configure a scenario and decide' },
  { id: 'group-wrapup', index: 4, label: 'Wrap-up', description: 'Takeaways and scope' },
];

/**
 * Order matters — this drives ProgressNav and scroll-spy.
 * Interaction — see Hero.tsx. Indices below are renumbered accordingly.
 */
export const SECTIONS: SectionMeta[] = [
  { id: 'hero', index: 0, navLabel: 'Overview', eyebrow: 'HIVE-FL', groupId: 'group-start' },
  { id: 'fl-intro', index: 1, navLabel: 'What is FL', eyebrow: 'Tutorial', groupId: 'group-tutorial' },
  { id: 'rounds-time-energy', index: 2, navLabel: 'Rounds, time & energy', eyebrow: 'Tutorial', groupId: 'group-tutorial' },
  { id: 'algorithms', index: 3, navLabel: 'FL algorithms', eyebrow: 'Tutorial', groupId: 'group-tutorial' },
  { id: 'testbed', index: 4, navLabel: 'Testbed', eyebrow: 'Testbed', groupId: 'group-explore' },
  { id: 'time', index: 5, navLabel: 'Round decomposition', eyebrow: 'Round decomposition', groupId: 'group-explore' },
  { id: 'convergence', index: 6, navLabel: 'Convergence', eyebrow: 'Convergence', groupId: 'group-explore' },
  { id: 'batch-size', index: 7, navLabel: 'Batch size', eyebrow: 'Batch size', groupId: 'group-explore' },
  { id: 'pareto', index: 8, navLabel: 'Pareto frontier', eyebrow: 'Pareto frontier', groupId: 'group-explore' },
  { id: 'equity', index: 9, navLabel: 'Client fairness', eyebrow: 'Client fairness', groupId: 'group-explore' },
  { id: 'launch-studio', index: 10, navLabel: 'Configure and Decide', eyebrow: 'Configure and Decide', groupId: 'group-configure' },
  { id: 'conclusions', index: 11, navLabel: 'Five takeaways', eyebrow: 'Wrap-up', groupId: 'group-wrapup' },
];

export function sectionsInGroup(groupId: string): SectionMeta[] {
  return SECTIONS.filter((s) => s.groupId === groupId);
}

/** Section number shown in headings and the progress rail. Always the section's position in SECTIONS. */
export function sectionNumber(id: string): number {
  const position = SECTIONS.findIndex((s) => s.id === id);
  if (position < 0) throw new Error(`Unknown section id "${id}"`);
  return position;
}

/** Returns the problems that would make section numbers skip or repeat (an empty list means 00 to N, in order). */
export function sectionNumberingIssues(sections: SectionMeta[] = SECTIONS): string[] {
  const issues: string[] = [];
  sections.forEach((s, position) => {
    if (s.index !== position) issues.push(`Section "${s.id}" is numbered ${s.index} but sits at position ${position}.`);
  });
  const ids = sections.map((s) => s.id);
  if (new Set(ids).size !== ids.length) issues.push('Section ids must be unique.');
  return issues;
}
