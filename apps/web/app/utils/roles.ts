import type {
  AppRole,
  HospitalStatus,
  InvitationStatus,
} from '@medcore/shared/constants';

export type BadgeColor =
  | 'primary'
  | 'secondary'
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'neutral';

export interface RoleFocusArea {
  title: string;
  description: string;
  icon: string;
}

export interface RoleMeta {
  label: string;
  icon: string;
  color: BadgeColor;
  summary: string;
  focusAreas: readonly RoleFocusArea[];
}

export const ROLE_META: Record<AppRole, RoleMeta> = {
  'super-admin': {
    label: 'Super Admin',
    icon: 'i-lucide-shield',
    color: 'primary',
    summary:
      'Cross-tenant platform administration, hospital onboarding, verification, and Hospital Admin lifecycle.',
    focusAreas: [
      {
        title: 'Hospital Onboarding',
        description:
          'Register new hospital tenants and verify them to unlock invitations and patient sign-up.',
        icon: 'i-lucide-building-2',
      },
      {
        title: 'Hospital Admin Invitations',
        description:
          'Send single-use invitations to onboard Hospital Admins for verified hospitals.',
        icon: 'i-lucide-mail-plus',
      },
      {
        title: 'Platform Admin Oversight',
        description:
          'Review Hospital Admin accounts across tenants and deactivate compromised accounts.',
        icon: 'i-lucide-users',
      },
    ],
  },
  'hospital-admin': {
    label: 'Hospital Admin',
    icon: 'i-lucide-building-2',
    color: 'info',
    summary:
      'Hospital-scoped operations: invite clinical and support staff, manage staff roles, and control access.',
    focusAreas: [
      {
        title: 'Staff Onboarding',
        description:
          'Invite doctors, nurses, receptionists, lab technicians, pharmacists, and accountants.',
        icon: 'i-lucide-mail-plus',
      },
      {
        title: 'Role & Access Control',
        description:
          'Reassign non-admin staff roles or deactivate accounts with immediate session revocation.',
        icon: 'i-lucide-user-cog',
      },
      {
        title: 'Departments & Capacity',
        description:
          'Hospital KPIs, department occupancy, and bed allocation dashboards arrive in the next milestone.',
        icon: 'i-lucide-layout-grid',
      },
    ],
  },
  doctor: {
    label: 'Doctor',
    icon: 'i-lucide-stethoscope',
    color: 'success',
    summary:
      'Clinical workspace for patient encounters, medical records, prescriptions, lab orders, and availability.',
    focusAreas: [
      {
        title: 'Appointment Timeline',
        description:
          'Daily schedule sorted by time with status indicators and quick patient lookup.',
        icon: 'i-lucide-calendar-clock',
      },
      {
        title: 'EMR & Prescriptions',
        description:
          'Append-only encounter notes, clinical diagnoses, and prescription issuance.',
        icon: 'i-lucide-file-text',
      },
      {
        title: 'Lab & Radiology Orders',
        description:
          'Order diagnostic tests and review incoming results requiring approval.',
        icon: 'i-lucide-flask-conical',
      },
    ],
  },
  nurse: {
    label: 'Nurse',
    icon: 'i-lucide-activity',
    color: 'success',
    summary:
      'Patient care workspace for vitals capture, medication administration notes, and ward coordination.',
    focusAreas: [
      {
        title: 'Vitals Recording',
        description:
          'Log blood pressure, temperature, heart rate, and oxygen saturation during intake and rounds.',
        icon: 'i-lucide-heart-pulse',
      },
      {
        title: 'Medication Notes',
        description:
          'Track administered doses against active doctor prescriptions.',
        icon: 'i-lucide-syringe',
      },
      {
        title: 'Ward Management',
        description:
          'Coordinate bed assignments, handovers, and inpatient status updates.',
        icon: 'i-lucide-bed',
      },
    ],
  },
  receptionist: {
    label: 'Receptionist',
    icon: 'i-lucide-calendar-check',
    color: 'warning',
    summary:
      'Front-desk onboarding for patients, appointment scheduling, check-in, and billing desk coordination.',
    focusAreas: [
      {
        title: 'Patient Onboarding',
        description:
          'Send single-use invitations so new patients can activate their hospital portal account.',
        icon: 'i-lucide-mail-plus',
      },
      {
        title: 'Appointment Scheduling',
        description:
          'Book, reschedule, and check in patient appointments across hospital doctors.',
        icon: 'i-lucide-calendar-days',
      },
      {
        title: 'Front-Desk Billing',
        description:
          'Generate consultation invoices and record counter payments.',
        icon: 'i-lucide-receipt-text',
      },
    ],
  },
  'lab-technician': {
    label: 'Lab Technician',
    icon: 'i-lucide-flask-conical',
    color: 'secondary',
    summary:
      'Diagnostic queue for incoming lab orders, specimen processing, and verified result uploads.',
    focusAreas: [
      {
        title: 'Incoming Test Orders',
        description:
          'Track doctor-ordered blood panels, imaging, and pathology requests.',
        icon: 'i-lucide-clipboard-list',
      },
      {
        title: 'Result Uploads',
        description:
          'Enter structured lab values and attach diagnostic reports.',
        icon: 'i-lucide-upload',
      },
      {
        title: 'Report Approvals',
        description:
          'Verify completed lab reports so clinicians and patients can review them.',
        icon: 'i-lucide-file-check',
      },
    ],
  },
  pharmacist: {
    label: 'Pharmacist',
    icon: 'i-lucide-pill',
    color: 'secondary',
    summary:
      'Hospital pharmacy workspace for prescription verification, dispensing, and stock management.',
    focusAreas: [
      {
        title: 'Prescription Queue',
        description:
          'Verify active prescriptions issued by doctors before dispensing.',
        icon: 'i-lucide-clipboard-check',
      },
      {
        title: 'Medicine Dispensing',
        description:
          'Record dispensed quantities and flag drug interactions or substitutions.',
        icon: 'i-lucide-package-check',
      },
      {
        title: 'Inventory Alerts',
        description:
          'Monitor stock levels, batch expiry dates, and low-stock reorder thresholds.',
        icon: 'i-lucide-boxes',
      },
    ],
  },
  accountant: {
    label: 'Accountant',
    icon: 'i-lucide-receipt-text',
    color: 'warning',
    summary:
      'Hospital finance workspace for invoices, insurance claims, payment reconciliation, and reporting.',
    focusAreas: [
      {
        title: 'Invoice Ledger',
        description:
          'Audit consultation, lab, and pharmacy invoices across the hospital.',
        icon: 'i-lucide-file-spreadsheet',
      },
      {
        title: 'Insurance Claims',
        description:
          'Track claim submissions, approvals, and outstanding insurer balances.',
        icon: 'i-lucide-landmark',
      },
      {
        title: 'Payment Reconciliation',
        description:
          'Reconcile cash, card, and online settlements into daily financial summaries.',
        icon: 'i-lucide-wallet',
      },
    ],
  },
  patient: {
    label: 'Patient',
    icon: 'i-lucide-user-round',
    color: 'neutral',
    summary:
      'Personal health portal to book appointments, review your medical records, download reports, and manage bills.',
    focusAreas: [
      {
        title: 'My Appointments',
        description:
          'Book upcoming visits and view your appointment schedule at your hospital.',
        icon: 'i-lucide-calendar',
      },
      {
        title: 'Medical Records & Reports',
        description:
          'Access consultation summaries, prescriptions, and approved lab reports.',
        icon: 'i-lucide-folder-heart',
      },
      {
        title: 'Billing & Payments',
        description: 'Review hospital invoices and download payment receipts.',
        icon: 'i-lucide-credit-card',
      },
    ],
  },
};

