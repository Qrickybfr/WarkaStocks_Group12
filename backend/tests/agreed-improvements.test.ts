import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { SignJWT } from 'jose';
import { app } from '../src/app';
import { env } from '../src/config/env';
import { parseExtraction } from '../src/modules/ai-import/gemini';
import { runRestockNightlyForBusiness } from '../src/modules/restock/runs';
import { prisma } from '../src/shared/db';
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
let key = 0;
const nextKey = () => `agreed-${(key += 1)}`;

async function setup() {
  const biz = await createTestBusiness();
  const branchA = await createTestLocation(biz.id, { name: 'Bole', type: 'SHOWROOM' });
  const branchB = await createTestLocation(biz.id, { name: 'Merkato', type: 'DEPOT' });
  const category = await createTestCategory(biz.id);
  const product = await createTestProduct(biz.id, category.id, { price: '100.00', name: 'Phone' });
  await prisma.stockLevel.createMany({
    data: [branchA, branchB].map((l) => ({
      businessId: biz.id,
      productId: product.id,
      locationId: l.id,
      quantity: 10,
    })),
  });
  const owner = await createTestUser({ businessId: biz.id, name: 'Owner' });
  const rep = await createTestUser({ businessId: biz.id, role: 'SALES_REP', name: 'Rep A' });
  await prisma.user.update({ where: { id: rep.id }, data: { locationId: branchA.id } });
  const keeper = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' });
  await prisma.user.update({ where: { id: keeper.id }, data: { locationId: branchA.id } });
  const cookie = async (role: 'BUSINESS_ADMIN' | 'SALES_REP' | 'STOREKEEPER', userId: string) =>
    (await loginAs(role, { businessId: biz.id, userId })).cookieHeader;
  return {
    biz,
    branchA,
    branchB,
    category,
    product,
    owner,
    rep,
    ownerCookie: await cookie('BUSINESS_ADMIN', owner.id),
    repCookie: await cookie('SALES_REP', rep.id),
    keeperCookie: await cookie('STOREKEEPER', keeper.id),
  };
}

type Setup = Awaited<ReturnType<typeof setup>>;

const stockAt = async (productId: string, locationId: string) =>
  (
    await prisma.stockLevel.findUniqueOrThrow({
      where: { productId_locationId: { productId, locationId } },
    })
  ).quantity;

const createOrder = (t: Setup, cookie: string, body: Record<string, unknown> = {}) =>
  request(app)
    .post('/api/v1/orders')
    .set('Cookie', cookie)
    .set('Idempotency-Key', nextKey())
    .send({
      locationId: t.branchA.id,
      items: [{ productId: t.product.id, quantity: 2 }],
      ...body,
    });

beforeEach(truncateAllTables);

