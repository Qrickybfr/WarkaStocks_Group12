import express from 'express';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    'postgresql://warka:warka_dev_password@localhost:5433/warka_test?schema=public';
  process.env.JWT_SECRET = 'test-jwt-secret-value-at-least-32-chars';
  process.env.COOKIE_SECRET = 'test-cookie-secret-value';
  process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
  process.env.PORT = '4000';
});

import {
  createTestBusiness,
  createTestUser,
  loginAs,
  truncateAllTables,
} from '../../../tests/helpers';
import { app } from '../../app';
import { pool, prisma } from '../../shared/db';
import { errorHandler } from '../../shared/errors';
import { createChatPollLimiter, createChatPostMessageLimiter, createChatThreadLimiter } from '../../shared/http/rateLimit';

describe('contact chat module (B12, warka_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('creates thread, posts owner message, polls with token, receives admin reply, and preserves HTML as plain text', async () => {
    const superAdmin = await createTestUser({ businessId: null, role: 'SUPER_ADMIN' });
    const superAuth = await loginAs('SUPER_ADMIN', { userId: superAdmin.id });

    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const ownerAuth = await loginAs('BUSINESS_ADMIN', { businessId: biz.id, userId: owner.id });

    const htmlPayload = '<script>alert("xss")</script> & <b>hello</b>';
    const createRes = await request(app).post('/api/v1/public/chat/threads').send({
      businessName: 'Abay Shop',
      ownerName: 'Selamawit',
      ownerEmail: '  SELAM@ABAY.ET ',
      text: htmlPayload,
    });

    expect(createRes.status).toBe(201);
    expect(createRes.headers['cache-control']).toBe('no-store');
    expect(createRes.headers['set-cookie']).toBeUndefined();
    const { threadId, token } = createRes.body as { threadId: string; token: string };
    expect(typeof threadId).toBe('string');
    expect(typeof token).toBe('string');

    // Wrong or missing token returns 404 (not 401)
    const missingToken = await request(app).get(`/api/v1/public/chat/threads/${threadId}/messages`);
    expect(missingToken.status).toBe(404);

    const wrongToken = await request(app)
      .post(`/api/v1/public/chat/threads/${threadId}/messages`)
      .set('X-Chat-Token', 'wrong-token')
      .send({ text: 'Hello' });
    expect(wrongToken.status).toBe(404);

    // Message > 1000 chars returns 400 VALIDATION_FAILED
    const tooLong = await request(app)
      .post(`/api/v1/public/chat/threads/${threadId}/messages`)
      .set('X-Chat-Token', token)
      .send({ text: 'a'.repeat(1001) });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.code).toBe('VALIDATION_FAILED');

    // Owner posts follow-up
    const postRes = await request(app)
      .post(`/api/v1/public/chat/threads/${threadId}/messages`)
      .set('X-Chat-Token', token)
      .send({ text: 'Any update?' });
    expect(postRes.status).toBe(201);
    expect(postRes.body.sender).toBe('owner');

    // BUSINESS_ADMIN gets 403 on admin chat routes
    const forbiddenAdmin = await request(app)
      .get('/api/v1/admin/chat/threads')
      .set('Cookie', ownerAuth.cookieHeader);
    expect(forbiddenAdmin.status).toBe(403);

    const forbiddenAdminDetail = await request(app)
      .get(`/api/v1/admin/chat/threads/${threadId}`)
      .set('Cookie', ownerAuth.cookieHeader);
    expect(forbiddenAdminDetail.status).toBe(403);

    const forbiddenAdminReply = await request(app)
      .post(`/api/v1/admin/chat/threads/${threadId}/messages`)
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ text: 'Nope' });
    expect(forbiddenAdminReply.status).toBe(403);

    // SUPER_ADMIN lists & replies (email lowercased, audit log omits text)
    const listRes = await request(app)
      .get('/api/v1/admin/chat/threads')
      .set('Cookie', superAuth.cookieHeader);
    expect(listRes.status).toBe(200);
    expect(listRes.body.items[0].ownerEmail).toBe('selam@abay.et');
    expect(listRes.body.items[0].lastMessage.sender).toBe('owner');

    const replySecret = 'Admin reply text should not be in audit';
    const replyRes = await request(app)
      .post(`/api/v1/admin/chat/threads/${threadId}/messages`)
      .set('Cookie', superAuth.cookieHeader)
      .send({ text: replySecret });
    expect(replyRes.status).toBe(201);
    expect(replyRes.body.sender).toBe('admin');

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'ADMIN_CHAT_REPLY', entityId: threadId },
    });
    expect(audit).not.toBeNull();
    expect(JSON.stringify(audit)).not.toContain(replySecret);

    // Owner polls with ?after= and sees admin reply + HTML unchanged
    const fullPoll = await request(app)
      .get(`/api/v1/public/chat/threads/${threadId}/messages`)
      .set('X-Chat-Token', token);
    expect(fullPoll.status).toBe(200);
    expect(fullPoll.body.messages).toHaveLength(3);
    expect(fullPoll.body.messages[0].text).toBe(htmlPayload);
    expect(fullPoll.body.messages[2].sender).toBe('admin');
    expect(fullPoll.body.messages[2].text).toBe(replySecret);

    const afterPoll = await request(app)
      .get(
        `/api/v1/public/chat/threads/${threadId}/messages?after=${encodeURIComponent(
          fullPoll.body.messages[1].createdAt as string
        )}`
      )
      .set('X-Chat-Token', token);
    expect(afterPoll.status).toBe(200);
    expect(afterPoll.body.messages).toHaveLength(1);
    expect(afterPoll.body.messages[0].sender).toBe('admin');

    // Cascade delete removes messages
    await prisma.chatThread.delete({ where: { id: threadId } });
    const remainingMsgs = await prisma.chatMessage.count({ where: { threadId } });
    expect(remainingMsgs).toBe(0);
  });

  it('rejects the 201st message in a thread with 400 VALIDATION_FAILED', async () => {
    const createRes = await request(app).post('/api/v1/public/chat/threads').send({
      businessName: 'Limit Shop',
      ownerName: 'Dawit',
      ownerEmail: 'dawit@limit.et',
      text: 'Message 1',
    });
    expect(createRes.status).toBe(201);
    const { threadId, token } = createRes.body as { threadId: string; token: string };

    await prisma.chatMessage.createMany({
      data: Array.from({ length: 199 }, (_, i) => ({
        threadId,
        sender: 'OWNER' as const,
        text: `Filler ${i + 2}`,
      })),
    });

    const msg201 = await request(app)
      .post(`/api/v1/public/chat/threads/${threadId}/messages`)
      .set('X-Chat-Token', token)
      .send({ text: 'Message 201' });
    expect(msg201.status).toBe(400);
    expect(msg201.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('respects trust proxy X-Forwarded-For for rate limits and separates poll limit from post limit', async () => {
    const testApp = express();
    testApp.set('trust proxy', 1);
    testApp.use(express.json());
    testApp.post(
      '/threads',
      createChatThreadLimiter({ windowMs: 60_000, limit: 2, skipInTest: false }),
      (_req, res) => res.status(201).json({ ok: true })
    );
    testApp.post(
      '/threads/:id/messages',
      createChatPostMessageLimiter({ windowMs: 60_000, limit: 2, skipInTest: false }),
      (_req, res) => res.status(201).json({ ok: true })
    );
    testApp.get(
      '/threads/:id/messages',
      createChatPollLimiter({ windowMs: 60_000, limit: 3, skipInTest: false }),
      (_req, res) => res.status(200).json({ messages: [] })
    );
    testApp.use(errorHandler);

    // Same X-Forwarded-For IP hits 429 on 3rd thread-create request, while a different IP succeeds
    await request(testApp).post('/threads').set('X-Forwarded-For', '203.0.113.10').expect(201);
    await request(testApp).post('/threads').set('X-Forwarded-For', '203.0.113.10').expect(201);
    const blocked = await request(testApp).post('/threads').set('X-Forwarded-For', '203.0.113.10');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');

    const otherIp = await request(testApp).post('/threads').set('X-Forwarded-For', '203.0.113.11');
    expect(otherIp.status).toBe(201);

    // Exhausting POST message limit does not block GET poll limit on the same thread
    await request(testApp).post('/threads/t1/messages').set('X-Forwarded-For', '203.0.113.10').expect(201);
    await request(testApp).post('/threads/t1/messages').set('X-Forwarded-For', '203.0.113.10').expect(201);
    const postBlocked = await request(testApp)
      .post('/threads/t1/messages')
      .set('X-Forwarded-For', '203.0.113.10');
    expect(postBlocked.status).toBe(429);
    expect(postBlocked.body.error.code).toBe('RATE_LIMITED');

    await request(testApp).get('/threads/t1/messages').set('X-Forwarded-For', '203.0.113.10').expect(200);
    await request(testApp).get('/threads/t1/messages').set('X-Forwarded-For', '203.0.113.10').expect(200);
    await request(testApp).get('/threads/t1/messages').set('X-Forwarded-For', '203.0.113.10').expect(200);
    const pollBlocked = await request(testApp)
      .get('/threads/t1/messages')
      .set('X-Forwarded-For', '203.0.113.10');
    expect(pollBlocked.status).toBe(429);
    expect(pollBlocked.body.error.code).toBe('RATE_LIMITED');
  });
});

