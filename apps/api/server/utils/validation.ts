import { HTTPError } from 'nitro';
import { readBody, type H3Event } from 'nitro/h3';
import type { z } from 'zod';

/** Validates a JSON body and returns a 400 with field paths on failure. */
export async function readValidatedBody<Schema extends z.ZodType>(event: H3Event, schema: Schema): Promise<z.output<Schema>> {
  let body: unknown;

  try {
    body = await readBody(event);
  } catch {
    throw new HTTPError({ status: 400, message: 'Invalid JSON body' });
  }

  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    throw new HTTPError({
      status: 400,
      message: 'Invalid request body',
      data: { issues: parsed.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })) },
    });
  }

  return parsed.data;
}