describe('order lifecycle', () => {
  it('saves a pending order without taking stock, edits it, confirms it once and completes it', async () => {
    const t = await setup();
    const customer = await createTestCustomer(t.biz.id, { name: 'Abebe' });

    const created = await createOrder(t, t.repCookie, { status: 'PENDING' });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      status: 'PENDING',
      locationId: t.branchA.id,
      locationName: 'Bole',
      createdByName: 'Rep A',
      confirmedAt: null,
      total: '200.00',
    });
    expect(await stockAt(t.product.id, t.branchA.id)).toBe(10);
    const url = `/api/v1/orders/${created.body.id}`;

    const tooEarly = await request(app).post(`${url}/complete`).set('Cookie', t.repCookie);
    expect(tooEarly.status).toBe(409);

    const edited = await request(app)
      .patch(url)
      .set('Cookie', t.repCookie)
      .send({ customerId: customer.id, items: [{ productId: t.product.id, quantity: 3 }] });
    expect(edited.status).toBe(200);
    expect(edited.body.total).toBe('300.00');
    expect(edited.body.customer.name).toBe('Abebe');

    const [first, second] = [
      await request(app).post(`${url}/confirm`).set('Cookie', t.repCookie),
      await request(app).post(`${url}/confirm`).set('Cookie', t.repCookie),
    ];
    expect(first.status).toBe(200);
    expect(first.body.confirmedAt).not.toBeNull();
    expect(second.status).toBe(409);
    expect(await stockAt(t.product.id, t.branchA.id)).toBe(7);

    const lateEdit = await request(app)
      .patch(url)
      .set('Cookie', t.repCookie)
      .send({ customerId: null });
    expect(lateEdit.status).toBe(409);

    const completed = await request(app).post(`${url}/complete`).set('Cookie', t.repCookie);
    expect(completed.body.status).toBe('COMPLETED');
    expect(completed.body.completedAt).not.toBeNull();
  });

  it('leaves a pending order pending when stock is short, and cancelling it returns no stock', async () => {
    const t = await setup();
    const created = await createOrder(t, t.ownerCookie, {
      status: 'PENDING',
      items: [{ productId: t.product.id, quantity: 11 }],
    });
    const url = `/api/v1/orders/${created.body.id}`;

    const confirm = await request(app).post(`${url}/confirm`).set('Cookie', t.ownerCookie);
    expect(confirm.status).toBe(409);
    expect(confirm.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect((await request(app).get(url).set('Cookie', t.ownerCookie)).body.status).toBe('PENDING');

    const cancel = await request(app).post(`${url}/cancel`).set('Cookie', t.ownerCookie);
    expect(cancel.body.status).toBe('CANCELLED');
    expect(await stockAt(t.product.id, t.branchA.id)).toBe(10);
    expect(await prisma.stockMovement.count()).toBe(0);
  });

  it('keeps a sales rep to the orders of their own branch', async () => {
    const t = await setup();
    const other = await createOrder(t, t.ownerCookie, { locationId: t.branchB.id });
    await createOrder(t, t.repCookie);

    const list = await request(app).get('/api/v1/orders').set('Cookie', t.repCookie);
    expect(list.body.total).toBe(1);
    expect(list.body.items[0].locationId).toBe(t.branchA.id);
    for (const step of ['confirm', 'complete', 'cancel']) {
      const res = await request(app)
        .post(`/api/v1/orders/${other.body.id}/${step}`)
        .set('Cookie', t.repCookie);
      expect(res.status).toBe(404);
    }

    const filtered = await request(app)
      .get('/api/v1/orders')
      .query({ locationId: t.branchB.id })
      .set('Cookie', t.ownerCookie);
    expect(filtered.body.total).toBe(1);
  });
});

describe('customers', () => {
  it('records which sales rep captured the customer and finds customers by phone', async () => {
    const t = await setup();
    const created = await request(app).post('/api/v1/customers').set('Cookie', t.repCookie).send({
      name: 'Sara',
      phone: '+251922333444',
      email: 'sara@example.et',
      address: 'Piassa',
      notes: 'Pays by transfer',
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      notes: 'Pays by transfer',
      createdBy: t.rep.id,
      createdByName: 'Rep A',
    });

    const found = await request(app)
      .get('/api/v1/customers')
      .query({ q: '922333' })
      .set('Cookie', t.ownerCookie);
    expect(found.body.items.map((c: { name: string }) => c.name)).toEqual(['Sara']);
  });
});

describe('purchase orders', () => {
  it('numbers restock approvals and manual orders from one sequence', async () => {
    const t = await setup();
    const supplier = await createTestSupplier(t.biz.id);
    const manual = () =>
      request(app)
        .post('/api/v1/purchase-orders')
        .set('Cookie', t.ownerCookie)
        .send({
          supplierId: supplier.id,
          locationId: t.branchA.id,
          items: [{ productId: t.product.id, quantity: 1, unitCost: '60.00' }],
        });

    const first = await manual();
    expect(first.body.poNumber).toBe('PO-000001');
    await request(app)
      .post(`/api/v1/purchase-orders/${first.body.id}/issue`)
      .set('Cookie', t.ownerCookie)
      .expect(200);

    const approved = await request(app)
      .post(`/api/v1/restock/suggestions/${t.product.id}/approve`)
      .set('Cookie', t.ownerCookie)
      .send({ supplierId: supplier.id, locationId: t.branchA.id, quantity: 5 });
    expect(approved.status).toBe(201);
    expect(approved.body.poNumber).toBe('PO-000002');
    expect((await manual()).body.poNumber).toBe('PO-000003');
  });

  it('keeps ordering with the owner', async () => {
    const t = await setup();
    for (const cookie of [t.repCookie, t.keeperCookie]) {
      const res = await request(app).post('/api/v1/purchase-orders').set('Cookie', cookie).send({});
      expect(res.status).toBe(403);
    }
  });
});

