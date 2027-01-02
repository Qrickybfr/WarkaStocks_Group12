import { POStatus, Prisma } from '@prisma/client';
import { z } from 'zod';

const decimalNonNegative = z
  .union([z.string(), z.number()])
  .transform((val) => String(val).trim())
  .refine((val) => {
    try {
      const d = new Prisma.Decimal(val);
      return d.isFinite() && d.gte(0);
    } catch {
      return false;
    }
  }, 'unitCost must be a valid non-negative decimal');

export const poIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const listPurchaseOrdersQuerySchema = z.object({
  status: z.nativeEnum(POStatus).optional(),
  supplierId: z.string().trim().min(1).optional(),
  locationId: z.string().trim().min(1).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(500).optional(),
});

const poItemInputSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  quantity: z.coerce.number().int().positive('Quantity must be a positive integer'),
  unitCost: decimalNonNegative,
});

function hasDuplicateKey(items: Array<{ productId?: string; itemId?: string }>, key: 'productId' | 'itemId'): number {
  const seen = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    const val = items[i][key];
    if (val) {
      if (seen.has(val)) return i;
      seen.add(val);
    }
  }
  return -1;
}

export const createPurchaseOrderSchema = z
  .object({
    supplierId: z.string().min(1, 'Supplier is required'),
    locationId: z.string().trim().min(1).optional(),
    expectedDate: z.string().datetime({ offset: true }).optional(),
    items: z.array(poItemInputSchema).min(1, 'At least one item is required'),
  })
  .superRefine((data, ctx) => {
    const dupIdx = hasDuplicateKey(data.items, 'productId');
    if (dupIdx !== -1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['items', dupIdx, 'productId'],
        message: 'Duplicate productId in purchase order items',
      });
    }
  });

export const updatePurchaseOrderSchema = z
  .object({
    supplierId: z.string().min(1).optional(),
    locationId: z.string().trim().min(1).optional(),
    expectedDate: z.string().datetime({ offset: true }).nullable().optional(),
    items: z.array(poItemInputSchema).min(1).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided',
  })
  .superRefine((data, ctx) => {
    if (data.items) {
      const dupIdx = hasDuplicateKey(data.items, 'productId');
      if (dupIdx !== -1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items', dupIdx, 'productId'],
          message: 'Duplicate productId in purchase order items',
        });
      }
    }
  });

export const receivePurchaseOrderSchema = z
  .object({
    locationId: z.string().trim().min(1).optional(),
    items: z
      .array(
        z.object({
          itemId: z.string().min(1, 'Item ID is required'),
          /** Good units, added to stock. */
          quantity: z.coerce.number().int().min(0, 'Quantity must be 0 or more'),
          /** Arrived but not accepted; never added to stock. */
          damagedQuantity: z.coerce.number().int().min(0).max(1_000_000).default(0),
          extraQuantity: z.coerce.number().int().min(0).max(1_000_000).default(0),
        })
      )
      .min(1, 'At least one item to receive is required'),
    note: z.string().trim().max(500, 'Note must be 500 characters or fewer').optional(),
  })
  .superRefine((data, ctx) => {
    data.items.forEach((item, index) => {
      if (item.quantity + item.damagedQuantity + item.extraQuantity === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items', index, 'quantity'],
          message: 'Enter a received, damaged or extra quantity above 0',
        });
      }
    });
    const dupIdx = hasDuplicateKey(data.items, 'itemId');
    if (dupIdx !== -1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['items', dupIdx, 'itemId'],
        message: 'Duplicate itemId in receive request',
      });
    }
  });

/** What the RECEIVE_PO audit entry keeps. Entries written before damaged and extra existed lack those. */
export const deliveryRecordSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string(),
        quantity: z.number(),
        damagedQuantity: z.number().default(0),
        extraQuantity: z.number().default(0),
      })
    )
    .default([]),
  note: z.string().optional(),
});

export type CreatePurchaseOrderInput = z.infer<typeof createPurchaseOrderSchema>;
export type UpdatePurchaseOrderInput = z.infer<typeof updatePurchaseOrderSchema>;
export type ReceivePurchaseOrderInput = z.infer<typeof receivePurchaseOrderSchema>;

export interface PurchaseOrderItemDTO {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: string;
  lineTotal: string;
}

export interface PurchaseDeliveryDTO {
  id: string;
  receivedAt: string;
  receivedByName: string;
  note: string | null;
  items: {
    itemId: string;
    productName: string;
    quantity: number;
    damagedQuantity: number;
    extraQuantity: number;
  }[];
}

export interface PurchaseOrderDTO {
  id: string;
  poNumber: string;
  poNo: string;
  supplierId: string;
  supplierName: string;
  locationId: string | null;
  locationName: string | null;
  status: POStatus;
  expectedDate: string | null;
  expectedAt: string | null;
  issuedAt: string | null;
  receivedAt: string | null;
  createdByName: string | null;
  total: string;
  createdAt: string;
  updatedAt: string;
  items: PurchaseOrderItemDTO[];
}

