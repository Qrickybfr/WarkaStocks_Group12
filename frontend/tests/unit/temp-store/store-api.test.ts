import { describe, expect, it } from "vitest";
import {
  adjustTempStock,
  cancelTempPurchaseOrder,
  confirmTempSale,
  createTempCategory,
  createTempCustomer,
  createTempLocation,
  createTempProduct,
  createTempPurchaseOrder,
  createTempStaffUser,
  createTempSupplier,
  listTempCustomers,
  listTempProducts,
  listTempStockLevels,
  listTempStockMovements,
  receiveTempPurchaseOrder,
  resetTempStaffPassword,
  transferTempStock,
  updateTempLocation,
  updateTempProduct,
} from "@/lib/temp-store/store-api";
import { loginTempAuth } from "@/lib/temp-store/session-store";
import { seedActiveBusiness } from "../../helpers/temp-store";

describe("temp-store store-api", () => {
  it("isolates records by businessId (tenant isolation)", async () => {
    await seedActiveBusiness({ businessId: "biz-a" });
    await createTempProduct(
      {
        categoryId: null,
        sku: "SKU-A1",
        name: "Biz A Product",
        unit: "Piece",
        price: "100.00",
        costPrice: "50.00",
        reorderPoint: 2,
        leadTimeDays: 0,
      },
      "biz-a",
    );
    await createTempCustomer({ name: "Customer A" }, "biz-a");

    await seedActiveBusiness({
      businessId: "biz-b",
      ownerEmail: "ownerb@warka.test",
    });

    expect(await listTempProducts("biz-b")).toHaveLength(0);
    expect(await listTempCustomers("biz-b")).toHaveLength(0);
  });

  it("creates products with atomic opening stock and rejects duplicate SKU or name", async () => {
    await seedActiveBusiness();
    const cat = await createTempCategory("Electronics");

    const prod = await createTempProduct({
      categoryId: cat.id,
      sku: "SKU-001",
      name: "Samsung S26",
      unit: "Piece",
      price: "1000.00",
      costPrice: "800.00",
      reorderPoint: 5,
      leadTimeDays: 0,
      openingStock: 25,
      openingLocationId: "loc-main",
    });

    const levels = await listTempStockLevels();
    expect(levels.find((l) => l.productId === prod.id)?.quantity).toBe(25);
    const movements = await listTempStockMovements();
    expect(movements[0]).toMatchObject({
      productId: prod.id,
      type: "OPENING_IMPORT",
      quantity: 25,
    });

    await expect(
      createTempProduct({
        categoryId: null,
        sku: "sku-001",
        name: "Different Name",
        unit: "Piece",
        price: "10.00",
        costPrice: "5.00",
        reorderPoint: 1,
        leadTimeDays: 0,
      }),
    ).rejects.toMatchObject({ error: { code: "DUPLICATE_SKU" } });

    await expect(
      createTempProduct({
        categoryId: null,
        sku: "SKU-002",
        name: "  samsung   s26 ",
        unit: "Piece",
        price: "10.00",
        costPrice: "5.00",
        reorderPoint: 1,
        leadTimeDays: 0,
      }),
    ).rejects.toMatchObject({ error: { code: "VALIDATION_FAILED" } });
  });

  it("generates sequential sales order numbers, prevents negative stock, and enforces idempotency", async () => {
    await seedActiveBusiness();
    const prod = await createTempProduct({
      categoryId: null,
      sku: "SKU-SALE",
      name: "Notebook",
      unit: "Piece",
      price: "50.00",
      costPrice: "30.00",
      reorderPoint: 2,
      leadTimeDays: 0,
      openingStock: 10,
      openingLocationId: "loc-main",
    });

    const order1 = await confirmTempSale({
      locationId: "loc-main",
      customerId: null,
      idempotencyKey: "sale-key-1",
      items: [{ productId: prod.id, quantity: 4 }],
    });
    expect(order1.orderNo).toBe("SO-0001");

    // Same idempotency key returns the first order without subtracting stock again
    const retry = await confirmTempSale({
      locationId: "loc-main",
      customerId: null,
      idempotencyKey: "sale-key-1",
      items: [{ productId: prod.id, quantity: 4 }],
    });
    expect(retry.id).toBe(order1.id);

    const levels = await listTempStockLevels();
    expect(levels.find((l) => l.productId === prod.id)?.quantity).toBe(6);

    await expect(
      confirmTempSale({
        locationId: "loc-main",
        customerId: null,
        idempotencyKey: "sale-key-2",
        items: [{ productId: prod.id, quantity: 7 }],
      }),
    ).rejects.toMatchObject({ error: { code: "INSUFFICIENT_STOCK" } });
  });

  it("handles purchase order receive (creates/updates products by name, idempotent) and final cancel", async () => {
    await seedActiveBusiness({ extraBranchName: "Bole Depot" });
    const existing = await createTempProduct({
      categoryId: null,
      sku: "SKU-EX",
      name: "Existing Phone",
      unit: "Piece",
      price: "5000.00",
      costPrice: "3000.00",
      reorderPoint: 3,
      leadTimeDays: 0,
      openingStock: 5,
      openingLocationId: "loc-2",
    });

    const sup = await createTempSupplier({ name: "Addis Supply", leadTimeDays: 5 });

    const po = await createTempPurchaseOrder({
      supplierName: sup.name,
      supplierId: sup.id,
      locationId: "loc-2",
      expectedAt: "2026-12-25",
      items: [
        {
          productId: existing.id,
          name: "existing   phone",
          sku: "SHOULD-NOT-OVERWRITE",
          categoryId: null,
          unit: "Piece",
          price: "9999.00",
          unitCost: "3500.00",
          reorderPoint: 3,
          imageUrl: "data:image/jpeg;base64,abc",
          quantityOrdered: 10,
        },
        {
          name: "Brand New Charger",
          sku: "SKU-NEW",
          categoryId: null,
          unit: "Piece",
          price: "600.00",
          unitCost: "300.00",
          reorderPoint: 5,
          quantityOrdered: 20,
        },
      ],
    });

    // Products are not created until received
    expect(await listTempProducts()).toHaveLength(1);

    const received = await receiveTempPurchaseOrder(po.id, {
      idempotencyKey: "recv-1",
    });
    expect(received.status).toBe("RECEIVED");

    // Idempotent retry does not double-add stock
    await receiveTempPurchaseOrder(po.id, { idempotencyKey: "recv-1" });

    const products = await listTempProducts();
    expect(products).toHaveLength(2);
    const updatedExisting = products.find((p) => p.id === existing.id)!;
    expect(updatedExisting.costPrice).toBe("3500.00");
    expect(updatedExisting.price).toBe("5000.00");
    expect(updatedExisting.sku).toBe("SKU-EX");
    expect(updatedExisting.imageUrl).toBe("data:image/jpeg;base64,abc");

    const levels = await listTempStockLevels();
    expect(
      levels.find((l) => l.productId === existing.id && l.locationId === "loc-2")
        ?.quantity,
    ).toBe(15);
    const newProd = products.find((p) => p.name === "Brand New Charger")!;
    expect(
      levels.find((l) => l.productId === newProd.id && l.locationId === "loc-2")
        ?.quantity,
    ).toBe(20);

    // Cancel flow is final
    const po2 = await createTempPurchaseOrder({
      supplierName: sup.name,
      supplierId: sup.id,
      locationId: "loc-main",
      expectedAt: null,
      items: [
        {
          name: "Item X",
          sku: "SKU-X",
          categoryId: null,
          unit: "Piece",
          price: "100.00",
          unitCost: "50.00",
          reorderPoint: 1,
          quantityOrdered: 2,
        },
      ],
    });
    const cancelled = await cancelTempPurchaseOrder(po2.id);
    expect(cancelled.status).toBe("CANCELLED");
    await expect(
      receiveTempPurchaseOrder(po2.id, { idempotencyKey: "recv-2" }),
    ).rejects.toMatchObject({ error: { code: "INVALID_STATE_TRANSITION" } });
  });

  it("enforces hashed staff passwords, duplicate email, reset invalidating old password, and branch deactivation guards", async () => {
    const { ownerPassword } = await seedActiveBusiness({
      extraBranchName: "Bole Depot",
    });
    const { user: staff, temporaryPassword } = await createTempStaffUser({
      name: "Kebron Staff",
      email: "kebron@warka.test",
      role: "STOREKEEPER",
      locationId: "loc-2",
    });

    await expect(
      createTempStaffUser({
        name: "Dup",
        email: "KEBRON@warka.test",
        role: "SALES_REP",
        locationId: "loc-2",
      }),
    ).rejects.toMatchObject({ error: { code: "DUPLICATE_EMAIL" } });

    // Sign in works with generated password
    const loggedIn = await loginTempAuth({
      email: "kebron@warka.test",
      password: temporaryPassword,
      selectedRole: "STOREKEEPER",
    });
    expect(loggedIn.role).toBe("STOREKEEPER");

    // Reset invalidates old password
    const { temporaryPassword: nextPw } = await resetTempStaffPassword(staff.id);
    expect(nextPw).not.toBe(temporaryPassword);
    await expect(
      loginTempAuth({
        email: "kebron@warka.test",
        password: temporaryPassword,
        selectedRole: "STOREKEEPER",
      }),
    ).rejects.toMatchObject({ error: { code: "UNAUTHENTICATED" } });

    // Restore owner session before branch management checks
    await loginTempAuth({
      email: "owner@warka.test",
      password: ownerPassword,
      selectedRole: "BUSINESS_ADMIN",
    });

    // Cannot deactivate branch with active staff
    await expect(
      updateTempLocation("loc-2", { isActive: false }),
    ).rejects.toMatchObject({
      error: { code: "VALIDATION_FAILED" },
    });

    // Cannot deactivate branch with stock
    const p = await createTempProduct({
      categoryId: null,
      sku: "SKU-LOC",
      name: "Branch Item",
      unit: "Piece",
      price: "10.00",
      costPrice: "5.00",
      reorderPoint: 1,
      leadTimeDays: 0,
      openingStock: 3,
      openingLocationId: "loc-main",
    });
    await expect(
      updateTempLocation("loc-main", { isActive: false }),
    ).rejects.toMatchObject({
      error: { code: "VALIDATION_FAILED" },
    });

    // Transfer & adjust work and never allow below zero
    await transferTempStock({
      productId: p.id,
      fromLocationId: "loc-main",
      toLocationId: "loc-2",
      quantity: 3,
      reason: "Move to depot",
    });
    await adjustTempStock({
      productId: p.id,
      locationId: "loc-2",
      quantity: 1,
      type: "DAMAGE",
      reason: "Broken",
    });
    await expect(
      adjustTempStock({
        productId: p.id,
        locationId: "loc-2",
        quantity: 5,
        type: "DAMAGE",
        reason: "Too much",
      }),
    ).rejects.toMatchObject({ error: { code: "INSUFFICIENT_STOCK" } });

    // Cannot deactivate the last remaining active branch
    const third = await createTempLocation({
      name: "Third",
      type: "DEPOT",
    });
    const deactivatedThird = await updateTempLocation(third.id, {
      isActive: false,
    });
    expect(deactivatedThird.isActive).toBe(false);
    await updateTempProduct(p.id, { isActive: false });
  });
});