describe('branch-based reports', () => {
  it('buckets by Addis Ababa day and filters sales, stock and purchases by branch', async () => {
    const t = await setup();
    // 01:30 on 10 March in Addis Ababa is still 9 March in UTC.
    const createdAt = new Date('2026-03-09T22:30:00.000Z');
    await prisma.salesOrder.createMany({
      data: [t.branchA, t.branchB].map((branch, i) => ({
        businessId: t.biz.id,
        orderNumber: `SO-R-${i}`,
        locationId: branch.id,
        total: i === 0 ? '100.00' : '250.00',
        status: 'COMPLETED' as const,
        createdBy: t.rep.id,
        createdAt,
      })),
    });
    const get = (path: string, query: Record<string, string> = {}) =>
      request(app).get(`/api/v1/reports/${path}`).query(query).set('Cookie', t.ownerCookie);

    const sales = await get('sales', { from: '2026-03-10', to: '2026-03-10' });
    expect(sales.body.daily).toEqual([{ date: '2026-03-10', total: '350.00', orders: 2 }]);
    expect(sales.body.byBranch.map((b: { branchName: string }) => b.branchName)).toEqual([
      'Merkato',
      'Bole',
    ]);

    const oneBranch = await get('sales', { locationId: t.branchA.id });
    expect(oneBranch.body.summary.totalSales).toBe('100.00');
    const salesCsv = await get('sales.csv', { locationId: t.branchA.id });
    expect(salesCsv.status).toBe(200);
    expect(salesCsv.text).toContain('SO-R-0');
    expect(salesCsv.text).not.toContain('SO-R-1');

    const stockCsv = await get('stock.csv', { locationId: t.branchB.id });
    expect(stockCsv.text).toContain('Merkato');
    expect(stockCsv.text).not.toContain('Bole');

    const supplier = await createTestSupplier(t.biz.id, { name: 'Tana Imports' });
    await prisma.purchaseOrder.create({
      data: {
        businessId: t.biz.id,
        poNumber: 'PO-R-1',
        supplierId: supplier.id,
        locationId: t.branchB.id,
        status: 'PARTIALLY_RECEIVED',
        issuedAt: createdAt,
        expectedDate: new Date(Date.now() - DAY),
        items: {
          create: {
            businessId: t.biz.id,
            productId: t.product.id,
            quantityOrdered: 10,
            quantityReceived: 4,
            unitCost: '50.00',
          },
        },
      },
    });
    const purchases = await get('purchases', { locationId: t.branchB.id });
    expect(purchases.body.summary).toEqual({
      orderCount: 1,
      orderedValue: '500.00',
      receivedValue: '200.00',
      outstandingValue: '300.00',
      overdueCount: 1,
    });
    expect(purchases.body.bySupplier[0].name).toBe('Tana Imports');
    expect((await get('purchases', { locationId: t.branchA.id })).body.orders).toEqual([]);
    expect((await get('purchases.csv')).text).toContain('PO-R-1');

    const dashboard = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Cookie', t.ownerCookie);
    expect(dashboard.body.purchasing).toMatchObject({
      openCount: 1,
      outstandingValue: '300.00',
      overdueCount: 1,
    });

    const forKeeper = await request(app)
      .get('/api/v1/reports/purchases')
      .set('Cookie', t.keeperCookie);
    expect(forKeeper.status).toBe(403);
  });
});

