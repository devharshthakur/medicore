import type {
  AppointmentStatus,
  InvoiceStatus,
} from '@medcore/shared/constants';

export function visitStatusColor(
  status: AppointmentStatus,
): 'success' | 'info' | 'warning' | 'error' | 'neutral' {
  if (status === 'completed') {
    return 'success';
  }
  if (status === 'in_progress') {
    return 'info';
  }
  if (status === 'cancelled') {
    return 'error';
  }
  if (status === 'no_show') {
    return 'warning';
  }
  return 'neutral';
}

export function invoiceStatusColor(
  status: InvoiceStatus,
): 'success' | 'info' | 'warning' {
  if (status === 'paid') {
    return 'success';
  }
  if (status === 'finalized') {
    return 'info';
  }
  return 'warning';
}

export function invoiceStatusLabel(
  status: InvoiceStatus,
  totalMinor?: number | null,
): string {
  if (status === 'finalized' && (totalMinor ?? 0) === 0) {
    return 'No payment due';
  }
  return status;
}

export function formatInr(minor: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(minor / 100);
}

export function rupeesToMinor(rupees: number): number {
  return Math.round(rupees * 100);
}

export function minorToRupees(minor: number): number {
  return minor / 100;
}
