export const DEFAULT_TIMEZONE = 'Asia/Phnom_Penh';

export interface RecurrenceRule {
  frequency: 'daily' | 'weekly' | 'monthly';
  interval: number;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function formatLocalDate(date: Date, timeZone: string = DEFAULT_TIMEZONE): string {
  const safeZone = isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIMEZONE;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: safeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  const targetMonthIndex = m - 1 + months;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDay);
  return new Date(Date.UTC(targetYear, normalizedMonth, clampedDay)).toISOString().slice(0, 10);
}

function stepDate(isoDate: string, rule: RecurrenceRule): string {
  const step = Math.max(1, Math.trunc(rule.interval));
  if (rule.frequency === 'daily') return addDays(isoDate, step);
  if (rule.frequency === 'weekly') return addDays(isoDate, step * 7);
  return addMonths(isoDate, step);
}

export function nextRecurrenceDate(
  anchorDate: string,
  rule: RecurrenceRule,
  today: string,
): string {
  let candidate = stepDate(anchorDate, rule);
  // Fixed-cadence recurrence skips missed intervals rather than flooding overdue tasks.
  let guard = 0;
  while (candidate <= today && guard < 1000) {
    candidate = stepDate(candidate, rule);
    guard += 1;
  }
  return candidate;
}
