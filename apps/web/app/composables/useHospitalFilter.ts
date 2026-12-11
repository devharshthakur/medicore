import { useQuery } from '@tanstack/vue-query';
import type { MaybeRefOrGetter } from 'vue';
import { adminHospitalsQueryOptions } from '~/utils/queries';

// Super admins can scope list queries to one hospital; every other role always
// queries their own hospital, so the selected id stays `undefined` for them.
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
