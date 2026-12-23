import { describe, expect, it } from "vitest";
import { productSchema } from "@/components/products/ProductDrawer";
import { normalizeProductName } from "@/components/products/ProductFormFields";
import { poItemSchema } from "@/components/purchases/NewPurchaseForm";
import {
  businessLicenseSchema,
  changePasswordSchema,
  loginSchema,
  ownerInfoSchema,
} from "@/lib/validations/auth";
import { addStaffSchema } from "@/lib/validations/staff";

describe("product name matching", () => {
  it("trims, collapses whitespace, and lowercases names", () => {
    expect(normalizeProductName("  Samsung   S26  Ultra  ")).toBe(
      "samsung s26 ultra",
    );
    expect(normalizeProductName("SAMSUNG S26 ULTRA")).toBe("samsung s26 ultra");
  });
});

describe("validation schemas", () => {
  it("validates product creation including opening stock rules", () => {
    expect(
      productSchema.safeParse({
        categoryId: null,
        sku: "SKU-1",
        name: "Mac Book Pro",
        unit: "Piece",
        price: "120000.00",
        costPrice: "95000.00",
        reorderPoint: 5,
        leadTimeDays: 0,
        openingStock: "10",
      }).success,
    ).toBe(true);

    expect(
      productSchema.safeParse({
        categoryId: null,
        sku: "SKU-1",
        name: "Mac Book Pro",
        unit: "Piece",
        price: "-10",
        costPrice: "95000.00",
        reorderPoint: 5,
        leadTimeDays: 0,
        openingStock: "2.5",
      }).success,
    ).toBe(false);
  });

  it("validates purchase order item schema", () => {
    expect(
      poItemSchema.safeParse({
        categoryId: null,
        sku: "SKU-2",
        name: "USB Cable",
        unit: "Piece",
        price: "250.00",
        costPrice: "150.00",
        reorderPoint: 10,
        quantityOrdered: 5,
      }).success,
    ).toBe(true);

    expect(
      poItemSchema.safeParse({
        categoryId: null,
        sku: "SKU-2",
        name: "USB Cable",
        unit: "Piece",
        price: "250.00",
        costPrice: "150.00",
        reorderPoint: 10,
        quantityOrdered: 0,
      }).success,
    ).toBe(false);
  });

  it("restricts staff roles to STOREKEEPER and SALES_REP and requires at least one", () => {
    expect(
      addStaffSchema.safeParse({
        fullName: "Kebron Tadesse",
        email: "kebron@warka.test",
        roles: ["STOREKEEPER"],
      }).success,
    ).toBe(true);

    expect(
      addStaffSchema.safeParse({
        fullName: "Kebron Tadesse",
        email: "kebron@warka.test",
        roles: ["STOREKEEPER", "SALES_REP"],
      }).success,
    ).toBe(true);

    expect(
      addStaffSchema.safeParse({
        fullName: "Kebron Tadesse",
        email: "kebron@warka.test",
        roles: ["BUSINESS_ADMIN"],
      }).success,
    ).toBe(false);

    expect(
      addStaffSchema.safeParse({
        fullName: "Kebron Tadesse",
        email: "kebron@warka.test",
        roles: [],
      }).success,
    ).toBe(false);
  });

  it("validates owner registration, staff login, and password change schemas", () => {
    expect(
      ownerInfoSchema.safeParse({
        firstName: "Lensa",
        lastName: "Beshada",
        workEmail: "lensa@warka.test",
        countryCode: "+251",
        phoneNumber: "911223344",
        password: "Password123!",
        corporateRole: "Managing Director / Founder",
        nationalId: "1234567890",
      }).success,
    ).toBe(true);

    expect(
      businessLicenseSchema.safeParse({
        legalCompanyName: "Mida Mobile",
        companyWebsite: "",
        registeredAddress: "Bole Road 12",
        city: "Addis Ababa",
        country: "Ethiopia",
        tradeLicenseNumber: "",
        tradeLicenseExpiry: "",
      }).success,
    ).toBe(true);

    // 8-digit staff password accepted by loginSchema
    expect(
      loginSchema.safeParse({
        email: "staff@warka.test",
        password: "48219307",
        rememberDevice: false,
      }).success,
    ).toBe(true);

    expect(
      changePasswordSchema.safeParse({
        email: "owner@warka.test",
        currentTempPassword: "old",
        newPassword: "NewPassword1!",
        confirmPassword: "Mismatch1!",
      }).success,
    ).toBe(false);
  });
});

