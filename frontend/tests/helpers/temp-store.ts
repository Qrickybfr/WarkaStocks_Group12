import {
  createEmptyDatabase,
  writeTempDatabase,
  writeTempSession,
  type TempDatabase,
  type TempSessionRecord,
} from "@/lib/temp-store/storage";
import { hashStaffPassword } from "@/lib/temp-store/password";
import {
  makeBranch,
  makeBusiness,
  makeUser,
  resetFactorySeq,
} from "./factories";

export function resetTempStore(
  partial: Partial<TempDatabase> = {},
  session: TempSessionRecord | null = null,
) {
  resetFactorySeq();
  const base = createEmptyDatabase();
  const db: TempDatabase = {
    ...base,
    ...partial,
    users: partial.users ?? base.users,
  };
  writeTempDatabase(db);
  writeTempSession(session);
  return db;
}

export async function seedActiveBusiness(options?: {
  businessId?: string;
  businessName?: string;
  ownerEmail?: string;
  ownerPassword?: string;
  ownerName?: string;
  extraBranchName?: string;
}) {
  const businessId = options?.businessId ?? "biz-1";
  const businessName = options?.businessName ?? "Addis Retail";
  const ownerEmail = options?.ownerEmail ?? "owner@warka.test";
  const ownerPassword = options?.ownerPassword ?? "OwnerPass123!";
  const ownerName = options?.ownerName ?? "Abebe Bikila";
  const mainBranch = makeBranch({
    id: "loc-main",
    name: "Main",
    type: "SHOWROOM",
  });
  const locations = options?.extraBranchName
    ? [
        { ...mainBranch, businessId },
        {
          ...makeBranch({
            id: "loc-2",
            name: options.extraBranchName,
            type: "DEPOT",
          }),
          businessId,
        },
      ]
    : [{ ...mainBranch, businessId }];

  const owner = {
    ...makeUser({
      id: "user-owner",
      name: ownerName,
      email: ownerEmail,
      role: "BUSINESS_ADMIN",
    }),
    businessId,
    passwordHash: await hashStaffPassword(ownerPassword),
  };

  const business = makeBusiness({
    id: businessId,
    name: businessName,
    status: "ACTIVE",
  });

  const session: TempSessionRecord = {
    userId: owner.id,
    role: "BUSINESS_ADMIN",
    activeRole: "BUSINESS_ADMIN",
    businessId,
    locationId: null,
  };

  const base = createEmptyDatabase();
  writeTempDatabase({
    ...base,
    businesses: [business],
    users: [...base.users, owner],
    locations,
  });
  writeTempSession(session);

  return { business, owner, locations, session, ownerPassword };
}

