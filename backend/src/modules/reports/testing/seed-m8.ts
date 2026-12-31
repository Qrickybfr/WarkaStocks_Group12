import type { PrismaClient } from '@prisma/client';

const ADDIS_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function decimalToCents(value: { toString(): string } | string): bigint {
  const str = value.toString();
  const negative = str.startsWith('-');
  const normalized = negative ? str.slice(1) : str;
  const [whole, frac = ''] = normalized.split('.');
  const cents = BigInt(whole) * 100n + BigInt(frac.padEnd(2, '0').slice(0, 2));
  return negative ? -cents : cents;
}

function formatCents(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  return `${negative ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
}

function addisTodayStartUtc(now: Date = new Date()): Date {
  const addisNow = new Date(now.getTime() + ADDIS_OFFSET_MS);
  const yyyy = addisNow.getUTCFullYear();
  const mm = String(addisNow.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(addisNow.getUTCDate()).padStart(2, '0');
  return new Date(`${yyyy}-${mm}-${dd}T00:00:00+03:00`);
}

/**
 * Idempotently seeds demo data for every ACTIVE business:
 * - Dedicated low-stock products (`<TAG>-LOW-1..3`) WITHOUT modifying existing
 *   `StockLevel` rows: one at boundary (`reorderPoint`), one at `0`, one below.
 *   Each non-zero stock level gets a matching `RECEIPT` `StockMovement` so
 *   levels and movements stay reconcile-consistent.
 * - Customers (including an Amharic name) and orders across all four statuses
 *   spread over the last 30 days, plus one `COMPLETED` and one `PENDING` order
 *   dated today (Addis Ababa time) and at least one walk-in order.
 *
 * Running twice adds zero rows. Uses exact BigInt cent math (no floats).
 */
export async function seedM8Demo(
  prisma: PrismaClient,
  options?: { businessIds?: string[] }
): Promise<void> {
  const activeBusinesses = await prisma.business.findMany({
    where: {
      status: 'ACTIVE',
      ...(options?.businessIds ? { id: { in: options.businessIds } } : {}),
    },
    select: { id: true, name: true },
  });

  const todayStart = addisTodayStartUtc();

  for (const business of activeBusinesses) {
    const owner = await prisma.user.findFirst({
      where: { businessId: business.id, role: 'BUSINESS_ADMIN' },
      select: { id: true },
    });
    if (!owner) {
      continue;
    }

    const tag = business.id.slice(-6).toUpperCase();

    let depot = await prisma.location.findFirst({
      where: { businessId: business.id },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!depot) {
      depot = await prisma.location.create({
        data: {
          businessId: business.id,
          name: `${business.name} Main Depot`,
          type: 'DEPOT',
          address: 'Bole, Addis Ababa',
        },
        select: { id: true },
      });
    }

    let category = await prisma.category.findFirst({
      where: { businessId: business.id },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!category) {
      category = await prisma.category.create({
        data: {
          businessId: business.id,
          name: 'General',
        },
        select: { id: true },
      });
    }

    // 1. Dedicated low-stock demo products (never touch existing StockLevel rows)
    const lowStockSpecs = [
      { sku: `${tag}-LOW-1`, name: 'Demo Low Stock (Boundary)', qty: 5, reorderPoint: 5, price: '450.00', cost: '300.00' },
      { sku: `${tag}-LOW-2`, name: 'Demo Out of Stock (Zero)', qty: 0, reorderPoint: 4, price: '800.00', cost: '550.00' },
      { sku: `${tag}-LOW-3`, name: 'Demo Low Stock (Below)', qty: 2, reorderPoint: 6, price: '620.00', cost: '410.00' },
    ];

    for (const spec of lowStockSpecs) {
      const existing = await prisma.product.findFirst({
        where: { businessId: business.id, sku: spec.sku },
        select: { id: true },
      });
      if (existing) {
        continue;
      }

      const product = await prisma.product.create({
        data: {
          businessId: business.id,
          sku: spec.sku,
          name: spec.name,
          categoryId: category.id,
          unit: 'pcs',
          price: spec.price,
          costPrice: spec.cost,
          reorderPoint: spec.reorderPoint,
        },
        select: { id: true },
      });

      await prisma.stockLevel.create({
        data: {
          businessId: business.id,
          productId: product.id,
          locationId: depot.id,
          quantity: spec.qty,
        },
      });

      // Keep reconcile consistent: skip movement when initial quantity is 0
      if (spec.qty > 0) {
        await prisma.stockMovement.create({
          data: {
            businessId: business.id,
            productId: product.id,
            locationId: depot.id,
            type: 'RECEIPT',
            amount: spec.qty,
            reason: 'M8 demo initial stock',
            userId: owner.id,
          },
        });
      }
    }

    // 2. Orders (skip completely if business already has any sales order)
    const existingOrders = await prisma.salesOrder.count({
      where: { businessId: business.id },
    });
    if (existingOrders > 0) {
      continue;
    }

    const products = await prisma.product.findMany({
      where: { businessId: business.id, active: true },
      orderBy: { sku: 'asc' },
      select: { id: true, price: true },
    });
    if (products.length === 0) {
      continue;
    }

    const customers = await Promise.all([
      prisma.customer.create({
        data: {
          businessId: business.id,
          name: 'Abebe Bekele',
          phone: '+251911000001',
        },
      }),
      prisma.customer.create({
        data: {
          businessId: business.id,
          name: 'ሳራ ታደሰ (ቡና)',
          phone: '+251911000002',
        },
      }),
    ]);

    const orderSpecs: Array<{
      status: 'COMPLETED' | 'CONFIRMED' | 'PENDING' | 'CANCELLED';
      createdAt: Date;
      customerId: string | null;
      qty: number;
    }> = [
      { status: 'COMPLETED', createdAt: new Date(todayStart.getTime() - 25 * DAY_MS), customerId: customers[0].id, qty: 2 },
      { status: 'CONFIRMED', createdAt: new Date(todayStart.getTime() - 18 * DAY_MS), customerId: customers[1].id, qty: 1 },
      { status: 'PENDING', createdAt: new Date(todayStart.getTime() - 12 * DAY_MS), customerId: null, qty: 3 },
      { status: 'CANCELLED', createdAt: new Date(todayStart.getTime() - 7 * DAY_MS), customerId: customers[0].id, qty: 1 },
      // Today (Addis Ababa date)
      { status: 'COMPLETED', createdAt: new Date(todayStart.getTime() + 60 * 60 * 1000), customerId: customers[1].id, qty: 2 },
      { status: 'PENDING', createdAt: new Date(todayStart.getTime() + 2 * 60 * 60 * 1000), customerId: null, qty: 1 },
    ];

    for (let i = 0; i < orderSpecs.length; i++) {
      const spec = orderSpecs[i];
      const product = products[i % products.length];
      const unitCents = decimalToCents(product.price);
      const lineTotal = formatCents(unitCents * BigInt(spec.qty));

      const order = await prisma.salesOrder.create({
        data: {
          businessId: business.id,
          orderNumber: `DEMO-${tag}-${String(i + 1).padStart(3, '0')}`,
          customerId: spec.customerId,
          locationId: depot.id,
          total: lineTotal,
          status: spec.status,
          createdBy: owner.id,
          createdAt: spec.createdAt,
        },
      });

      await prisma.salesOrderItem.create({
        data: {
          businessId: business.id,
          salesOrderId: order.id,
          productId: product.id,
          quantity: spec.qty,
          unitPrice: formatCents(unitCents),
          lineTotal,
        },
      });
    }
  }
}
