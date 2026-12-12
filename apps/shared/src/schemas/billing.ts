import { z } from 'zod';

const id = z.string().trim().min(1).max(120);

export const createInvoiceSchema = z.object({
  appointmentId: id,
});

export const invoiceItemInputSchema = z.object({
  description: z
    .string()
    .trim()
    .min(1, 'Description is required')
    .max(200, 'Description must be 200 characters or fewer'),
  quantity: z.number().int().min(1).max(1000),
  unitPriceMinor: z.number().int().min(0).max(100_000_000),
});

const MAX_INVOICE_TOTAL_MINOR = 1_000_000_000;

export const replaceInvoiceItemsSchema = z
  .object({
    items: z.array(invoiceItemInputSchema).max(50),
  })
  .superRefine((input, context) => {
    let total = 0;
    for (const [index, item] of input.items.entries()) {
      const amount = item.quantity * item.unitPriceMinor;
      total += amount;
      if (amount > MAX_INVOICE_TOTAL_MINOR) {
        context.addIssue({
          code: 'custom',
          path: ['items', index],
          message: 'Charge amount is too large',
        });
      }
    }
    if (total > MAX_INVOICE_TOTAL_MINOR) {
      context.addIssue({
        code: 'custom',
        path: ['items'],
        message: 'Invoice total is too large',
      });
    }
  });

export const listInvoicesQuerySchema = z.object({
  patientId: id.optional(),
});

export type CreateInvoiceInput = z.output<typeof createInvoiceSchema>;
export type InvoiceItemInput = z.output<typeof invoiceItemInputSchema>;
export type ReplaceInvoiceItemsInput = z.output<
  typeof replaceInvoiceItemsSchema
>;
export type ListInvoicesQuery = z.output<typeof listInvoicesQuerySchema>;
