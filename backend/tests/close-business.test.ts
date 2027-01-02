import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { purgeClosedBusinesses } from '../src/jobs/purgeClosedBusinesses';
import { reconcileStock } from '../src/jobs/reconcileStock';
import { prisma } from '../src/shared/db';
import { scrubEvent } from '../src/shared/monitoring';
import {
  createTestBusiness,
  createTestCategory,
  createTestCustomer,
  createTestLocation,
  createTestProduct,
  createTestSupplier,
  createTestUser,
  loginAs,
  truncateAllTables,
} from './helpers';

const DAY = 86_400_000;
const PASSWORD = 'Password123!';

/** A business with at least one row in every table that belongs to a business. */
async function fullBusiness(name: string) {
  const biz = await createTestBusiness({ name });
  const businessId = biz.id;
  const location = await createTestLocation(businessId);
  const category = await createTestCategory(businessId);
  const product = await createTestProduct(businessId, category.id);
  const customer = await createTestCustomer(businessId);
  const supplier = await createTestSupplier(businessId);
  const owner = await createTestUser({ businessId, password: PASSWORD });
  await prisma.user.update({ where: { id: owner.id }, data: { locationId: location.id } });
  const userId = owner.id;
  const line = { businessId, productId: product.id };

  await prisma.stockLevel.create({ data: { ...line, locationId: location.id, quantity: 8 } });
  await prisma.stockMovement.create({
    data: { ...line, locationId: location.id, type: 'OPENING_IMPORT', amount: 8, userId },
  });
  await prisma.salesOrder.create({
    data: {
      businessId,
      orderNumber: `SO-${name}`,
      customerId: customer.id,
      locationId: location.id,
      createdBy: userId,
      total: '100.00',
      items: { create: { ...line, quantity: 1, unitPrice: '100.00', lineTotal: '100.00' } },
    },
  });
  await prisma.purchaseOrder.create({
    data: {
      businessId,
      poNumber: `PO-${name}`,
      supplierId: supplier.id,
      locationId: location.id,
      createdBy: userId,
      items: { create: { ...line, quantityOrdered: 1, unitCost: '60.00' } },
    },
  });
  await prisma.auditLog.create({
    data: { businessId, userId, action: 'TEST', entity: 'User', entityId: userId },
  });
  // A row about the person that is not linked to the business.
  await prisma.auditLog.create({
    data: { userId, action: 'TEST', entity: 'User', entityId: userId },
  });
  await prisma.counter.create({ data: { businessId, name: 'order', value: 1 } });
  await prisma.businessSetting.create({ data: { businessId } });
  await prisma.restockDismissal.create({ data: { ...line, dismissedBy: userId, reason: 'NOT_NOW' } });
  await prisma.stockImport.create({ data: { businessId, extractedRows: [], createdBy: userId } });
  await prisma.passwordResetRequest.create({
    data: { businessId, userId, requestCode: `RST-${name}` },
  });
  await prisma.chatThread.create({
    data: {
      businessName: name,
      ownerName: 'Owner',
      ownerEmail: owner.email.toUpperCase(),
      tokenHash: name,
      messages: { create: { sender: 'OWNER', text: 'Hello' } },
    },
  });
  return { biz, owner, location, product };
}

/** Row counts of every table that has a businessId column. */
async function rowsOf(businessId: string): Promise<Record<string, number>> {
  const tables = await prisma.$queryRaw<Array<{ table: string }>>`
    SELECT table_name AS "table" FROM information_schema.columns
    WHERE table_schema = 'public' AND column_name = 'businessId'
  `;
  const counts: Record<string, number> = {};
  for (const { table } of tables) {
    const [row] = await prisma.$queryRawUnsafe<Array<{ count: number }>>(
      `SELECT COUNT(*)::int AS "count" FROM "${table}" WHERE "businessId" = $1`,
      businessId
    );
    counts[table] = row.count;
  }
  return counts;
}

async function superAdmin() {
  const admin = await createTestUser({ businessId: null, role: 'SUPER_ADMIN' });
  return { admin, cookie: (await loginAs('SUPER_ADMIN', { userId: admin.id })).cookieHeader };
}

beforeEach(truncateAllTables);

