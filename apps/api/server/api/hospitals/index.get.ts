import { defineHandler } from 'nitro';
import { listVerifiedHospitals } from '@medcore/organization/hospitals';

export default defineHandler(async () => {
  return Response.json({ hospitals: await listVerifiedHospitals() });
});
