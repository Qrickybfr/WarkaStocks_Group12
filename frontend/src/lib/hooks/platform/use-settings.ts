"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { changeAccountPassword } from "@/components/auth/auth-api";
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
  return useQuery<Location[]>({
    queryKey: queryKeys.locations,
    queryFn: () => listTempLocations(),
  });
}

export function useCreateLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Omit<Location, "id">) => createTempLocation(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.locations });
    },
  });
}

export function useUpdateLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: Partial<Omit<Location, "id">>;
    }) => updateTempLocation(id, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.locations });
    },
  });
}

export function useDeleteLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteTempLocation(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.locations });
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
  return useQuery<TempBusinessSettings>({
    queryKey: [...queryKeys.settings, "stock"],
    queryFn: () => getTempStockSettings(),
  });
}

export function useUpdateStockSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<TempBusinessSettings>) =>
      updateTempStockSettings(input),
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

