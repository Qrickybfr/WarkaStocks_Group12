import express, { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import {
  chatPollLimiter,
  chatPostMessageLimiter,
  chatThreadLimiter,
} from '../../shared/http/rateLimit';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import {
  createThreadSchema,
  listThreadsQuerySchema,
  pollMessagesQuerySchema,
  postMessageSchema,
  threadIdParamsSchema,
} from './schema';
import * as chatService from './service';

export const publicChatRouter = Router();
export const adminChatRouter = Router();

publicChatRouter.use(express.json({ limit: '1mb' }));

publicChatRouter.post(
  '/threads',
  chatThreadLimiter,
  validate({ body: createThreadSchema }),
  async (req, res, next) => {
    try {
      const result = await chatService.createThread(req.body);
      res.set('Cache-Control', 'no-store');
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

publicChatRouter.post(
  '/threads/:id/messages',
  chatPostMessageLimiter,
  validate({ params: threadIdParamsSchema, body: postMessageSchema }),
  async (req, res, next) => {
    try {
      const token = req.header('X-Chat-Token') ?? undefined;
      const result = await chatService.postOwnerMessage(req.params.id, token, req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

publicChatRouter.get(
  '/threads/:id/messages',
  chatPollLimiter,
  validate({ params: threadIdParamsSchema, query: pollMessagesQuerySchema }),
  async (req, res, next) => {
    try {
      const token = req.header('X-Chat-Token') ?? undefined;
      const after = typeof req.query.after === 'string' ? req.query.after : undefined;
      const result = await chatService.pollMessages(req.params.id, token, after);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminChatRouter.use(requireAuth, requirePermission('admin:businesses'));

adminChatRouter.get(
  '/threads',
  validate({ query: listThreadsQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await chatService.listAdminThreads(
        req.ctx!,
        req.query as Record<string, unknown>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminChatRouter.get(
  '/threads/:id',
  validate({ params: threadIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await chatService.getAdminThread(req.ctx!, req.params.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminChatRouter.post(
  '/threads/:id/messages',
  validate({ params: threadIdParamsSchema, body: postMessageSchema }),
  async (req, res, next) => {
    try {
      const result = await chatService.postAdminReply(req.ctx!, req.params.id, req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

