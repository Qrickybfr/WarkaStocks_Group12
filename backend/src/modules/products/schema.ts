import { Prisma } from '@prisma/client';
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
  }, 'Must be a valid non-negative decimal amount');

export const listProductsQuerySchema = z.object({
  search: z.string().trim().optional(),
  categoryId: z.string().trim().min(1).optional(),
  lowStock: z.enum(['true', 'false']).optional(),
  active: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export const productIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const createProductSchema = z.object({
  sku: z.string().trim().min(1, 'SKU is required'),
  name: z.string().trim().min(1, 'Product name is required'),
  categoryId: z.string().min(1, 'Category is required'),
  unit: z.string().trim().min(1, 'Unit is required'),
  price: decimalNonNegative,
  costPrice: decimalNonNegative,
  reorderPoint: z.coerce.number().int().min(0).default(0),
  deliveryTimeDays: z.coerce.number().int().min(0).default(0),
});

export const updateProductSchema = z
  .object({
    sku: z.string().trim().min(1).optional(),
    name: z.string().trim().min(1).optional(),
    categoryId: z.string().min(1).optional(),
    unit: z.string().trim().min(1).optional(),
    price: decimalNonNegative.optional(),
    costPrice: decimalNonNegative.optional(),
    reorderPoint: z.coerce.number().int().min(0).optional(),
    deliveryTimeDays: z.coerce.number().int().min(0).optional(),
    active: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, 'At least one field must be provided');

export const listCategoriesQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required'),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

export interface StockByLocationDTO {
  locationId: string;
  locationName: string;
  locationType: string;
  quantity: number;
}

export interface ProductDTO {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  categoryName: string;
  unit: string;
  price: string;
  costPrice: string;
  reorderPoint: number;
  deliveryTimeDays: number;
  active: boolean;
  totalQuantity: number;
  lowStock: boolean;
  stockByLocation: StockByLocationDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface CategoryDTO {
  id: string;
  name: string;
  createdAt: string;
}

