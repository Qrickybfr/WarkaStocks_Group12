import { OrderStatus } from '@prisma/client';
import { z } from 'zod';

export const orderIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const listOrdersQuerySchema = z.object({
  status: z.nativeEnum(OrderStatus).optional(),
  customerId: z.string().trim().min(1).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(500).optional(),
});

export const createOrderSchema = z
  .object({
    locationId: z.string().min(1, 'Location is required'),
    customerId: z.string().min(1).optional(),
    items: z
      .array(
        z.object({
          productId: z.string().min(1, 'Product is required'),
          quantity: z.coerce.number().int().positive('Quantity must be a positive integer'),
        })
      )
      .min(1, 'At least one order item is required'),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.items.forEach((item, index) => {
      if (seen.has(item.productId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items', index, 'productId'],
          message: 'Duplicate productId in order items',
        });
      }
      seen.add(item.productId);
    });
  });

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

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
}

export interface OrderDTO {
  id: string;
  orderNumber: string;
  orderNo: string;
  status: OrderStatus;
  total: string;
  locationId: string | null;
  customerId: string | null;
  customer: OrderCustomerDTO | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDTO[];
}

