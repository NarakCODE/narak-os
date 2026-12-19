import { generateKeyBetween } from 'fractional-indexing';

export function sortKeyBetween(
  before: string | null | undefined,
  after: string | null | undefined,
): string {
  return generateKeyBetween(before ?? null, after ?? null);
}
