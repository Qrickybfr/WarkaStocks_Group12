"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import {
  createTempCustomer,
  listTempCustomers,
  updateTempCustomer,
} from "@/lib/temp-store/store-api";
import type { Customer } from "@/types/commerce";

export function useCustomers() {
  return useQuery<Customer[]>({
    queryKey: queryKeys.customers,
    queryFn: () => listTempCustomers(),
  });
}

export function useCreateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Omit<Customer, "id">) => createTempCustomer(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.customers });
    },
  });
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: Partial<Omit<Customer, "id">>;
    }) => updateTempCustomer(id, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.customers });
    },
  });
}

