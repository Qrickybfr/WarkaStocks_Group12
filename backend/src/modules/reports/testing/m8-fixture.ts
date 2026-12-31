import { deleteHistory } from '../../../shared/history';
import { randomUUID } from 'node:crypto';
import { prisma } from '../../../shared/db';

export const DEFAULT_TEST_DATABASE_URL =
  'postgresql://warka:warka_dev_password@localhost:5433/warka_stocks_test?schema=public';

/**
 * Extracts and validates that the target database name in `DATABASE_URL` ends
 * with `_test`. Throws immediately before any writes occur otherwise.
 */
export function assertTestDatabaseUrl(urlString: string | undefined): string {
  if (!urlString) {
    throw new Error('Refusing to run M8 tests: DATABASE_URL is not set.');
  }
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    throw new Error(`Refusing to run M8 tests: invalid DATABASE_URL "${urlString}".`);
  }
  const dbName = parsed.pathname.replace(/^\//, '').split('/')[0] ?? '';
  if (!dbName.endsWith('_test')) {
    throw new Error(
      `Refusing to run M8 tests against database "${dbName}". DATABASE_URL must target a database ending with "_test".`
    );
  }
  return dbName;
}

export interface FixtureUser {
  id: string;
  businessId: string | null;
}

export interface M8Fixture {
  dbName: string;
  runPrefix: string;
  businessA: string;
  businessB: string;
  emptyBusiness: string;
  inactiveBusiness: string;
  ownerA: FixtureUser;
  storeA: FixtureUser;
  salesA: FixtureUser;
  ownerB: FixtureUser;
  storeB: FixtureUser;
  salesB: FixtureUser;
  emptyOwner: FixtureUser;
  inactiveOwner: FixtureUser;
  inactiveStore: FixtureUser;
  superAdmin: FixtureUser;
  depotA: string;
  showroomA: string;
  depotB: string;
  categoryA: string;
  categoryB: string;
  productAMultiOk: string;
  productAMultiLow: string;
  productABoundary: string;
  productAFormula: string;
  productANoStock: string;
  productAInactive: string;
  productB: string;
  customerA: string;
  customerB: string;
  cleanup: () => Promise<void>;
}

/**
 * Deletes ONLY rows belonging to the specified business IDs and standalone
 * user IDs created by this fixture run. Never calls whole-table `deleteMany()`.
 */
async function cleanupFixtureRows(
  businessIds: string[],
  standaloneUserIds: string[]
): Promise<void> {
  if (businessIds.length > 0) {
    await prisma.salesOrderItem.deleteMany({ where: { businessId: { in: businessIds } } });
    await prisma.salesOrder.deleteMany({ where: { businessId: { in: businessIds } } });
    await prisma.customer.deleteMany({ where: { businessId: { in: businessIds } } });
    await deleteHistory((tx) => tx.stockMovement.deleteMany({ where: { businessId: { in: businessIds } } }));
    await prisma.stockLevel.deleteMany({ where: { businessId: { in: businessIds } } });
    await prisma.purchaseOrderItem.deleteMany({ where: { businessId: { in: businessIds } } });
    await prisma.purchaseOrder.deleteMany({ where: { businessId: { in: businessIds } } });
    await prisma.supplier.deleteMany({ where: { businessId: { in: businessIds } } });
    await prisma.product.deleteMany({ where: { businessId: { in: businessIds } } });
    await prisma.category.deleteMany({ where: { businessId: { in: businessIds } } });
    await prisma.location.deleteMany({ where: { businessId: { in: businessIds } } });
    await deleteHistory((tx) => tx.auditLog.deleteMany({ where: { businessId: { in: businessIds } } }));
    await prisma.idempotencyKey.deleteMany({ where: { businessId: { in: businessIds } } });
    await prisma.user.deleteMany({ where: { businessId: { in: businessIds } } });
    await prisma.business.deleteMany({ where: { id: { in: businessIds } } });
  }
  if (standaloneUserIds.length > 0) {
    await deleteHistory((tx) => tx.auditLog.deleteMany({ where: { userId: { in: standaloneUserIds } } }));
    await prisma.user.deleteMany({ where: { id: { in: standaloneUserIds } } });
  }
}

/**
 * Seeds an isolated M8 test fixture with a unique run prefix and returns a
 * `cleanup()` callback that removes only the rows created by this call.
 */
