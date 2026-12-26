import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { AppError } from './errors';

export function jsonBody<T extends z.ZodType>(schema: T) {
  return zValidator('json', schema, (res) => {
    if (!res.success) {
      const flat = z.flattenError(res.error);
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        flat.formErrors[0] ?? 'Check the highlighted fields.',
        flat.fieldErrors,
      );
    }
  });
}
