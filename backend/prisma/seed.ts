import 'dotenv/config';
import type { Role } from '@prisma/client';
import { hashPassword } from '../src/shared/auth/password';
import { pool, prisma } from '../src/shared/db';
import { assertSafeDevSeedDatabaseUrl } from '../src/shared/dbGuard';

const DEV_PASSWORD = 'Password123!';

async function clearDevDatabase(): Promise<void> {
  await prisma.$transaction([
    prisma.$executeRaw`SELECT set_config('warka.allow_history_change', 'on', true)`,
    prisma.stockImport.deleteMany(),
    prisma.restockDismissal.deleteMany(),
    prisma.businessSetting.deleteMany(),
    prisma.chatMessage.deleteMany(),
    prisma.chatThread.deleteMany(),
    prisma.passwordResetRequest.deleteMany(),
    prisma.counter.deleteMany(),
    prisma.idempotencyKey.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.stockMovement.deleteMany(),
    prisma.stockLevel.deleteMany(),
    prisma.salesOrderItem.deleteMany(),
    prisma.salesOrder.deleteMany(),
    prisma.purchaseOrderItem.deleteMany(),
    prisma.purchaseOrder.deleteMany(),
    prisma.product.deleteMany(),
    prisma.category.deleteMany(),
    prisma.location.deleteMany(),
    prisma.customer.deleteMany(),
    prisma.supplier.deleteMany(),
    prisma.user.deleteMany(),
    prisma.businessApplication.deleteMany(),
    prisma.business.deleteMany(),
  ]);
}

async function seedBusiness(
  name: string,
  domain: string,
  passwordHash: string,
  skuPrefix: string
): Promise<string[]> {
  const emails: string[] = [];

  const business = await prisma.business.create({
    data: {
      name,
      status: 'ACTIVE',
      phone: '+251911000000',
      address: 'Bole, Addis Ababa',
    },
  });

  const depot = await prisma.location.create({
    data: {
      businessId: business.id,
      name: `${name} Main Depot`,
      type: 'DEPOT',
      address: 'Bole, Addis Ababa',
    },
  });

  const showroom = await prisma.location.create({
    data: {
      businessId: business.id,
      name: `${name} Showroom`,
      type: 'SHOWROOM',
      address: 'Piassa, Addis Ababa',
    },
  });

  const roles: Array<{ prefix: string; name: string; role: Role; locationId: string | null }> = [
    { prefix: 'owner', name: `${name} Owner`, role: 'BUSINESS_ADMIN', locationId: null },
    { prefix: 'store', name: `${name} Storekeeper`, role: 'STOREKEEPER', locationId: depot.id },
    { prefix: 'sales', name: `${name} Sales Rep`, role: 'SALES_REP', locationId: showroom.id },
  ];

  const createdUsers = [];
  for (const r of roles) {
    const email = `${r.prefix}@${domain}`;
    const user = await prisma.user.create({
      data: {
        businessId: business.id,
        locationId: r.locationId,
        email,
        passwordHash,
        name: r.name,
        role: r.role,
      },
    });
    createdUsers.push(user);
    emails.push(`${email} (${r.role})`);
  }

  const categoryNames = ['Smartphones', 'Accessories', 'Audio'];
  const categories = [];
  for (const catName of categoryNames) {
    const category = await prisma.category.create({
      data: {
        businessId: business.id,
        name: catName,
      },
    });
    categories.push(category);
  }

  const actorUserId = createdUsers[0].id;

  for (let i = 1; i <= 10; i++) {
    const category = categories[(i - 1) % categories.length];
    const product = await prisma.product.create({
      data: {
        businessId: business.id,
        sku: `${skuPrefix}-${String(i).padStart(3, '0')}`,
        name: `${name} Product ${i}`,
        categoryId: category.id,
        unit: 'pcs',
        price: (1500 + i * 250).toFixed(2),
        costPrice: (1000 + i * 150).toFixed(2),
        reorderPoint: 5,
        deliveryTimeDays: 3,
      },
    });

    const depotQty = 20 + i;
    const showroomQty = 5 + i;

    await prisma.stockLevel.createMany({
      data: [
        {
          businessId: business.id,
          productId: product.id,
          locationId: depot.id,
          quantity: depotQty,
        },
        {
          businessId: business.id,
          productId: product.id,
          locationId: showroom.id,
          quantity: showroomQty,
        },
      ],
    });

    await prisma.stockMovement.createMany({
      data: [
        {
          businessId: business.id,
          productId: product.id,
          locationId: depot.id,
          type: 'RECEIPT',
          amount: depotQty,
          reason: 'Initial seed stock',
          userId: actorUserId,
        },
        {
          businessId: business.id,
          productId: product.id,
          locationId: showroom.id,
          type: 'RECEIPT',
          amount: showroomQty,
          reason: 'Initial seed stock',
          userId: actorUserId,
        },
      ],
    });
  }

  return emails;
}

async function main() {
  assertSafeDevSeedDatabaseUrl(process.env.DATABASE_URL, process.env);

  await clearDevDatabase();

  const passwordHash = await hashPassword(DEV_PASSWORD);
  const seededEmails: string[] = [];

  const superAdminEmail = 'superadmin@warka.et';
  await prisma.user.create({
    data: {
      businessId: null,
      email: superAdminEmail,
      passwordHash,
      name: 'Warka Super Admin',
      role: 'SUPER_ADMIN',
    },
  });
  seededEmails.push(`${superAdminEmail} (SUPER_ADMIN)`);

  seededEmails.push(...(await seedBusiness('Mida Mobile', 'mida.et', passwordHash, 'MIDA')));
  seededEmails.push(...(await seedBusiness('Test Shop', 'testshop.et', passwordHash, 'TEST')));

  // Seed one PENDING business with application & default Main location
  const pendingBiz = await prisma.business.create({
    data: {
      name: 'Pending Mart PLC',
      status: 'PENDING',
      phone: '+251911999888',
      address: 'Merkato, Addis Ababa',
    },
  });
  await prisma.location.create({
    data: {
      businessId: pendingBiz.id,
      name: 'Main',
      type: 'SHOWROOM',
      address: 'Merkato, Addis Ababa',
      phone: '+251911999888',
    },
  });
  await prisma.user.create({
    data: {
      businessId: pendingBiz.id,
      email: 'owner@pendingmart.et',
      passwordHash,
      name: 'Meron Tadesse',
      role: 'BUSINESS_ADMIN',
    },
  });
  await prisma.businessApplication.create({
    data: {
      businessId: pendingBiz.id,
      applicationCode: '#APP-2026-0001',
      status: 'AWAITING_REVIEW',
      flagged: false,
      firstName: 'Meron',
      lastName: 'Tadesse',
      workEmail: 'owner@pendingmart.et',
      countryCode: '+251',
      phoneNumber: '911999888',
      corporateRole: 'Owner',
      nationalId: 'ET-SEED-001',
      legalCompanyName: 'Pending Mart PLC',
      registeredAddress: 'Merkato, Addis Ababa',
      city: 'Addis Ababa',
      country: 'Ethiopia',
      tradeLicenseNumber: 'TL-SEED-001',
      digitalSignature: 'Meron Tadesse',
    },
  });
  seededEmails.push('owner@pendingmart.et (BUSINESS_ADMIN - PENDING)');

  console.log('Seed completed. Dev password for all users:', DEV_PASSWORD);
  console.log('Seeded user emails:');
  for (const entry of seededEmails) {
    console.log(` - ${entry}`);
  }
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
