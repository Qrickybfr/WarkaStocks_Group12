import type { BusinessProfileData } from "@/lib/temp-store/store-api";
import type { Role, User } from "@/types/platform";

export interface BackendUserDTO {
  id: string;
  businessId: string | null;
  locationId: string | null;
  name: string;
  email: string;
  role: Role;
  roles?: Role[];
  isActive: boolean;
  mustChangePassword?: boolean;
  createdAt?: string;
}

export interface BackendCreateUserResponseDTO {
  user: BackendUserDTO;
  temporaryPassword: string;
}

export interface BackendBusinessProfileDTO {
  name: string;
  phone: string | null;
  address: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
}

export function mapUserDto(dto: BackendUserDTO): User {
  const roles =
    Array.isArray(dto.roles) && dto.roles.length > 0 ? dto.roles : [dto.role];
  return {
    id: dto.id,
    businessId: dto.businessId ?? null,
    locationId: dto.locationId ?? null,
    name: dto.name,
    email: dto.email,
    role: dto.role,
    roles,
    isActive: dto.isActive !== false,
    createdAt: dto.createdAt,
  };
}

export function toCreateUserPayload(input: {
  name: string;
  email: string;
  role?: Role;
  roles?: Role[];
  locationId?: string | null;
}) {
  const locationId = input.locationId?.trim();
  return {
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    ...(input.role ? { role: input.role } : {}),
    ...(input.roles && input.roles.length > 0 ? { roles: input.roles } : {}),
    ...(locationId ? { locationId } : {}),
  };
}

export function toUpdateUserPayload(
  input: Partial<{
    name: string;
    role: Role;
    roles: Role[];
    isActive: boolean;
    locationId: string | null;
  }>,
) {
  return {
    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    ...(input.role !== undefined ? { role: input.role } : {}),
    ...(input.roles !== undefined ? { roles: input.roles } : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    ...(input.locationId !== undefined
      ? { locationId: input.locationId ? input.locationId.trim() : null }
      : {}),
  };
}

export function mapBusinessProfileDto(
  dto: BackendBusinessProfileDTO,
): BusinessProfileData {
  return {
    name: dto.name ?? "",
    phone: dto.phone ?? "",
    address: dto.address ?? "",
    ownerName: dto.ownerName ?? "",
    ownerEmail: dto.ownerEmail ?? "",
  };
}

export function toUpdateBusinessProfilePayload(input: {
  name: string;
  phone?: string;
  address?: string;
}) {
  const phone = input.phone?.trim();
  const address = input.address?.trim();
  return {
    name: input.name.trim(),
    phone: phone ? phone : null,
    address: address ? address : null,
  };
}
