import { describe, expect, it } from 'vitest';
import {
  formatLocalDate,
  generateId,
  isSafeInternalPath,
  isUuid,
  nextRecurrenceDate,
  sortKeyBetween,
} from '../index';

describe('shared helpers', () => {
  it('generates valid sortable UUIDv7 ids', () => {
    const a = generateId();
    const b = generateId();
    expect(isUuid(a)).toBe(true);
    expect(isUuid('not-a-uuid')).toBe(false);
    expect(a.slice(14, 15)).toBe('7');
    expect(b >= a).toBe(true);
  });

  it('computes fractional sort keys and local dates in timezone', () => {
    const first = sortKeyBetween(null, null);
    const second = sortKeyBetween(first, null);
    const mid = sortKeyBetween(first, second);
    expect(first < mid && mid < second).toBe(true);

    const utc = new Date('2026-12-19T18:30:00Z');
    expect(formatLocalDate(utc, 'Asia/Phnom_Penh')).toBe('2026-12-20');
    expect(formatLocalDate(utc, 'UTC')).toBe('2026-12-19');
  });

  it('advances fixed-cadence recurrence past missed slots and validates safe paths', () => {
    expect(nextRecurrenceDate('2026-12-01', { frequency: 'weekly', interval: 1 }, '2026-12-19')).toBe(
      '2026-12-22',
    );
    expect(nextRecurrenceDate('2026-01-31', { frequency: 'monthly', interval: 1 }, '2026-01-31')).toBe(
      '2026-02-28',
    );
    expect(isSafeInternalPath('/tasks')).toBe(true);
    expect(isSafeInternalPath('//evil.com')).toBe(false);
    expect(isSafeInternalPath('https://evil.com')).toBe(false);
  });
});
