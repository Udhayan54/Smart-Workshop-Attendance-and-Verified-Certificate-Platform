import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { Registration } from '@/types/api';
import { isDateInRange } from '@/components/charts/DateRangeFilter';
import { DashboardPage } from '@/pages/student/DashboardPage';
import { TrainerDashboardPage } from '@/pages/trainer/TrainerDashboardPage';
import { CoordinatorDashboardPage } from '@/pages/coordinator/CoordinatorDashboardPage';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u-1', name: 'Test User', email: 'test@smartworkshop.local', role: 'Student' },
    loading: false,
  }),
}));

vi.mock('@/services/endpoints', () => ({
  registrationsService: { listMy: vi.fn() },
  certificatesService: { listMy: vi.fn() },
  supportService: { listNotifications: vi.fn() },
  attendanceService: { getMyForWorkshop: vi.fn() },
  staffWorkshopsService: { list: vi.fn() },
  staffSessionsService: { list: vi.fn() },
  staffRegistrationsService: {
    listForTrainer: vi.fn(),
    listForCoordinator: vi.fn(),
  },
  staffAttendanceService: { getHistory: vi.fn() },
  reportsService: { getDashboard: vi.fn() },
}));

import {
  attendanceService,
  certificatesService,
  registrationsService,
  reportsService,
  staffAttendanceService,
  staffRegistrationsService,
  staffSessionsService,
  staffWorkshopsService,
  supportService,
} from '@/services/endpoints';

