import { MovementType } from '@prisma/client';
import { z } from 'zod';

export const listStockQuerySchema = z.object({
  locationId: z.string().trim().min(1).optional(),
  productId: z.string().trim().min(1).optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(500).optional(),
});

export const listMovementsQuerySchema = z.object({
  productId: z.string().trim().min(1).optional(),
  locationId: z.string().trim().min(1).optional(),
  type: z.nativeEnum(MovementType).optional(),
  /** Part of a product name, SKU or the name of the person. */
  search: z.string().trim().max(100).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(500).optional(),
});

export const transferStockSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  fromLocationId: z.string().min(1, 'Source location is required'),
  toLocationId: z.string().min(1, 'Destination location is required'),
  quantity: z.coerce.number().int().positive('Quantity must be a positive integer'),
  reason: z.string().trim().min(1, 'Reason is required').max(300),
});

export const adjustStockSchema = z
  .object({
    productId: z.string().min(1, 'Product is required'),
    locationId: z.string().min(1, 'Location is required'),
    type: z.enum(['COUNT', 'DAMAGE']),
    quantity: z.coerce.number().int('Quantity must be an integer'),
    reason: z.string().trim().min(1, 'Reason is required'),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'COUNT' && data.quantity < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quantity'],
        message: 'COUNT quantity must be >= 0',
      });
    }
    if (data.type === 'DAMAGE' && data.quantity <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quantity'],
        message: 'DAMAGE quantity must be > 0',
      });
    }
  });

export type TransferStockInput = z.infer<typeof transferStockSchema>;
export type AdjustStockInput = z.infer<typeof adjustStockSchema>;

export interface StockLocationQuantityDTO {
  locationId: string;
  locationName: string;
  locationType: string;
  quantity: number;
}

export interface StockItemDTO {
  productId: string;
  sku: string;
  name: string;
  totalQuantity: number;
  locations: StockLocationQuantityDTO[];
}

export interface StockMovementDTO {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  locationId: string;
  locationName: string;
  type: MovementType;
  quantity: number;
  note: string | null;
  userId: string;
  userName: string;
  createdAt: string;
}

export interface StockTransferResultDTO {
  productId: string;
  fromLocationId: string;
  toLocationId: string;
  quantity: number;
  fromQuantity: number;
  toQuantity: number;
}

export interface StockAdjustResultDTO {
  productId: string;
  locationId: string;
  type: 'COUNT' | 'DAMAGE';
  delta: number;
  quantity: number;
}

