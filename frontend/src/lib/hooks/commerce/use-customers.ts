"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import {
  mapCustomerDto,
  toCreateCustomerPayload,
  toUpdateCustomerPayload,
  type BackendCustomerDTO,
} from "@/lib/api/mappers/commerce";
import { fetchAllPages } from "@/lib/api/pagination";
import { queryKeys } from "@/lib/query-keys";
import type { Customer } from "@/types/commerce";

export interface CustomerFormInput {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}

export function useCustomers(options?: { enabled?: boolean; q?: string }) {
  const enabled = options?.enabled ?? true;
  const trimmedQ = options?.q?.trim() ?? "";

  return useQuery<Customer[]>({
    queryKey: trimmedQ
      ? [...queryKeys.customers, trimmedQ]
      : queryKeys.customers,
    enabled,
    queryFn: async () => {
      const dtos = await fetchAllPages<BackendCustomerDTO>((page, pageSize) => {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
        });
        if (trimmedQ) params.set("q", trimmedQ);
        return apiClient.get(`/customers?${params.toString()}`);
      });
      return dtos.map(mapCustomerDto);
    },
  });
}

export function useCreateCustomer() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CustomerFormInput) => {
      const dto = await apiClient.post<BackendCustomerDTO>(
        "/customers",
        toCreateCustomerPayload(input),
        { suppressErrorToast: true },
      );
      return mapCustomerDto(dto);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.customers });
    },
  });
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      input,
    }: {
      id: string;
      input: Partial<CustomerFormInput>;
    }) => {
      const dto = await apiClient.patch<BackendCustomerDTO>(
        `/customers/${id}`,
        toUpdateCustomerPayload(input),
        { suppressErrorToast: true },
      );
      return mapCustomerDto(dto);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.customers });
    },
  });
}