describe('closing a business account', () => {
  it('needs the exact name, blocks sign-in at once, and can be undone', async () => {
    const { biz, owner } = await fullBusiness('Closing Shop');
    const { cookie } = await superAdmin();
    const post = (action: string, body: object = {}) =>
      request(app).post(`/api/v1/admin/businesses/${biz.id}/${action}`).set('Cookie', cookie).send(body);
    const signIn = () =>
      request(app).post('/api/v1/auth/login').send({ email: owner.email, password: PASSWORD });

    expect((await post('close')).status).toBe(400);
    expect((await post('close', { confirmName: 'Other Shop' })).status).toBe(400);
    expect((await signIn()).status).toBe(200);

    const closed = await post('close', { confirmName: 'Closing Shop' });
    expect(closed.status).toBe(200);
    expect(closed.body.status).toBe('SUSPENDED');
    const daysLeft = (Date.parse(closed.body.deletionDate) - Date.now()) / DAY;
    expect(daysLeft).toBeGreaterThan(59);
    expect(daysLeft).toBeLessThan(90);
    expect((await signIn()).status).toBe(403);
    expect((await post('close', { confirmName: 'Closing Shop' })).status).toBe(409);

    const reopened = await post('reactivate');
    expect(reopened.body).toMatchObject({ status: 'ACTIVE', deletionDate: null });
    expect((await signIn()).status).toBe(200);
    expect(await purgeClosedBusinesses(new Date(Date.now() + 365 * DAY))).toEqual({
      deleted: 0,
      failed: 0,
    });
  });

  it('is refused to a business owner', async () => {
    const { biz, owner } = await fullBusiness('Owner Shop');
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });
    const res = await request(app)
      .post(`/api/v1/admin/businesses/${biz.id}/close`)
      .set('Cookie', cookieHeader)
      .send({ confirmName: 'Owner Shop' });
    expect(res.status).toBe(403);
  });

  it('deletes every row of a closed business after the waiting time, and nothing else', async () => {
    const closing = await fullBusiness('Closing Shop');
    const other = await fullBusiness('Other Shop');
    const suspended = await fullBusiness('Suspended Shop');
    await prisma.business.update({
      where: { id: suspended.biz.id },
      data: { status: 'SUSPENDED' },
    });
    const { admin, cookie } = await superAdmin();
    await request(app)
      .post(`/api/v1/admin/businesses/${closing.biz.id}/close`)
      .set('Cookie', cookie)
      .send({ confirmName: 'Closing Shop' })
      .expect(200);
    const [otherBefore, suspendedBefore] = [
      await rowsOf(other.biz.id),
      await rowsOf(suspended.biz.id),
    ];

    // Too early.
    expect((await purgeClosedBusinesses(new Date(Date.now() + 59 * DAY))).deleted).toBe(0);
    expect((await rowsOf(closing.biz.id)).Product).toBe(1);

    expect(await purgeClosedBusinesses(new Date(Date.now() + 61 * DAY))).toEqual({
      deleted: 1,
      failed: 0,
    });
    const left = await rowsOf(closing.biz.id);
    expect(Object.values(left).every((count) => count === 0)).toBe(true);
    expect(await prisma.business.count({ where: { id: closing.biz.id } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { userId: closing.owner.id } })).toBe(0);
    expect(await prisma.chatThread.count()).toBe(2);

    expect(await rowsOf(other.biz.id)).toEqual(otherBefore);
    expect(await rowsOf(suspended.biz.id)).toEqual(suspendedBefore);

    const proof = await prisma.auditLog.findMany({ where: { action: 'DELETE_BUSINESS_DATA' } });
    expect(proof).toHaveLength(1);
    expect(proof[0]).toMatchObject({
      userId: admin.id,
      businessId: null,
      entityId: closing.biz.id,
    });
    // History is protected again afterwards.
    await expect(
      prisma.auditLog.deleteMany({ where: { id: proof[0].id } })
    ).rejects.toThrow();
  });
});

describe('nightly stock check', () => {
  it('reports only quantities that differ from their movements', async () => {
    const { product, location } = await fullBusiness('Counted Shop');
    expect(await reconcileStock()).toEqual([]);
    await prisma.stockLevel.update({
      where: { productId_locationId: { productId: product.id, locationId: location.id } },
      data: { quantity: 5 },
    });
    expect(await reconcileStock()).toMatchObject([
      { productId: product.id, quantity: 5, movements: 8 },
    ]);
  });
});

describe('owner stock changes', () => {
  it('lets the owner transfer and adjust stock without switching role', async () => {
    const { biz, owner, product, location } = await fullBusiness('Owner Shop');
    const showroom = await createTestLocation(biz.id, { type: 'SHOWROOM' });
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });
    const post = (path: string, body: object) =>
      request(app)
        .post(`/api/v1/stock/${path}`)
        .set('Cookie', cookieHeader)
        .set('Idempotency-Key', `owner-${path}`)
        .send({ productId: product.id, reason: 'Owner change', ...body });

    const transfer = await post('transfer', {
      fromLocationId: location.id,
      toLocationId: showroom.id,
      quantity: 3,
    });
    expect(transfer.status).toBe(200);
    const adjust = await post('adjust', { locationId: showroom.id, type: 'COUNT', quantity: 2 });
    expect(adjust.status).toBe(200);
    expect(await reconcileStock()).toEqual([]);
  });
});

describe('error reports', () => {
  it('leave out messages, requests and users', () => {
    const event = scrubEvent({
      type: undefined,
      user: { email: 'a@b.et' },
      request: { url: 'https://x/customers?search=Abebe', data: 'secret' },
      extra: { body: 'secret' },
      exception: { values: [{ type: 'Error', value: 'Key (email)=(a@b.et) exists' }] },
    });
    expect(JSON.stringify(event)).not.toMatch(/a@b\.et|secret|Abebe/);
    expect(event.exception?.values?.[0].type).toBe('Error');
  });
});
