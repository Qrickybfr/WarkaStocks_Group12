/**
 * schema.ts — Zod validation schemas and explicit DTO types for this module.
 * Keep all request/query/params validation and response DTO shapes here.
 */
import { z } from 'zod';

export const listTemplateQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export const templateIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const createTemplateSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
});

export type CreateTemplateInput = z.infer<typeof createTemplateSchema>;

export interface TemplateItemDTO {
  id: string;
  name: string;
  createdAt: string;
}
