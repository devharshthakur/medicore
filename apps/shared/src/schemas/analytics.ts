import { z } from 'zod';

import { isoDateSchema } from './common';

export const analyticsOverviewQuerySchema = z.object({
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  hospitalId: z.string().trim().min(1).max(120).optional(),
});

export type AnalyticsOverviewQuery = z.output<
  typeof analyticsOverviewQuerySchema
>;

export const auditListQuerySchema = z.object({
  hospitalId: z.string().trim().min(1).max(120).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type AuditListQuery = z.output<typeof auditListQuerySchema>;

export const globalSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(120),
  hospitalId: z.string().trim().min(1).max(120).optional(),
});

export type GlobalSearchQuery = z.output<typeof globalSearchQuerySchema>;