export async function seedM8Fixture(): Promise<M8Fixture> {
  const dbName = assertTestDatabaseUrl(process.env.DATABASE_URL);
  const runPrefix = `m8-${Date.now()}-${randomUUID().slice(0, 8)}`;

  const createdBusinessIds: string[] = [];
  const createdStandaloneUserIds: string[] = [];

  const createBusiness = async (label: string, status: 'ACTIVE' | 'PENDING' = 'ACTIVE') => {
    const biz = await prisma.business.create({
      data: { name: `${runPrefix}-${label}`, status },
    });
    createdBusinessIds.push(biz.id);
    return biz;
  };

  const createUser = async (
    businessId: string | null,
    role: 'BUSINESS_ADMIN' | 'STOREKEEPER' | 'SALES_REP' | 'SUPER_ADMIN',
    label: string
  ): Promise<FixtureUser> => {
    const user = await prisma.user.create({
      data: {
        businessId,
        role,
        email: `${runPrefix}-${label}@test.local`,
        name: `${runPrefix} ${label}`,
        passwordHash: 'test-password-hash',
      },
    });
    if (businessId === null) {
      createdStandaloneUserIds.push(user.id);
    }
    return { id: user.id, businessId: user.businessId };
  };

  try {
    const superAdmin = await createUser(null, 'SUPER_ADMIN', 'super');
    const businessA = await createBusiness('biz-a');
    const businessB = await createBusiness('biz-b');
    const emptyBusiness = await createBusiness('biz-empty');
    const inactiveBusiness = await createBusiness('biz-inactive', 'PENDING');

    const ownerA = await createUser(businessA.id, 'BUSINESS_ADMIN', 'owner-a');
    const storeA = await createUser(businessA.id, 'STOREKEEPER', 'store-a');
    const salesA = await createUser(businessA.id, 'SALES_REP', 'sales-a');
    const ownerB = await createUser(businessB.id, 'BUSINESS_ADMIN', 'owner-b');
    const storeB = await createUser(businessB.id, 'STOREKEEPER', 'store-b');
    const salesB = await createUser(businessB.id, 'SALES_REP', 'sales-b');
    const emptyOwner = await createUser(emptyBusiness.id, 'BUSINESS_ADMIN', 'owner-empty');
    const inactiveOwner = await createUser(inactiveBusiness.id, 'BUSINESS_ADMIN', 'owner-inactive');
    const inactiveStore = await createUser(inactiveBusiness.id, 'STOREKEEPER', 'store-inactive');

    const depotA = await prisma.location.create({
      data: { businessId: businessA.id, name: 'A Main Depot', type: 'DEPOT' },
    });
    const showroomA = await prisma.location.create({
      data: { businessId: businessA.id, name: 'A Showroom', type: 'SHOWROOM' },
    });
    const depotB = await prisma.location.create({
      data: { businessId: businessB.id, name: 'B Main Depot', type: 'DEPOT' },
    });

    const categoryA = await prisma.category.create({
      data: { businessId: businessA.id, name: 'A Supplies' },
    });
    const categoryB = await prisma.category.create({
      data: { businessId: businessB.id, name: 'B Supplies' },
    });

    // Business A products covering every low-stock & CSV edge case
    const [prodMultiOk, prodMultiLow, prodBoundary, prodFormula, prodNoStock] =
      await Promise.all([
        prisma.product.create({
          data: {
            businessId: businessA.id,
            sku: 'A-MULTI-OK',
            name: 'Multi Location Sufficient',
            categoryId: categoryA.id,
            unit: 'pcs',
            price: '100.00',
            costPrice: '50.00',
            reorderPoint: 5,
          },
        }),
        prisma.product.create({
          data: {
            businessId: businessA.id,
            sku: 'A-MULTI-LOW',
            name: 'Multi Location Low',
            categoryId: categoryA.id,
            unit: 'pcs',
            price: '200.00',
            costPrice: '100.25',
            reorderPoint: 5,
          },
        }),
        prisma.product.create({
          data: {
            businessId: businessA.id,
            sku: 'A-BOUNDARY',
            name: 'Boundary, "Coffee"\nቡና',
            categoryId: categoryA.id,
            unit: 'pcs',
            price: '1250.50',
            costPrice: '900.00',
            reorderPoint: 5,
          },
        }),
        prisma.product.create({
          data: {
            businessId: businessA.id,
            sku: 'A-FORMULA',
            name: '=Injection Product',
            categoryId: categoryA.id,
            unit: 'pcs',
            price: '150.00',
            costPrice: '75.50',
            reorderPoint: 10,
          },
        }),
        prisma.product.create({
          data: {
            businessId: businessA.id,
            sku: 'A-NO-STOCK',
            name: 'No Stock Rows Yet',
            categoryId: categoryA.id,
            unit: 'pcs',
            price: '500.00',
            costPrice: '300.00',
            reorderPoint: 2,
          },
        }),
      ]);

    const prodInactive = await prisma.product.create({
      data: {
        businessId: businessA.id,
        sku: 'A-INACTIVE',
        name: 'Inactive Product With Stock',
        categoryId: categoryA.id,
        unit: 'pcs',
        price: '999.00',
        costPrice: '500.00',
        reorderPoint: 100,
        active: false,
      },
    });

    await prisma.stockLevel.createMany({
      data: [
        // 100 + 3 = 103 > 5 -> NOT low stock even though showroom alone is 3 <= 5
        { businessId: businessA.id, productId: prodMultiOk.id, locationId: depotA.id, quantity: 100 },
        { businessId: businessA.id, productId: prodMultiOk.id, locationId: showroomA.id, quantity: 3 },
        // 2 + 2 = 4 <= 5 -> LOW stock
        { businessId: businessA.id, productId: prodMultiLow.id, locationId: depotA.id, quantity: 2 },
        { businessId: businessA.id, productId: prodMultiLow.id, locationId: showroomA.id, quantity: 2 },
        // 5 <= 5 -> LOW stock (exact boundary)
        { businessId: businessA.id, productId: prodBoundary.id, locationId: depotA.id, quantity: 5 },
        // 2 <= 10 -> LOW stock (formula injection)
        { businessId: businessA.id, productId: prodFormula.id, locationId: depotA.id, quantity: 2 },
        // Inactive product with stock (MUST be excluded when ACTIVE_PRODUCTS_ONLY = true)
        { businessId: businessA.id, productId: prodInactive.id, locationId: depotA.id, quantity: 50 },
        // prodNoStock intentionally has ZERO stock rows (total 0 <= 2 -> LOW stock)
      ],
    });

    const prodB = await prisma.product.create({
      data: {
        businessId: businessB.id,
        sku: 'B-ONE',
        name: 'B Highly Different',
        categoryId: categoryB.id,
        unit: 'pcs',
        price: '9999.99',
        costPrice: '7000.00',
        reorderPoint: 20,
      },
    });
    await prisma.stockLevel.create({
      data: {
        businessId: businessB.id,
        productId: prodB.id,
        locationId: depotB.id,
        quantity: 7,
      },
    });

    const customerA = await prisma.customer.create({
      data: {
        businessId: businessA.id,
        name: 'A, "Customer"\nቡና',
        phone: '+251111111111',
      },
    });
    const customerB = await prisma.customer.create({
      data: {
        businessId: businessB.id,
        name: 'B Business Customer',
        phone: '+251222222222',
      },
    });

    const comp1 = await prisma.salesOrder.create({
      data: {
        businessId: businessA.id,
        orderNumber: 'A-COMP-1',
        customerId: customerA.id,
        total: '1250.50',
        status: 'COMPLETED',
        createdBy: ownerA.id,
        createdAt: new Date('2026-01-10T00:00:00.000Z'), // 2026-01-10 03:00 EAT
      },
    });
    await prisma.salesOrderItem.createMany({
      data: [
        {
          businessId: businessA.id,
          salesOrderId: comp1.id,
          productId: prodBoundary.id,
          quantity: 1,
          unitPrice: '1250.50',
          lineTotal: '1250.50',
        },
        {
          businessId: businessA.id,
          salesOrderId: comp1.id,
          productId: prodMultiOk.id,
          quantity: 1,
          unitPrice: '0.00',
          lineTotal: '0.00',
        },
      ],
    });

    // 2026-01-10T21:30:00Z = 2026-01-11T00:30:00+03:00 (next day in Addis Ababa!)
    const comp2 = await prisma.salesOrder.create({
      data: {
        businessId: businessA.id,
        orderNumber: 'A-COMP-2',
        customerId: null, // walk-in
        total: '749.50',
        status: 'COMPLETED',
        createdBy: ownerA.id,
        createdAt: new Date('2026-01-10T21:30:00.000Z'),
      },
    });
    await prisma.salesOrderItem.create({
      data: {
        businessId: businessA.id,
        salesOrderId: comp2.id,
        productId: prodMultiOk.id,
        quantity: 2,
        unitPrice: '374.75',
        lineTotal: '749.50',
      },
    });

    // 2026-01-11T20:59:59.999Z = 2026-01-11T23:59:59.999+03:00 (last ms of Jan 11 EAT!)
    const compLast = await prisma.salesOrder.create({
      data: {
        businessId: businessA.id,
        orderNumber: 'A-COMP-LAST',
        customerId: customerA.id,
        total: '100.25',
        status: 'COMPLETED',
        createdBy: ownerA.id,
        createdAt: new Date('2026-01-11T20:59:59.999Z'),
      },
    });
    await prisma.salesOrderItem.create({
      data: {
        businessId: businessA.id,
        salesOrderId: compLast.id,
        productId: prodMultiLow.id,
        quantity: 1,
        unitPrice: '100.25',
        lineTotal: '100.25',
      },
    });

    const conf = await prisma.salesOrder.create({
      data: {
        businessId: businessA.id,
        orderNumber: 'A-CONF',
        customerId: customerA.id,
        total: '999.00',
        status: 'CONFIRMED',
        createdBy: salesA.id,
        createdAt: new Date('2026-01-11T12:00:00.000Z'),
      },
    });
    await prisma.salesOrderItem.create({
      data: {
        businessId: businessA.id,
        salesOrderId: conf.id,
        productId: prodMultiOk.id,
        quantity: 1,
        unitPrice: '999.00',
        lineTotal: '999.00',
      },
    });

    await prisma.salesOrder.createMany({
      data: [
        {
          businessId: businessA.id,
          orderNumber: 'A-PEND-11',
          customerId: customerA.id,
          total: '111.00',
          status: 'PENDING',
          createdBy: salesA.id,
          createdAt: new Date('2026-01-11T10:00:00.000Z'),
        },
        {
          businessId: businessA.id,
          orderNumber: 'A-PEND-12',
          customerId: null,
          total: '333.00',
          status: 'PENDING',
          createdBy: salesA.id,
          createdAt: new Date('2026-01-12T12:00:00.000Z'),
        },
        {
          businessId: businessA.id,
          orderNumber: 'A-CANCEL',
          customerId: customerA.id,
          total: '777.00',
          status: 'CANCELLED',
          createdBy: salesA.id,
          createdAt: new Date('2026-01-13T12:00:00.000Z'),
        },
        {
          businessId: businessB.id,
          orderNumber: 'B-COMP',
          customerId: customerB.id,
          total: '20000.00',
          status: 'COMPLETED',
          createdBy: ownerB.id,
          createdAt: new Date('2026-01-11T12:00:00.000Z'),
        },
      ],
    });

    return {
      dbName,
      runPrefix,
      businessA: businessA.id,
      businessB: businessB.id,
      emptyBusiness: emptyBusiness.id,
      inactiveBusiness: inactiveBusiness.id,
      ownerA,
      storeA,
      salesA,
      ownerB,
      storeB,
      salesB,
      emptyOwner,
      inactiveOwner,
      inactiveStore,
      superAdmin,
      depotA: depotA.id,
      showroomA: showroomA.id,
      depotB: depotB.id,
      categoryA: categoryA.id,
      categoryB: categoryB.id,
      productAMultiOk: prodMultiOk.id,
      productAMultiLow: prodMultiLow.id,
      productABoundary: prodBoundary.id,
      productAFormula: prodFormula.id,
      productANoStock: prodNoStock.id,
      productAInactive: prodInactive.id,
      productB: prodB.id,
      customerA: customerA.id,
      customerB: customerB.id,
      cleanup: () => cleanupFixtureRows(createdBusinessIds, createdStandaloneUserIds),
    };
  } catch (err) {
    await cleanupFixtureRows(createdBusinessIds, createdStandaloneUserIds);
    throw err;
  }
}
