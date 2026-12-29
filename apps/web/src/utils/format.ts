import {
  CategoryRef,
  Registration,
  RegistrationWorkshopSummary,
  Workshop,
} from '@/types/api';

export function formatDate(value: string | null | undefined, timezone?: string): string {
  if (!value) return 'TBD';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'TBD';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      ...(timezone ? { timeZone: timezone } : {}),
    }).format(date);
  } catch {
    return date.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }
}

export function formatDateTime(value: string | null | undefined, timezone?: string): string {
  if (!value) return 'TBD';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'TBD';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      ...(timezone ? { timeZone: timezone } : {}),
    }).format(date);
  } catch {
    return date.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }
}

export function formatRelativeTime(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return 'Just now';
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m ago`;
  if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)}h ago`;
  if (diffSeconds < 604800) return `${Math.floor(diffSeconds / 86400)}d ago`;
  return formatDate(value);
}

export function getCategoryName(category: CategoryRef | string | undefined): string {
  if (!category) return 'General';
  if (typeof category === 'string') return 'Workshop';
  return category.name || 'General';
}

export function getWorkshopIdFromRef(ref: RegistrationWorkshopSummary | string): string {
  if (typeof ref === 'string') return ref;
  return ref.id || ref._id || '';
}

export function getWorkshopSummary(
  ref: RegistrationWorkshopSummary | string
): RegistrationWorkshopSummary | null {
  if (typeof ref === 'string') return null;
  return ref;
}

/**
 * Defensive frontend guard: never reveal a meeting link unless the registration
 * is Confirmed AND the workshop itself is not Cancelled/Archived.
 */
export function getSafeMeetingLink(registration: Registration): string | null {
  if (registration.status !== 'Confirmed') return null;
  const workshop = getWorkshopSummary(registration.workshopId);
  if (!workshop) return null;
  if (workshop.status === 'Cancelled' || workshop.status === 'Archived') return null;
  const link = workshop.onlineMeetingLink?.trim();
  if (!link) return null;
  return /^https?:\/\//i.test(link) ? link : null;
}

export function getRegistrationWindowState(workshop: Workshop): {
  canRegister: boolean;
  label: string;
  reason: string | null;
} {
  const now = Date.now();
  if (workshop.status !== 'Published') {
    return {
      canRegister: false,
      label: workshop.status,
      reason: 'This workshop is not currently open for registration.',
    };
  }
  if (workshop.registrationOpenAt && now < new Date(workshop.registrationOpenAt).getTime()) {
    return {
      canRegister: false,
      label: 'Opens Soon',
      reason: `Registration opens on ${formatDateTime(workshop.registrationOpenAt, workshop.timezone)}.`,
    };
  }
  if (workshop.registrationCloseAt && now > new Date(workshop.registrationCloseAt).getTime()) {
    return {
      canRegister: false,
      label: 'Registration Closed',
      reason: `Registration closed on ${formatDateTime(workshop.registrationCloseAt, workshop.timezone)}.`,
    };
  }
  if (workshop.availableSeats <= 0) {
    return {
      canRegister: false,
      label: 'Full',
      reason: 'All seats for this workshop have been reserved.',
    };
  }
  return {
    canRegister: true,
    label: 'Open',
    reason: null,
  };
}

export function canStudentCancelRegistration(registration: Registration): boolean {
  if (registration.status !== 'Confirmed') return false;
  const workshop = getWorkshopSummary(registration.workshopId);
  if (!workshop) return false;
  if (workshop.status === 'Completed' || workshop.status === 'Cancelled' || workshop.status === 'Archived') {
    return false;
  }
  if (workshop.cancellationCutoffAt) {
    return Date.now() <= new Date(workshop.cancellationCutoffAt).getTime();
  }
  return true;
}

export function formatModeLabel(mode: string): string {
  if (mode === 'online') return 'Online';
  if (mode === 'hybrid') return 'Hybrid';
  return 'In-Person';
}

export function getWorkshopImageUrl(workshopId: string, hasImage: boolean): string | null {
  if (!hasImage) return null;
  const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');
  return `${base}/workshops/${encodeURIComponent(workshopId)}/image`;
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function getSafeRedirectPath(raw: string | null | undefined, fallback = '/student/dashboard'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  if (!raw.startsWith('/') || raw.startsWith('//')) return fallback;
  return raw;
}
