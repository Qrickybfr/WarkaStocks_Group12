import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import type { Role } from '@prisma/client';
import { hashPassword } from '../shared/auth/password';
import { pool, prisma } from '../shared/db';

function generatePassword(): string {
  // Printable random password (16 bytes base64url -> 22 chars + mixed class suffix)
  return `${randomBytes(12).toString('base64url')}A1!`;
}

function daysAgo(days: number): Date {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - days);
  return d;
}

export function assertCanRunDemoSeed(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV === 'production' && env.CONFIRM_DEMO_SEED !== 'YES') {
    throw new Error(
      'Refusing to run demo seed in production. Set CONFIRM_DEMO_SEED=YES only if you explicitly intend to populate demo data.'
    );
  }
}

async function seedDemoBusiness(
  businessName: string,
  domain: string,
  skuPrefix: string
): Promise<Array<{ email: string; role: string; password: string }>> {
  const credentials: Array<{ email: string; role: string; password: string }> = [];

  const business = await prisma.business.create({
    data: {
      name: businessName,
      status: 'ACTIVE',
      phone: '+251911000000',
      address: 'Bole, Addis Ababa',
    },
  });

  const depot = await prisma.location.create({
    data: {
      businessId: business.id,
      name: `${businessName} Main Depot`,
      type: 'DEPOT',
      address: 'Bole, Addis Ababa',
    },
  });

  const showroom = await prisma.location.create({
    data: {
      businessId: business.id,
      name: `${businessName} Showroom`,
      type: 'SHOWROOM',
      address: 'Piassa, Addis Ababa',
    },
  });

  const roleDefs: Array<{ prefix: string; name: string; role: Role; locationId: string | null }> = [
    { prefix: 'owner', name: `${businessName} Owner`, role: 'BUSINESS_ADMIN', locationId: null },
    { prefix: 'store', name: `${businessName} Storekeeper`, role: 'STOREKEEPER', locationId: depot.id },
    { prefix: 'sales', name: `${businessName} Sales Rep`, role: 'SALES_REP', locationId: showroom.id },
  ];

  let salesUserId = '';
  let ownerUserId = '';
  for (const r of roleDefs) {
    const email = `${r.prefix}@${domain}`;
    const password = generatePassword();
    const user = await prisma.user.create({
      data: {
        businessId: business.id,
        locationId: r.locationId,
        email,
        passwordHash: await hashPassword(password),
        name: r.name,
        role: r.role,
        roles: [r.role],
      },
    });
    if (r.role === 'SALES_REP') salesUserId = user.id;
    if (r.role === 'BUSINESS_ADMIN') ownerUserId = user.id;
    credentials.push({ email, role: r.role, password });
  }

  const categoryNames = ['Smartphones', 'Accessories', 'Audio'];
  const categories = [];
  for (const name of categoryNames) {
    categories.push(
      await prisma.category.create({
        data: { businessId: business.id, name },
      })
    );
  }

  const products = [];
  for (let i = 1; i <= 10; i++) {
    const category = categories[(i - 1) % categories.length];
    const product = await prisma.product.create({
      data: {
        businessId: business.id,
        sku: `${skuPrefix}-${String(i).padStart(3, '0')}`,
        name: `${businessName} Product ${i}`,
        categoryId: category.id,
        unit: 'pcs',
        price: (1200 + i * 250).toFixed(2),
        costPrice: (800 + i * 150).toFixed(2),
        reorderPoint: 15,
        deliveryTimeDays: 4 + (i % 5),
      },
    });
    products.push(product);

    const depotQty = i <= 3 ? 4 : 25 + i;
    const showroomQty = i <= 3 ? 2 : 10 + i;

    await prisma.stockLevel.createMany({
      data: [
        { businessId: business.id, productId: product.id, locationId: depot.id, quantity: depotQty },
        { businessId: business.id, productId: product.id, locationId: showroom.id, quantity: showroomQty },
      ],
    });
    await prisma.stockMovement.createMany({
      data: [
        {
          businessId: business.id,
          productId: product.id,
          locationId: depot.id,
          type: 'OPENING_IMPORT',
          amount: depotQty,
          reason: 'Demo opening stock',
          userId: ownerUserId,
          createdAt: daysAgo(60),
        },
        {
          businessId: business.id,
          productId: product.id,
          locationId: showroom.id,
          type: 'OPENING_IMPORT',
          amount: showroomQty,
          reason: 'Demo opening stock',
          userId: ownerUserId,
          createdAt: daysAgo(60),
        },
      ],
    });
  }

  const customerNames = [
    'Selamawit Bekele',
    'Abebe Kebede',
    'Tigist Haile',
    'Dawit Tesfaye',
    'Mekdes Girma',
  ];
  const customers = [];
  for (let i = 0; i < customerNames.length; i++) {
    customers.push(
      await prisma.customer.create({
        data: {
          businessId: business.id,
          name: customerNames[i],
          phone: `+25191100010${i}`,
          address: 'Addis Ababa',
        },
      })
    );
  }

  const supplier = await prisma.supplier.create({
    data: {
      businessId: business.id,
      name: `${businessName} Wholesale`,
      phone: '+251911222333',
      deliveryTimeDays: 5,
    },
  });

  // One ISSUED PO so on-order quantity is exercised in restock calculations
  const poItem = products[0];
  await prisma.purchaseOrder.create({
    data: {
      businessId: business.id,
      poNumber: 'PO-DEMO-0001',
      supplierId: supplier.id,
      locationId: depot.id,
      status: 'ISSUED',
      issuedAt: daysAgo(3),
      expectedDate: daysAgo(-4),
      items: {
        create: {
          businessId: business.id,
          productId: poItem.id,
          quantityOrdered: 10,
          quantityReceived: 0,
          unitCost: poItem.costPrice,
        },
      },
    },
  });

  // Generate ~8 weeks (56 days) of historical sales orders for forecasting/reports
  let orderSeq = 1;
  for (let dayOffset = 56; dayOffset >= 1; dayOffset -= 2) {
    const orderDate = daysAgo(dayOffset);
    const chosenProduct = products[orderSeq % products.length];
    const chosenCustomer = customers[orderSeq % customers.length];
    const qty = 1 + (orderSeq % 4);
    const unitPrice = chosenProduct.price;
    const lineTotal = unitPrice.mul(qty);

    await prisma.salesOrder.create({
      data: {
        businessId: business.id,
        orderNumber: `SO-DEMO-${String(orderSeq).padStart(4, '0')}`,
        customerId: chosenCustomer.id,
        total: lineTotal,
        status: 'COMPLETED',
        createdBy: salesUserId,
        createdAt: orderDate,
        updatedAt: orderDate,
        items: {
          create: {
            businessId: business.id,
            productId: chosenProduct.id,
            quantity: qty,
            unitPrice,
            lineTotal,
          },
        },
      },
    });
    orderSeq += 1;
  }

  return credentials;
}

