import { getQuery, getRouterParams, readBody, type H3Event } from 'nitro/h3';
import type { z } from 'zod';

import { AppError } from './app-error.ts';

function parseWithSchema<Schema extends z.ZodType>(
  input: unknown,
  schema: Schema,
  message: string,
): z.output<Schema> {
  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    throw new AppError({
      status: 400,
      code: 'VALIDATION_ERROR',
      message,
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }

  return parsed.data;
}

export async function readValidatedBody<Schema extends z.ZodType>(
  event: H3Event,
  schema: Schema,
): Promise<z.output<Schema>> {
  let body: unknown;

  try {
    body = await readBody(event);
  } catch {
    throw new AppError({
      status: 400,
      code: 'INVALID_JSON',
      message: 'Invalid JSON body',
    });
  }

  return parseWithSchema(body, schema, 'Invalid request body');
}

export function readValidatedQuery<Schema extends z.ZodType>(
  event: H3Event,
  schema: Schema,
): z.output<Schema> {
  return parseWithSchema(getQuery(event), schema, 'Invalid query parameters');
}

export function readValidatedParams<Schema extends z.ZodType>(
  event: H3Event,
  schema: Schema,
): z.output<Schema> {
  return parseWithSchema(
    getRouterParams(event),
    schema,
    'Invalid route parameters',
  );
}