describe('Dashboard Analytics Charts & Date Filtering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('isDateInRange filters Today, This Month, and Custom ranges accurately', () => {
    const nowIso = new Date().toISOString();
    const oldIso = '2020-01-15T10:00:00.000Z';

    expect(isDateInRange(oldIso, { preset: 'all', from: '', to: '' })).toBe(true);
    expect(isDateInRange(nowIso, { preset: 'today', from: '', to: '' })).toBe(true);
    expect(isDateInRange(oldIso, { preset: 'today', from: '', to: '' })).toBe(false);
    expect(isDateInRange(nowIso, { preset: 'month', from: '', to: '' })).toBe(true);
    expect(
      isDateInRange('2026-06-15T12:00:00.000Z', {
        preset: 'custom',
        from: '2026-06-01',
        to: '2026-06-30',
      })
    ).toBe(true);
    expect(
      isDateInRange('2026-07-05T12:00:00.000Z', {
        preset: 'custom',
        from: '2026-06-01',
        to: '2026-06-30',
      })
    ).toBe(false);
  });

  it('Student Dashboard renders all 3 analytics charts and responds to date filter', async () => {
    const user = userEvent.setup();
    vi.mocked(registrationsService.listMy).mockResolvedValue([
      {
        id: 'reg-1',
        registrationRef: 'REG-1',
        status: 'Confirmed',
        createdAt: new Date().toISOString(),
        studentId: 'u-1',
        workshopId: {
          id: 'ws-1',
          title: 'TypeScript Bootcamp',
          slug: 'ts-bootcamp',
          status: 'Published',
          mode: 'online',
          venue: 'Zoom',
          timezone: 'UTC',
          cancellationCutoffAt: null,
        },
      } as Registration,
    ]);
    vi.mocked(certificatesService.listMy).mockResolvedValue([]);
    vi.mocked(supportService.listNotifications).mockResolvedValue([]);
    vi.mocked(attendanceService.getMyForWorkshop).mockResolvedValue({
      records: [
        {
          id: 'att-1',
          workshopId: 'ws-1',
          sessionId: {
            id: 's-1',
            title: 'Session 1',
            startTime: '2020-01-10T10:00:00.000Z',
            endTime: '2020-01-10T12:00:00.000Z',
            status: 'Finalized',
          },
          registrationId: 'reg-1',
          studentId: 'u-1',
          status: 'Present',
          method: 'manual',
          markedAt: '2020-01-10T10:05:00.000Z',
          correctedReason: '',
          correctedAt: null,
        },
      ],
      eligibility: {
        totalSessions: 1,
        presentSessions: 1,
        excusedSessions: 0,
        absentSessions: 0,
        attendancePercentage: 100,
        requiredPercentage: 75,
        isEligible: true,
      },
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('My Attendance Overview')).toBeInTheDocument();
    expect(screen.getByText('Attendance Progress')).toBeInTheDocument();
    expect(screen.getByText('Workshop Attendance Comparison')).toBeInTheDocument();

    // Switching to Today excludes the 2020 record and shows empty state
    await user.click(screen.getByRole('button', { name: 'Today' }));
    expect(
      await screen.findByText('No attendance records found for this period.')
    ).toBeInTheDocument();
  });

  it('Trainer Dashboard renders all 4 analytics charts from backend data', async () => {
    vi.mocked(staffWorkshopsService.list).mockResolvedValue([
      {
        id: 'ws-1',
        title: 'API Security Lab',
        slug: 'api-sec',
        description: 'Desc',
        categoryId: 'cat-1',
        agenda: [],
        outcomes: [],
        prerequisites: [],
        imageFile: '',
        mode: 'online',
        venue: 'Zoom',
        timezone: 'UTC',
        capacity: 50,
        reservedCount: 10,
        availableSeats: 40,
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
        trainerIds: ['tr-1'],
        coordinatorIds: ['co-1'],
      },
    ]);
    vi.mocked(staffSessionsService.list).mockResolvedValue([]);
    vi.mocked(staffRegistrationsService.listForTrainer).mockResolvedValue([]);
    vi.mocked(staffAttendanceService.getHistory).mockResolvedValue([
      {
        sessionId: 'sess-1',
        sessionTitle: 'OWASP Intro',
        sessionStatus: 'Finalized',
        startTime: new Date().toISOString(),
        endTime: new Date().toISOString(),
        finalizedAt: new Date().toISOString(),
        workshopId: 'ws-1',
        workshopTitle: 'API Security Lab',
        workshopStatus: 'Published',
        venue: 'Zoom',
        trainer: { id: 'tr-1', name: 'Bob Trainer', email: 'bob@test.local' },
        totalStudents: 10,
        markedCount: 10,
        presentCount: 8,
        absentCount: 2,
        lateCount: 0,
        excusedCount: 0,
        lastSubmittedAt: new Date().toISOString(),
        verificationStatus: 'Verified',
      },
    ]);

    render(
      <MemoryRouter>
        <TrainerDashboardPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Attendance Overview')).toBeInTheDocument();
    expect(screen.getByText('Session Attendance Trends')).toBeInTheDocument();
    expect(screen.getByText('Workshop-wise Attendance')).toBeInTheDocument();
    expect(screen.getByText('Session Performance')).toBeInTheDocument();
  });

  it('Coordinator Dashboard renders all 5 analytics charts from backend data', async () => {
    vi.mocked(staffWorkshopsService.list).mockResolvedValue([
      {
        id: 'ws-1',
        title: 'API Security Lab',
        slug: 'api-sec',
        description: 'Desc',
        categoryId: 'cat-1',
        agenda: [],
        outcomes: [],
        prerequisites: [],
        imageFile: '',
        mode: 'online',
        venue: 'Zoom',
        timezone: 'UTC',
        capacity: 50,
        reservedCount: 10,
        availableSeats: 40,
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
        trainerIds: [{ id: 'tr-1', name: 'Bob Trainer', email: 'bob@test.local' }],
        coordinatorIds: ['co-1'],
      },
    ]);
    vi.mocked(staffSessionsService.list).mockResolvedValue([]);
    vi.mocked(staffRegistrationsService.listForCoordinator).mockResolvedValue([]);
    vi.mocked(reportsService.getDashboard).mockResolvedValue({
      totalWorkshops: 1,
      workshopsByStatus: { Published: 1 },
      totalStudents: 10,
      confirmedRegistrations: 10,
      cancelledRegistrations: 0,
      presentAttendanceRecords: 8,
      issuedCertificates: 0,
      revokedCertificates: 0,
      openTickets: 0,
    });
    vi.mocked(staffAttendanceService.getHistory).mockResolvedValue([
      {
        sessionId: 'sess-1',
        sessionTitle: 'OWASP Intro',
        sessionStatus: 'Finalized',
        startTime: new Date().toISOString(),
        endTime: new Date().toISOString(),
        finalizedAt: new Date().toISOString(),
        workshopId: 'ws-1',
        workshopTitle: 'API Security Lab',
        workshopStatus: 'Published',
        venue: 'Zoom',
        trainer: { id: 'tr-1', name: 'Bob Trainer', email: 'bob@test.local' },
        totalStudents: 10,
        markedCount: 10,
        presentCount: 8,
        absentCount: 2,
        lateCount: 0,
        excusedCount: 0,
        lastSubmittedAt: new Date().toISOString(),
        verificationStatus: 'Verified',
      },
    ]);

    render(
      <MemoryRouter>
        <CoordinatorDashboardPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Overall Attendance Distribution')).toBeInTheDocument();
    expect(screen.getByText('Monthly Attendance Trends')).toBeInTheDocument();
    expect(screen.getByText('Workshop-wise Attendance')).toBeInTheDocument();
    expect(screen.getByText('Attendance Verification Status')).toBeInTheDocument();
    expect(screen.getByText('Trainer-wise Attendance Performance')).toBeInTheDocument();
  });
});
