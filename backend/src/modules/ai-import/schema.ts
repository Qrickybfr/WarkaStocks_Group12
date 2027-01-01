import { Prisma } from '@prisma/client';
import { z } from 'zod';

export const IMPORT_UNITS = ['pcs', 'box', 'pack', 'set', 'kg', 'litre', 'other'] as const;

const money = z
  .union([z.string(), z.number()])
  .transform((value) => String(value).trim())
  .refine((value) => /^\d{1,10}(\.\d{1,2})?$/.test(value), 'Must be an amount such as 1250.00')
  .transform((value) => new Prisma.Decimal(value));

export const importIdParamsSchema = z.object({ id: z.string().min(1) });

const confirmRowSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('UPDATE'),
    productId: z.string().min(1, 'Choose the existing product'),
    quantity: z.number().int().min(1, 'Quantity must be at least 1').max(1_000_000),
  }),
  z.object({
    action: z.literal('CREATE'),
    name: z.string().trim().min(1, 'Product name is required').max(200),
    sku: z.string().trim().min(1, 'SKU is required').max(100),
    unit: z.string().trim().min(1, 'Unit is required').max(50),
    price: money,
    costPrice: money,
    quantity: z.number().int().min(0).max(1_000_000),
  }),
]);

export const confirmImportSchema = z
  .object({
    /** The draft made from a photo. Left out when the rows were typed by hand. */
    importId: z.string().min(1).optional(),
    locationId: z.string().min(1, 'Branch is required'),
    rows: z.array(confirmRowSchema).min(1, 'Add at least one row').max(500),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.rows.forEach((row, index) => {
      const field = row.action === 'UPDATE' ? 'productId' : 'sku';
      const key =
        row.action === 'UPDATE' ? `id:${row.productId}` : `sku:${row.sku.toLowerCase()}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['rows', index, field],
          message: 'This product is already in another row',
        });
      }
      seen.add(key);
    });
  });

export type ConfirmImportInput = z.infer<typeof confirmImportSchema>;

export interface ImportRowDTO {
  /** The name exactly as read from the photo. */
  rawName: string;
  sku: string | null;
  /** null when the number could not be read. */
  quantity: number | null;
  unit: (typeof IMPORT_UNITS)[number];
  costPrice: string | null;
  sellingPrice: string | null;
  /** The line records a sale, so it is not stock to add. */
  sold: boolean;
  confidence: number;
  matchedProductId: string | null;
  matchedProductName: string | null;
}

export interface ImportDTO {
  id: string;
  status: 'DRAFT' | 'CONFIRMED';
  createdAt: string;
  rows: ImportRowDTO[];
}

export interface ConfirmImportDTO {
  id: string;
  createdProducts: number;
  updatedProducts: number;
  unitsAdded: number;
}