export const HOSPITAL_STATUS_META: Record<
  HospitalStatus,
  { label: string; color: BadgeColor }
> = {
  pending: { label: 'Pending verification', color: 'warning' },
  verified: { label: 'Verified', color: 'success' },
  suspended: { label: 'Suspended', color: 'error' },
};

export const INVITATION_STATUS_META: Record<
  InvitationStatus,
  { label: string; color: BadgeColor }
> = {
  pending: { label: 'Pending', color: 'warning' },
  accepted: { label: 'Accepted', color: 'success' },
  revoked: { label: 'Revoked', color: 'neutral' },
  expired: { label: 'Expired', color: 'error' },
};

export function formatRole(role: AppRole): string {
  return ROLE_META[role].label;
}

// A missing role list allows every role; otherwise the user's role must be in it.
export function roleAllows(
  roles: readonly AppRole[] | undefined,
  role: AppRole | undefined,
): boolean {
  return roles === undefined || (role !== undefined && roles.includes(role));
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) {
    return 'MC';
  }

  const first = parts[0]?.[0] ?? '';
  const second =
    parts.length > 1
      ? (parts[parts.length - 1]?.[0] ?? '')
      : (parts[0]?.[1] ?? '');

  return `${first}${second}`.toUpperCase();
}

export function formatDateTime(
  value: string | Date | null | undefined,
): string {
  if (!value) {
    return '—';
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function summarizeUserAgent(userAgent: string | null): {
  device: string;
  detail: string;
  icon: string;
} {
  if (!userAgent) {
    return {
      device: 'Unknown device',
      detail: 'No user agent recorded',
      icon: 'i-lucide-globe',
    };
  }

  const isMobile = /iphone|ipad|android|mobile/i.test(userAgent);

  let browser = 'Browser';
  if (/edg\//i.test(userAgent)) browser = 'Microsoft Edge';
  else if (/chrome\//i.test(userAgent) && !/chromium/i.test(userAgent))
    browser = 'Chrome';
  else if (/firefox\//i.test(userAgent)) browser = 'Firefox';
  else if (/safari\//i.test(userAgent) && !/chrome/i.test(userAgent))
    browser = 'Safari';
  else if (/curl\//i.test(userAgent)) browser = 'curl';

  let os = '';
  if (/mac os x/i.test(userAgent)) os = 'macOS';
  else if (/windows/i.test(userAgent)) os = 'Windows';
  else if (/android/i.test(userAgent)) os = 'Android';
  else if (/iphone|ipad/i.test(userAgent)) os = 'iOS';
  else if (/linux/i.test(userAgent)) os = 'Linux';

  const device = os ? `${browser} on ${os}` : browser;

  return {
    device,
    detail: userAgent,
    icon: isMobile ? 'i-lucide-smartphone' : 'i-lucide-laptop',
  };
}
