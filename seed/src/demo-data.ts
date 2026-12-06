/**
 * Fixed, public demo identities documented in seed/README.md. Safe only
 * because the target is a disposable local demo database; never reuse them
 * where real accounts exist.
 */
export const DEMO = {
  hospital: {
    id: 'demo-hospital',
    name: 'Meridian General Hospital',
    slug: 'meridian-general',
  },
  patient: {
    id: 'demo-patient',
    accountId: 'demo-patient-account',
    name: 'Demo Patient',
    email: 'demo@medcore.local',
    password: 'MedCore-Demo-2026',
  },
} as const;
