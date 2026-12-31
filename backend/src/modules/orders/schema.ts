import { OrderStatus } from '@prisma/client';
import { z } from 'zod';

export const orderIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const listOrdersQuerySchema = z.object({
  status: z.nativeEnum(OrderStatus).optional(),
  customerId: z.string().trim().min(1).optional(),
  locationId: z.string().trim().min(1).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(500).optional(),
});

const orderItemsSchema = z
  .array(
    z.object({
      productId: z.string().min(1, 'Product is required'),
      quantity: z.coerce.number().int().positive('Quantity must be a positive integer'),
    })
  )
  .min(1, 'At least one order item is required')
  .superRefine((items, ctx) => {
    const seen = new Set<string>();
    items.forEach((item, index) => {
      if (seen.has(item.productId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [index, 'productId'],
          message: 'Duplicate productId in order items',
        });
      }
      seen.add(item.productId);
    });
  });

export const createOrderSchema = z.object({
  locationId: z.string().min(1, 'Location is required'),
  customerId: z.string().min(1).optional(),
  /** PENDING saves an editable order without taking stock. Defaults to CONFIRMED. */
  status: z.enum(['PENDING', 'CONFIRMED']).optional(),
  items: orderItemsSchema,
});

export const updateOrderSchema = z
  .object({
    locationId: z.string().min(1).optional(),
    customerId: z.string().min(1).nullable().optional(),
    items: orderItemsSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderSchema>;

export interface OrderItemDTO {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

export interface OrderCustomerDTO {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
}

export interface OrderDTO {
  id: string;
  orderNumber: string;
  orderNo: string;
  status: OrderStatus;
  total: string;
  locationId: string | null;
  locationName: string | null;
  customerId: string | null;
  customer: OrderCustomerDTO | null;
  createdBy: string;
  createdByName: string;
  confirmedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDTO[];
}