describe('notifications', () => {
  it('lists out-of-stock and low items, and follows the alert settings', async () => {
    const t = await setup();
    await prisma.stockLevel.updateMany({ data: { quantity: 0 } });
    const low = await createTestProduct(t.biz.id, t.category.id, { name: 'Cable' });
    await prisma.stockLevel.create({
      data: { businessId: t.biz.id, productId: low.id, locationId: t.branchA.id, quantity: 2 },
    });
    const types = async (cookie: string) => {
      const res = await request(app).get('/api/v1/dashboard/notifications').set('Cookie', cookie);
      expect(res.status).toBe(200);
      return res.body.items.map((i: { type: string }) => i.type);
    };
    expect(await types(t.ownerCookie)).toEqual(['OUT_OF_STOCK', 'LOW_STOCK']);

    await request(app)
      .patch('/api/v1/settings/inventory')
      .set('Cookie', t.ownerCookie)
      .send({ restockSettings: { notifyLowStock: false } })
      .expect(200);
    expect(await types(t.keeperCookie)).toEqual(['OUT_OF_STOCK']);
  });
});

describe('restock automation', () => {
  it('calculates reorder points and saves draft orders only when switched on', async () => {
    const t = await setup();
    const supplier = await createTestSupplier(t.biz.id);
    await prisma.purchaseOrder.create({
      data: {
        businessId: t.biz.id,
        poNumber: 'PO-OLD',
        supplierId: supplier.id,
        locationId: t.branchB.id,
        status: 'RECEIVED',
        items: {
          create: {
            businessId: t.biz.id,
            productId: t.product.id,
            quantityOrdered: 1,
            quantityReceived: 1,
            unitCost: '60.00',
          },
        },
      },
    });
    for (const age of [50, 10]) {
      await prisma.salesOrder.create({
        data: {
          businessId: t.biz.id,
          orderNumber: `SO-F-${age}`,
          total: '0.00',
          status: 'COMPLETED',
          createdBy: t.owner.id,
          createdAt: new Date(Date.now() - age * DAY),
          items: {
            create: {
              businessId: t.biz.id,
              productId: t.product.id,
              quantity: 100,
              unitPrice: '1.00',
              lineTotal: '100.00',
            },
          },
        },
      });
    }
    const drafts = () => prisma.purchaseOrder.findMany({ where: { status: 'DRAFT' } });

    expect(await runRestockNightlyForBusiness(t.biz.id, '2026-01-01')).toBe(true);
    expect(await drafts()).toEqual([]);

    await request(app)
      .patch('/api/v1/settings/inventory')
      .set('Cookie', t.ownerCookie)
      .send({
        restockSettings: { autoGenerateDraftPO: true, autoReorderPoints: true, leadTimeBufferDays: 2 },
      })
      .expect(200);

    // 200 sold in 50 days: 4 a day, daily deviation 19.6. Over a 3-day lead time that
    // is 12 units plus 1.65 x 19.6 x sqrt(3) = 57 (rounded up) of safety stock.
    const suggestions = await request(app)
      .get('/api/v1/restock/suggestions')
      .set('Cookie', t.ownerCookie);
    expect(suggestions.body.items[0]).toMatchObject({
      reorderMode: 'AUTO',
      safetyStock: 57,
      reorderPoint: 69,
      onHand: 20,
      suggestedQty: 20,
    });

    await runRestockNightlyForBusiness(t.biz.id, '2026-01-02');
    await runRestockNightlyForBusiness(t.biz.id, '2026-01-03');
    const saved = await drafts();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ supplierId: supplier.id, locationId: t.branchB.id });
  });
});

