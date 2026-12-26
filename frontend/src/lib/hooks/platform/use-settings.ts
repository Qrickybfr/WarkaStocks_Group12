"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { changeAccountPassword } from "@/components/auth/auth-api";
import { apiClient } from "@/lib/api/client";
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
import type { Location, Role, User } from "@/types/platform";
import type { BusinessProfileData, BusinessSettings } from "@/types/settings";

export interface CreateStaffResponse {
  user: User;
  temporaryPassword: string;
}

export interface ResetStaffPasswordResponse {
  temporaryPassword: string;
}

export function useLocations(options?: { enabled?: boolean }) {
  return useQuery<Location[]>({
    queryKey: queryKeys.locations,
    enabled: options?.enabled ?? true,
    queryFn: async () => {
      const dtos = await fetchAllPages<BackendLocationDTO>((page, pageSize) =>
        apiClient.get(`/locations?page=${page}&pageSize=${pageSize}`),
      );
      return dtos.map(mapLocationDto);
    },
  });
}

export function useCreateLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Omit<Location, "id">) => {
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
  return useMutation({
    mutationFn: async ({
      id,
      input,
    }: {
      id: string;
      input: Partial<Omit<Location, "id">>;
    }) => {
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
  return useMutation({
    mutationFn: async (id: string) => {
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
    queryFn: async () => {
      const dtos = await fetchAllPages<BackendUserDTO>((page, pageSize) =>
        apiClient.get(`/users?page=${page}&pageSize=${pageSize}`),
      );
      return dtos.map(mapUserDto);
    },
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
    mutationFn: async (input) => {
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
  return useMutation<ResetStaffPasswordResponse, unknown, string>({
    mutationFn: async (id) => {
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
  return useQuery<BusinessProfileData>({
    queryKey: [...queryKeys.settings, "profile"],
    queryFn: async () => {
      const dto =
        await apiClient.get<BackendBusinessProfileDTO>("/business/profile");
      return mapBusinessProfileDto(dto);
    },
  });
}

export function useUpdateBusinessProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      name: string;
      phone?: string;
      address?: string;
    }) => {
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
  return useQuery<BusinessSettings>({
    queryKey: [...queryKeys.settings, "stock"],
    queryFn: async () => {
      const dto = await apiClient.get<Partial<BusinessSettings>>(
        "/settings/inventory",
      );
      return mapInventorySettingsDto(dto);
    },
  });
}

export function useUpdateStockSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<BusinessSettings>) => {
      const dto = await apiClient.patch<Partial<BusinessSettings>>(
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
