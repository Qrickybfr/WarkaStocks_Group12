import { z } from 'zod';

export const threadIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const createThreadSchema = z.object({
  businessName: z.string().trim().min(1, 'Business name is required').max(120),
  ownerName: z.string().trim().min(1, 'Owner name is required').max(120),
  ownerEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email('Valid email is required')
    .max(254),
  text: z.string().trim().min(1, 'Message is required').max(1000, 'Message must be at most 1000 characters'),
});

export const postMessageSchema = z.object({
  text: z.string().trim().min(1, 'Message is required').max(1000, 'Message must be at most 1000 characters'),
});

export const pollMessagesQuerySchema = z.object({
  after: z.string().datetime({ offset: true }).optional(),
});

export const listThreadsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(500).optional(),
});

export type CreateThreadInput = z.infer<typeof createThreadSchema>;
export type PostMessageInput = z.infer<typeof postMessageSchema>;

export interface ChatMessageDTO {
  id: string;
  sender: 'owner' | 'admin';
  text: string;
  createdAt: string;
}

export interface AdminChatThreadSummaryDTO {
  id: string;
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  createdAt: string;
  lastMessageAt: string;
  lastMessage: ChatMessageDTO | null;
}

export interface AdminChatThreadDetailDTO {
  id: string;
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  createdAt: string;
  lastMessageAt: string;
  messages: ChatMessageDTO[];
}