describe('stock import', () => {
  const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(32)]);
  const geminiAnswer = (rows: unknown) => ({
    candidates: [{ content: { parts: [{ text: JSON.stringify(rows) }] } }],
  });
  const extract = (cookie: string, body: Buffer = PNG) =>
    request(app)
      .post('/api/v1/ai/import/extract')
      .set('Cookie', cookie)
      .set('Content-Type', 'image/png')
      .send(body);
  const confirm = (cookie: string, body: Record<string, unknown>, idempotencyKey = nextKey()) =>
    request(app)
      .post('/api/v1/ai/import/confirm')
      .set('Cookie', cookie)
      .set('Idempotency-Key', idempotencyKey)
      .send(body);

  afterEach(() => {
    vi.unstubAllGlobals();
    env.GEMINI_API_KEY = undefined;
  });

  it('reports photo reading as unavailable without a key, and rejects files that are not photos', async () => {
    const t = await setup();
    env.GEMINI_API_KEY = undefined;
    const noKey = await extract(t.keeperCookie);
    expect(noKey.status).toBe(503);
    expect(noKey.body.error.code).toBe('AI_UNAVAILABLE');
    expect((await extract(t.keeperCookie, Buffer.from('not really a png file'))).status).toBe(400);
    expect((await extract(t.repCookie)).status).toBe(403);
  });

  it('reads prices, and treats the price on a line about a sale as the selling price', () => {
    const line = { name: 'Samsung Ultra', unit: 'pcs', confidence: 0.9 };
    const rows = parseExtraction(
      geminiAnswer([
        { ...line, quantity: 10, costPrice: 9500, sellingPrice: null, sold: false },
        { ...line, quantity: 2, costPrice: 10500, sellingPrice: null, sold: true },
        { ...line, quantity: 1, costPrice: -5, sellingPrice: 'x' },
      ])
    );
    expect(rows).toMatchObject([
      { costPrice: '9500.00', sellingPrice: null, sold: false },
      { costPrice: null, sellingPrice: '10500.00', sold: true },
      { costPrice: null, sellingPrice: null, sold: false },
    ]);
  });

  it('tries the second model when the first is busy, and reports it when both are', async () => {
    const t = await setup();
    env.GEMINI_API_KEY = 'fake-key-for-tests';
    const busy = () => new Response('{}', { status: 503 });
    const fetchMock = vi
      .fn(async (_url: string) => busy())
      .mockImplementationOnce(async () => busy())
      .mockImplementationOnce(async () =>
        Response.json(geminiAnswer([{ name: 'phone', quantity: 1, unit: 'pcs', confidence: 0.9 }]))
      );
    vi.stubGlobal('fetch', fetchMock);

    expect((await extract(t.keeperCookie)).status).toBe(201);
    expect(fetchMock.mock.calls[0][0]).toContain(env.GEMINI_MODEL);
    expect(fetchMock.mock.calls[1][0]).toContain(env.GEMINI_FALLBACK_MODEL);

    const bothBusy = await extract(t.keeperCookie);
    expect(bothBusy.status).toBe(503);
    expect(bothBusy.body.error.code).toBe('AI_UNAVAILABLE');
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('matches rows to products, saves nothing until confirmed, then adds stock once', async () => {
    const t = await setup();
    env.GEMINI_API_KEY = 'fake-key-for-tests';
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json(
        geminiAnswer([
          { name: 'phone', quantity: 5, unit: 'pcs', confidence: 0.9 },
          { name: 'ገመድ', quantity: null, unit: 'dozen', confidence: 0.4 },
        ])
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const draft = await extract(t.keeperCookie);
    expect(draft.status).toBe(201);
    expect(draft.body.rows).toEqual([
      expect.objectContaining({ quantity: 5, matchedProductId: t.product.id }),
      expect.objectContaining({ rawName: 'ገመድ', quantity: null, unit: 'other', matchedProductId: null }),
    ]);
    expect(String(fetchMock.mock.calls[0][0])).not.toContain('fake-key');
    expect(await stockAt(t.product.id, t.branchA.id)).toBe(10);

    const body = {
      importId: draft.body.id,
      locationId: t.branchA.id,
      rows: [
        { action: 'UPDATE', productId: t.product.id, quantity: 5 },
        {
          action: 'CREATE',
          name: 'ገመድ',
          sku: 'CBL-1',
          unit: 'pcs',
          price: '50.00',
          costPrice: '30.00',
          quantity: 7,
        },
      ],
    };
    const sameKey = nextKey();
    const saved = await confirm(t.keeperCookie, body, sameKey);
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ createdProducts: 1, updatedProducts: 1, unitsAdded: 12 });
    expect((await confirm(t.keeperCookie, body, sameKey)).body).toEqual(saved.body);
    expect((await confirm(t.keeperCookie, body)).status).toBe(409);
    expect(await stockAt(t.product.id, t.branchA.id)).toBe(15);
    expect(await prisma.stockMovement.count({ where: { type: 'OPENING_IMPORT' } })).toBe(2);
  });

  it('saves none of the rows when one is bad, and keeps storekeepers to their branch', async () => {
    const t = await setup();
    const good = { action: 'UPDATE', productId: t.product.id, quantity: 5 };
    const clash = {
      action: 'CREATE',
      name: 'Other',
      sku: t.product.sku.toLowerCase(),
      unit: 'pcs',
      price: '1',
      costPrice: '1',
      quantity: 1,
    };
    const bad = await confirm(t.ownerCookie, { locationId: t.branchA.id, rows: [good, clash] });
    expect(bad.status).toBe(409);
    expect(await stockAt(t.product.id, t.branchA.id)).toBe(10);

    const elsewhere = await confirm(t.keeperCookie, { locationId: t.branchB.id, rows: [good] });
    expect(elsewhere.status).toBe(403);
    const typed = await confirm(t.ownerCookie, { locationId: t.branchB.id, rows: [good] });
    expect(typed.status).toBe(200);
    expect(await stockAt(t.product.id, t.branchB.id)).toBe(15);
  });

  it('refuses answers that hold no usable rows', () => {
    for (const payload of [{}, geminiAnswer([]), geminiAnswer('hello'), geminiAnswer([{ name: ' ' }])]) {
      expect(() => parseExtraction(payload)).toThrow(/could be read/);
    }
  });
});

