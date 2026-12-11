import { useQuery } from '@tanstack/vue-query';
import type { MaybeRefOrGetter } from 'vue';
import { adminHospitalsQueryOptions } from '~/utils/queries';

export function useHospitalFilter(
  isSuperAdmin: MaybeRefOrGetter<boolean>,
  initialValue = 'all',
) {
  const hospitalFilter = shallowRef(initialValue);
  const hospitalsQuery = useQuery(adminHospitalsQueryOptions(isSuperAdmin));

  const selectedHospitalId = computed(() =>
    toValue(isSuperAdmin) && hospitalFilter.value !== 'all'
      ? hospitalFilter.value
      : undefined,
  );

  const hospitalFilterItems = computed(() => [
    { label: 'All hospitals', value: 'all' },
    ...(hospitalsQuery.data.value?.hospitals ?? []).map((hospital) => ({
      label: hospital.name,
      value: hospital.id,
    })),
  ]);

  return {
    hospitalFilter,
    selectedHospitalId,
    hospitalsQuery,
    hospitalFilterItems,
  };
}
