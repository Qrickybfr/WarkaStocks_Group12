"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { changeAccountPassword } from "@/components/auth/auth-api";
import { apiClient } from "@/lib/api/client";
import { useMockArea } from "@/lib/api/flags";
import {
  mapInventorySettingsDto,
  mapLocationDto,
  toCreateLocationPayload,
  toUpdateLocationPayload,
  type BackendLocationDTO,
} from "@/lib/api/mappers/inventory";
import {
  mapBusinessProfileDto,
  mapUserDto,
  toCreateUserPayload,
  toUpdateBusinessProfilePayload,
  toUpdateUserPayload,
  type BackendBusinessProfileDTO,
  type BackendCreateUserResponseDTO,
  type BackendUserDTO,
} from "@/lib/api/mappers/settings";
import { fetchAllPages } from "@/lib/api/pagination";
import { queryKeys } from "@/lib/query-keys";
import {
  createTempLocation,
  createTempStaffUser,
  deleteTempLocation,
  getTempBusinessProfile,
  getTempStockSettings,
  listTempLocations,
  listTempUsers,
  resetTempStaffPassword,
  updateTempBusinessProfile,
  updateTempLocation,
  updateTempStaffUser,
  updateTempStockSettings,
  type BusinessProfileData,
} from "@/lib/temp-store/store-api";
import type { TempBusinessSettings } from "@/lib/temp-store/storage";
import type { Location, Role, User } from "@/types/platform";

export interface CreateStaffResponse {
  user: User;
  temporaryPassword: string;
}

export interface ResetStaffPasswordResponse {
  temporaryPassword: string;
}

export function useLocations(options?: { enabled?: boolean }) {
  const isMockStock = useMockArea("STOCK");
  return useQuery<Location[]>({
    queryKey: queryKeys.locations,
    enabled: options?.enabled ?? true,
    queryFn: async () => {
      if (isMockStock) return listTempLocations();
      const dtos = await fetchAllPages<BackendLocationDTO>((page, pageSize) =>
        apiClient.get(`/locations?page=${page}&pageSize=${pageSize}`),
      );
      return dtos.map(mapLocationDto);
    },
  });
}

export function useCreateLocation() {
  const queryClient = useQueryClient();
  const isMockStock = useMockArea("STOCK");
  return useMutation({
    mutationFn: async (input: Omit<Location, "id">) => {
      if (isMockStock) return createTempLocation(input);
      const dto = await apiClient.post<BackendLocationDTO>(
        "/locations",
        toCreateLocationPayload(input),
      );
      return mapLocationDto(dto);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.locations }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stock }),
        queryClient.invalidateQueries({ queryKey: queryKeys.products }),
      ]);
    },
  });
}

export function useUpdateLocation() {
  const queryClient = useQueryClient();
  const isMockStock = useMockArea("STOCK");
  return useMutation({
    mutationFn: async ({
      id,
      input,
    }: {
      id: string;
      input: Partial<Omit<Location, "id">>;
    }) => {
      if (isMockStock) return updateTempLocation(id, input);
      const dto = await apiClient.patch<BackendLocationDTO>(
        `/locations/${id}`,
        toUpdateLocationPayload(input),
      );
      return mapLocationDto(dto);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.locations }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stock }),
        queryClient.invalidateQueries({ queryKey: queryKeys.products }),
      ]);
    },
  });
}

export function useDeleteLocation() {
  const queryClient = useQueryClient();
  const isMockStock = useMockArea("STOCK");
  return useMutation({
    mutationFn: async (id: string) => {
      if (isMockStock) return deleteTempLocation(id);
      await apiClient.delete(`/locations/${id}`);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.locations }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stock }),
        queryClient.invalidateQueries({ queryKey: queryKeys.products }),
      ]);
    },
  });
}

export function useStaffUsers() {
  const isMockSettings = useMockArea("SETTINGS");
  return useQuery<User[]>({
    queryKey: queryKeys.users,
    queryFn: async () => {
      if (isMockSettings) return listTempUsers();
      const dtos = await fetchAllPages<BackendUserDTO>((page, pageSize) =>
        apiClient.get(`/users?page=${page}&pageSize=${pageSize}`),
      );
      return dtos.map(mapUserDto);
    },
  });
}

