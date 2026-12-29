import { describe, expect, it } from 'vitest';
import {
  canStudentCancelRegistration,
  getRegistrationWindowState,
  getSafeMeetingLink,
  getSafeRedirectPath,
} from '@/utils/format';
import { Registration, Workshop } from '@/types/api';

function makeReg(overrides: Partial<Registration> = {}): Registration {
  return {
    id: 'reg-1',
    workshopId: {
      id: 'ws-1',
      title: 'TypeScript Workshop',
      slug: 'ts-workshop',
      mode: 'online',
      venue: '',
      onlineMeetingLink: 'https://meet.example.com/room-1',
      timezone: 'Asia/Kolkata',
      status: 'Published',
      cancellationCutoffAt: new Date(Date.now() + 60 * 60_000).toISOString(),
    },
    studentId: 'stu-1',
    registrationRef: 'REG-1234ABCD',
    ticketToken: 'TKT-1234',
    status: 'Confirmed',
    seatReleased: false,
    cancelledAt: null,
    cancelReason: '',
    emailStatus: 'sent',
    emailAttempts: 1,
    emailLastError: '',
    emailSentAt: null,
    certificateConsent: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function makeWorkshop(overrides: Partial<Workshop> = {}): Workshop {
  return {
    id: 'ws-1',
    categoryId: 'cat-1',
    title: 'Sample Workshop',
    slug: 'sample-workshop',
    description: 'Workshop description text.',
    agenda: [],
    outcomes: [],
    prerequisites: [],
    trainerIds: [],
    imageFile: '',
    mode: 'offline',
    venue: 'Hall A',
    timezone: 'Asia/Kolkata',
    capacity: 20,
    reservedCount: 5,
    availableSeats: 15,
    registrationOpenAt: null,
    registrationCloseAt: null,
    cancellationCutoffAt: null,
    eligibilityPercentage: 75,
    status: 'Published',
    publishedAt: null,
    completedAt: null,
    cancelledAt: null,
    archivedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('format & security helpers', () => {
  it('returns onlineMeetingLink only for Confirmed registrations of active workshops', () => {
    expect(getSafeMeetingLink(makeReg())).toBe('https://meet.example.com/room-1');
    expect(getSafeMeetingLink(makeReg({ status: 'Cancelled' }))).toBeNull();

    const cancelledWorkshopReg = makeReg({
      workshopId: {
        id: 'ws-1',
        title: 'TS',
        slug: 'ts',
        mode: 'online',
        venue: '',
        onlineMeetingLink: 'https://meet.example.com/room-1',
        timezone: 'Asia/Kolkata',
        status: 'Cancelled',
        cancellationCutoffAt: null,
      },
    });
    expect(getSafeMeetingLink(cancelledWorkshopReg)).toBeNull();

    const unsafeSchemeReg = makeReg({
      workshopId: {
        id: 'ws-1',
        title: 'TS',
        slug: 'ts',
        mode: 'online',
        venue: '',
        onlineMeetingLink: 'javascript:alert(1)',
        timezone: 'Asia/Kolkata',
        status: 'Published',
        cancellationCutoffAt: null,
      },
    });
    expect(getSafeMeetingLink(unsafeSchemeReg)).toBeNull();
  });

  it('enforces cancellation cutoff and status rules', () => {
    expect(canStudentCancelRegistration(makeReg())).toBe(true);
    expect(canStudentCancelRegistration(makeReg({ status: 'Cancelled' }))).toBe(false);

    const pastCutoffReg = makeReg({
      workshopId: {
        id: 'ws-1',
        title: 'TS',
        slug: 'ts',
        mode: 'online',
        venue: '',
        timezone: 'Asia/Kolkata',
        status: 'Published',
        cancellationCutoffAt: new Date(Date.now() - 60_000).toISOString(),
      },
    });
    expect(canStudentCancelRegistration(pastCutoffReg)).toBe(false);
  });

  it('computes registration window state accurately', () => {
    expect(getRegistrationWindowState(makeWorkshop()).canRegister).toBe(true);
    expect(getRegistrationWindowState(makeWorkshop({ availableSeats: 0 })).label).toBe('Full');
    expect(
      getRegistrationWindowState(
        makeWorkshop({ registrationOpenAt: new Date(Date.now() + 60_000).toISOString() })
      ).label
    ).toBe('Opens Soon');
    expect(
      getRegistrationWindowState(
        makeWorkshop({ registrationCloseAt: new Date(Date.now() - 60_000).toISOString() })
      ).label
    ).toBe('Registration Closed');
  });

  it('prevents open redirects via getSafeRedirectPath', () => {
    expect(getSafeRedirectPath('/workshops/ts-101')).toBe('/workshops/ts-101');
    expect(getSafeRedirectPath('https://evil.example.com')).toBe('/student/dashboard');
    expect(getSafeRedirectPath('//evil.example.com')).toBe('/student/dashboard');
    expect(getSafeRedirectPath(null)).toBe('/student/dashboard');
  });
});
