"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import { useMockArea } from "@/lib/api/flags";
import {
  mapCustomerDto,
  toCreateCustomerPayload,
  toUpdateCustomerPayload,
  type BackendCustomerDTO,
} from "@/lib/api/mappers/commerce";
import { fetchAllPages } from "@/lib/api/pagination";
import { queryKeys } from "@/lib/query-keys";
import {
  createTempCustomer,
  listTempCustomers,
  updateTempCustomer,
} from "@/lib/temp-store/store-api";
import type { Customer } from "@/types/commerce";

export function useCustomers(q?: string) {
  const isMockCustomers = useMockArea("CUSTOMERS");
  const trimmedQ = q?.trim() ?? "";

  return useQuery<Customer[]>({
    queryKey: trimmedQ ? [...queryKeys.customers, trimmedQ] : queryKeys.customers,
    queryFn: async () => {
      if (isMockCustomers) {
        const list = await listTempCustomers();
        if (!trimmedQ) return list;
        const lower = trimmedQ.toLowerCase();
        return list.filter(
          (c) =>
            c.name.toLowerCase().includes(lower) ||
            (c.phone ?? "").toLowerCase().includes(lower),
        );
      }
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
  const isMockCustomers = useMockArea("CUSTOMERS");

  return useMutation({
    mutationFn: async (input: Omit<Customer, "id">) => {
      if (isMockCustomers) return createTempCustomer(input);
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
  const isMockCustomers = useMockArea("CUSTOMERS");

  return useMutation({
    mutationFn: async ({
      id,
      input,
    }: {
      id: string;
      input: Partial<Omit<Customer, "id">>;
    }) => {
      if (isMockCustomers) return updateTempCustomer(id, input);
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