export function useCreateStaffUser() {
  const queryClient = useQueryClient();
  const isMockSettings = useMockArea("SETTINGS");
  return useMutation<
    CreateStaffResponse,
    unknown,
    {
      name: string;
      email: string;
      role?: Role;
      roles?: Role[];
      locationId?: string | null;
    }
  >({
    mutationFn: async (input) => {
      if (isMockSettings) return createTempStaffUser(input);
      const res = await apiClient.post<BackendCreateUserResponseDTO>(
        "/users",
        toCreateUserPayload(input),
        { suppressErrorToast: true },
      );
      return {
        user: mapUserDto(res.user),
        temporaryPassword: res.temporaryPassword,
      };
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.users });
    },
  });
}

export function useResetStaffPassword() {
  const queryClient = useQueryClient();
  const isMockSettings = useMockArea("SETTINGS");
  return useMutation<ResetStaffPasswordResponse, unknown, string>({
    mutationFn: async (id) => {
      if (isMockSettings) return resetTempStaffPassword(id);
      return apiClient.post<ResetStaffPasswordResponse>(
        `/users/${id}/reset-password`,
        undefined,
        { suppressErrorToast: true },
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.users });
    },
  });
}

export function useBusinessProfile() {
  const isMockSettings = useMockArea("SETTINGS");
  return useQuery<BusinessProfileData>({
    queryKey: [...queryKeys.settings, "profile"],
    queryFn: async () => {
      if (isMockSettings) return getTempBusinessProfile();
      const dto =
        await apiClient.get<BackendBusinessProfileDTO>("/business/profile");
      return mapBusinessProfileDto(dto);
    },
  });
}

export function useUpdateBusinessProfile() {
  const queryClient = useQueryClient();
  const isMockSettings = useMockArea("SETTINGS");
  return useMutation({
    mutationFn: async (input: {
      name: string;
      phone?: string;
      address?: string;
    }) => {
      if (isMockSettings) return updateTempBusinessProfile(input);
      const dto = await apiClient.patch<BackendBusinessProfileDTO>(
        "/business/profile",
        toUpdateBusinessProfilePayload(input),
        { suppressErrorToast: true },
      );
      return mapBusinessProfileDto(dto);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: [...queryKeys.settings, "profile"],
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
      ]);
    },
  });
}

export function useStockSettings() {
  const isMockProducts = useMockArea("PRODUCTS");
  const isMockSettings = useMockArea("SETTINGS");
  const isMockInventorySettings = isMockProducts && isMockSettings;
  return useQuery<TempBusinessSettings>({
    queryKey: [...queryKeys.settings, "stock"],
    queryFn: async () => {
      if (isMockInventorySettings) return getTempStockSettings();
      const dto = await apiClient.get<Partial<TempBusinessSettings>>(
        "/settings/inventory",
      );
      return mapInventorySettingsDto(dto);
    },
  });
}

export function useUpdateStockSettings() {
  const queryClient = useQueryClient();
  const isMockProducts = useMockArea("PRODUCTS");
  const isMockSettings = useMockArea("SETTINGS");
  const isMockInventorySettings = isMockProducts && isMockSettings;
  return useMutation({
    mutationFn: async (input: Partial<TempBusinessSettings>) => {
      if (isMockInventorySettings) return updateTempStockSettings(input);
      const dto = await apiClient.patch<Partial<TempBusinessSettings>>(
        "/settings/inventory",
        input,
        { suppressErrorToast: true },
      );
      return mapInventorySettingsDto(dto);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: [...queryKeys.settings, "stock"],
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
      ]);
    },
  });
}

export function useChangeOwnerPassword() {
  return useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) =>
      changeAccountPassword(input),
  });
}

export function useUpdateStaffUser() {
  const queryClient = useQueryClient();
  const isMockSettings = useMockArea("SETTINGS");
  return useMutation({
    mutationFn: async ({
      id,
      input,
    }: {
      id: string;
      input: Partial<{
        name: string;
        role: Role;
        roles: Role[];
        isActive: boolean;
        locationId: string | null;
      }>;
    }) => {
      if (isMockSettings) return updateTempStaffUser(id, input);
      const dto = await apiClient.patch<BackendUserDTO>(
        `/users/${id}`,
        toUpdateUserPayload(input),
        { suppressErrorToast: true },
      );
      return mapUserDto(dto);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.users });
    },
  });
}

