export const BRAND = {
  name: 'NarakOS',
  prefix: 'Narak',
  suffix: 'OS',
  shortDescription: 'Personal Operating System',
  tagline: 'One quiet command center for daily execution.',
  description:
    'Single-owner, keyboard-first personal operating system for daily focus, capture, projects, and notes.',
} as const;

export function formatPageTitle(page?: string): string {
  return page ? `${page} — ${BRAND.name}` : BRAND.name;
}