describe('safeguards', () => {
  it('signs a user out after 30 minutes without activity, and activity keeps them in', async () => {
    const t = await setup();
    const secret = new TextEncoder().encode(env.JWT_SECRET);
    const minutesAgo = (m: number) => Math.floor(Date.now() / 1000) - m * 60;
    const sign = (claims: Record<string, unknown>, iat: number) =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(t.owner.id)
        .setIssuedAt(iat)
        .setExpirationTime('12h')
        .sign(secret);
    const session = await sign(
      { businessId: t.biz.id, role: 'BUSINESS_ADMIN' },
      minutesAgo(31)
    );

    const idle = await request(app).get('/api/v1/products').set('Cookie', `ws_session=${session}`);
    expect(idle.status).toBe(401);
    expect(idle.body.error.code).toBe('SESSION_EXPIRED');

    const seen = await sign({ kind: 'activity' }, minutesAgo(5));
    const active = await request(app)
      .get('/api/v1/products')
      .set('Cookie', `ws_session=${session}; ws_seen=${seen}`);
    expect(active.status).toBe(200);
    expect(active.headers['set-cookie']?.[0]).toContain('ws_seen=');

    // A session token cannot stand in for the activity token.
    const forged = await request(app)
      .get('/api/v1/products')
      .set('Cookie', `ws_session=${session}; ws_seen=${session}`);
    expect(forged.status).toBe(401);
  });

  it('audits failed sign-ins with the reason', async () => {
    const t = await setup();
    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: t.owner.email, password: 'wrong' })
      .expect(401);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'LOGIN_FAILED' } });
    expect(log.metadata).toEqual({ reason: 'WRONG_PASSWORD' });
  });

  it('rejects an Idempotency-Key reused for a different request', async () => {
    const t = await setup();
    const send = (quantity: number) =>
      request(app)
        .post('/api/v1/orders')
        .set('Cookie', t.ownerCookie)
        .set('Idempotency-Key', 'same-key')
        .send({ locationId: t.branchA.id, items: [{ productId: t.product.id, quantity }] });
    expect((await send(1)).status).toBe(201);
    expect((await send(1)).status).toBe(201);
    const different = await send(2);
    expect(different.status).toBe(409);
    expect(different.body.error.code).toBe('IDEMPOTENCY_CONFLICT');
    expect(await stockAt(t.product.id, t.branchA.id)).toBe(9);
  });

  it('refuses changes to history and links between businesses in the database itself', async () => {
    const t = await setup();
    await createOrder(t, t.ownerCookie);
    await expect(prisma.stockMovement.updateMany({ data: { amount: 0 } })).rejects.toThrow();
    await expect(prisma.auditLog.deleteMany()).rejects.toThrow();

    const other = await createTestBusiness();
    const foreign = await createTestCustomer(other.id);
    await expect(
      prisma.salesOrder.create({
        data: {
          businessId: t.biz.id,
          orderNumber: 'SO-X',
          total: '0.00',
          createdBy: t.owner.id,
          customerId: foreign.id,
        },
      })
    ).rejects.toThrow();
  });
});
