import type { QueryKey } from '@tanstack/vue-query';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import { extractApiError } from '~/utils/api';

export function useApiMutation<TData, TVariables = void>(options: {
  mutationFn: (variables: TVariables) => Promise<TData>;
  error: { title: string; fallback: string };
  invalidate?: QueryKey;
  invalidateMany?: QueryKey[];
  onSuccess?: (data: TData, variables: TVariables) => unknown;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();

  return useMutation<TData, Error, TVariables>({
    mutationFn: options.mutationFn,
    onSuccess: async (data, variables) => {
      await options.onSuccess?.(data, variables);

      if (options.invalidate) {
        await queryClient.invalidateQueries({ queryKey: options.invalidate });
      }

      for (const queryKey of options.invalidateMany ?? []) {
        await queryClient.invalidateQueries({ queryKey });
      }
    },
    onError: (error) => {
      toast.add({
        color: 'error',
        title: options.error.title,
        description: extractApiError(error, options.error.fallback).message,
      });
    },
  });
}
