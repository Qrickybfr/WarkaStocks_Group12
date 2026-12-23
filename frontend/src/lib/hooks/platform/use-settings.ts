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

export function useLocations() {
  const isMockStock = useMockArea("STOCK");
  return useQuery<Location[]>({
    queryKey: queryKeys.locations,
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
  return useQuery<User[]>({
    queryKey: queryKeys.users,
    queryFn: () => listTempUsers(),
  });
}

export function useCreateStaffUser() {
  const queryClient = useQueryClient();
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
    mutationFn: (input) => createTempStaffUser(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.users });
    },
  });
}

export function useResetStaffPassword() {
  const queryClient = useQueryClient();
  return useMutation<ResetStaffPasswordResponse, unknown, string>({
    mutationFn: (id) => resetTempStaffPassword(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.users });
    },
  });
}

export function useBusinessProfile() {
  return useQuery<BusinessProfileData>({
    queryKey: [...queryKeys.settings, "profile"],
    queryFn: () => getTempBusinessProfile(),
  });
}

export function useUpdateBusinessProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; phone?: string; address?: string }) =>
      updateTempBusinessProfile(input),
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
  return useQuery<TempBusinessSettings>({
    queryKey: [...queryKeys.settings, "stock"],
    queryFn: async () => {
      if (isMockProducts) return getTempStockSettings();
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
  return useMutation({
    mutationFn: async (input: Partial<TempBusinessSettings>) => {
      if (isMockProducts) return updateTempStockSettings(input);
      const dto = await apiClient.patch<Partial<TempBusinessSettings>>(
        "/settings/inventory",
        input,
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
  return useMutation({
    mutationFn: ({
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
    }) => updateTempStaffUser(id, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.users });
    },
  });
}

