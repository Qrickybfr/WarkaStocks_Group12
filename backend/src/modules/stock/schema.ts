import { MovementType } from '@prisma/client';
import { z } from 'zod';

export const listStockQuerySchema = z.object({
  locationId: z.string().trim().min(1).optional(),
  productId: z.string().trim().min(1).optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export const listMovementsQuerySchema = z.object({
  productId: z.string().trim().min(1).optional(),
  locationId: z.string().trim().min(1).optional(),
  type: z.nativeEnum(MovementType).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export const transferStockSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  fromLocationId: z.string().min(1, 'Source location is required'),
  toLocationId: z.string().min(1, 'Destination location is required'),
  quantity: z.coerce.number().int().positive('Quantity must be a positive integer'),
  reason: z.string().trim().optional(),
});

export const adjustStockSchema = z
  .object({
    productId: z.string().min(1, 'Product is required'),
    locationId: z.string().min(1, 'Location is required'),
    mode: z.enum(['SET_COUNT', 'DAMAGE', 'CORRECTION']),
    value: z.coerce.number().int('Value must be an integer'),
    reason: z.string().trim().min(1, 'Reason is required'),
  })
  .superRefine((data, ctx) => {
    if (data.mode === 'SET_COUNT' && data.value < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['value'],
        message: 'SET_COUNT value must be >= 0',
      });
    }
    if (data.mode === 'DAMAGE' && data.value <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['value'],
        message: 'DAMAGE value must be > 0',
      });
    }
    if (data.mode === 'CORRECTION' && data.value === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['value'],
        message: 'CORRECTION value cannot be 0',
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
  amount: number;
  reason: string | null;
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
  mode: 'SET_COUNT' | 'DAMAGE' | 'CORRECTION';
  delta: number;
  quantity: number;
}