async function main() {
  assertCanRunDemoSeed(process.env);

  const credentials: Array<{ email: string; role: string; password: string }> = [];

  const superAdminEmail = 'demo-admin@warka.et';
  const existingAdmin = await prisma.user.findUnique({ where: { email: superAdminEmail } });
  if (!existingAdmin) {
    const password = generatePassword();
    await prisma.user.create({
      data: {
        businessId: null,
        email: superAdminEmail,
        passwordHash: await hashPassword(password),
        name: 'Warka Demo Admin',
        role: 'SUPER_ADMIN',
        roles: ['SUPER_ADMIN'],
      },
    });
    credentials.push({ email: superAdminEmail, role: 'SUPER_ADMIN', password });
  }

  const demoDomain = 'demo-mida.et';
  const existingOwner = await prisma.user.findUnique({ where: { email: `owner@${demoDomain}` } });
  if (!existingOwner) {
    credentials.push(...(await seedDemoBusiness('Mida Demo Store', demoDomain, 'MDEMO')));
  } else {
    console.log('Demo business already exists (owner@demo-mida.et). Skipping creation.');
  }

  if (credentials.length > 0) {
    console.log('\n=== Generated Demo Credentials (printed once — save now) ===');
    for (const c of credentials) {
      console.log(` - ${c.role.padEnd(15)} ${c.email.padEnd(28)} ${c.password}`);
    }
    console.log('============================================================\n');
  }
}

if (require.main === module) {
  main()
    .catch((err: unknown) => {
      console.error('Demo seed failed:', err instanceof Error ? err.message : err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
      await pool.end();
    });
}
