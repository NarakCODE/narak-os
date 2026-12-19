import { v7 as uuidv7, validate as validateUuid } from 'uuid';
import { z } from 'zod';

export function generateId(): string {
  return uuidv7();
}

export function isUuid(value: string): boolean {
  return validateUuid(value);
}

export const uuidSchema = z.uuid();
