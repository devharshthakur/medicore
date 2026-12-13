import { defineHandler } from 'nitro';

import { listPublicVerifiedHospitals } from '#services/hospitals.ts';

export default defineHandler(async () => {
  return Response.json({ hospitals: await listPublicVerifiedHospitals() });
});
