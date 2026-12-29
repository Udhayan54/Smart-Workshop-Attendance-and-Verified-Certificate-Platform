import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/context/ToastContext';
import { AuthProvider } from '@/context/AuthContext';
import {
  ProtectedCoordinatorRoute,
  ProtectedTrainerRoute,
} from '@/routes/ProtectedRoute';
import { TrainerMarkAttendancePage } from '@/pages/trainer/TrainerMarkAttendancePage';
import { CoordinatorTrainerAssignmentsPage } from '@/pages/coordinator/CoordinatorTrainerAssignmentsPage';
import { CoordinatorAttendanceCorrectionsPage } from '@/pages/coordinator/CoordinatorAttendanceCorrectionsPage';
import {
  authService,
  staffAttendanceService,
  staffSessionsService,
  staffWorkshopsService,
} from '@/services/endpoints';

vi.mock('@/services/endpoints', async () => {
  const actual = await vi.importActual<typeof import('@/services/endpoints')>(
    '@/services/endpoints'
  );
  return {
    ...actual,
    authService: {
      ...actual.authService,
      me: vi.fn(),
      refreshCsrf: vi.fn(),
    },
    staffWorkshopsService: {
      ...actual.staffWorkshopsService,
      list: vi.fn(),
    },
    staffSessionsService: {
      ...actual.staffSessionsService,
      list: vi.fn(),
    },
    staffAttendanceService: {
      ...actual.staffAttendanceService,
      getSessionRoster: vi.fn(),
      markBatch: vi.fn(),
      correct: vi.fn(),
    },
  };
});

describe('Trainer & Coordinator Portal RBAC and Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('blocks Student from accessing /trainer/* and /coordinator/* routes', async () => {
    vi.mocked(authService.me).mockResolvedValue({
      id: 'stu-1',
      name: 'Alice Student',
      email: 'alice@smartworkshop.local',
      role: 'Student',
      phone: '',
      institution: '',
      department: '',
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    vi.mocked(authService.refreshCsrf).mockResolvedValue('csrf-1');

    const r1 = render(
      <MemoryRouter initialEntries={['/trainer/dashboard']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route element={<ProtectedTrainerRoute />}>
                <Route path="/trainer/dashboard" element={<div>Trainer Secret</div>} />
              </Route>
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );
    expect(await screen.findByText('Trainer Portal Only')).toBeInTheDocument();
    expect(screen.queryByText('Trainer Secret')).not.toBeInTheDocument();
    r1.unmount();

    render(
      <MemoryRouter initialEntries={['/coordinator/dashboard']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route element={<ProtectedCoordinatorRoute />}>
                <Route path="/coordinator/dashboard" element={<div>Coordinator Secret</div>} />
              </Route>
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );
    expect(await screen.findByText('Coordinator Portal Only')).toBeInTheDocument();
    expect(screen.queryByText('Coordinator Secret')).not.toBeInTheDocument();
  });

  it('TrainerMarkAttendancePage submits Present/Late batch with confirmation', async () => {
    const user = userEvent.setup();
    vi.mocked(staffWorkshopsService.list).mockResolvedValue([
      {
        id: 'ws-1',
        categoryId: 'cat-1',
        title: 'API Security Lab',
        slug: 'api-sec-lab',
        description: 'Workshop',
        agenda: [],
        outcomes: [],
        prerequisites: [],
        trainerIds: [],
        coordinatorIds: [],
        imageFile: '',
        mode: 'online',
        venue: '',
        timezone: 'Asia/Kolkata',
        capacity: 50,
        reservedCount: 2,
        availableSeats: 48,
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
      },
    ]);
    vi.mocked(staffSessionsService.list).mockResolvedValue([
      {
        id: 'sess-1',
        workshopId: 'ws-1',
        title: 'Session 1',
        description: '',
        trainerId: null,
        startTime: new Date().toISOString(),
        endTime: new Date(Date.now() + 3600_000).toISOString(),
        checkInOpenAt: new Date().toISOString(),
        checkInCloseAt: new Date(Date.now() + 3600_000).toISOString(),
        status: 'Scheduled',
        finalizedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);
    vi.mocked(staffAttendanceService.getSessionRoster).mockResolvedValue({
      session: {
        id: 'sess-1',
        workshopId: 'ws-1',
        title: 'Session 1',
        description: '',
        trainerId: null,
        startTime: new Date().toISOString(),
        endTime: new Date(Date.now() + 3600_000).toISOString(),
        checkInOpenAt: new Date().toISOString(),
        checkInCloseAt: new Date(Date.now() + 3600_000).toISOString(),
        status: 'Scheduled',
        finalizedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      roster: [
        {
          registrationId: 'reg-1',
          registrationRef: 'REG-001',
          student: { id: 's-1', name: 'Alice', email: 'alice@test.local' },
          status: 'Not marked',
          attendanceId: null,
          method: null,
          markedAt: null,
        },
      ],
    });
    vi.mocked(staffAttendanceService.markBatch).mockResolvedValue({
      createdCount: 1,
      skippedCount: 0,
    });

    render(
      <MemoryRouter>
        <ToastProvider>
          <TrainerMarkAttendancePage />
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Alice')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Excused' }));
    await user.click(screen.getByRole('button', { name: /save attendance \(1\)/i }));
    await user.click(screen.getByRole('button', { name: /^save attendance$/i }));

    await waitFor(() => {
      expect(staffAttendanceService.markBatch).toHaveBeenCalledWith('sess-1', [
        { registrationId: 'reg-1', status: 'Excused' },
      ]);
    });
  });

  it('CoordinatorTrainerAssignmentsPage is strictly read-only', async () => {
    vi.mocked(staffWorkshopsService.list).mockResolvedValue([
      {
        id: 'ws-1',
        categoryId: 'cat-1',
        title: 'API Security Lab',
        slug: 'api-sec-lab',
        description: 'Workshop',
        agenda: [],
        outcomes: [],
        prerequisites: [],
        trainerIds: [
          { id: 't-1', name: 'Maya Trainer', email: 'trainer@smartworkshop.local' },
        ],
        coordinatorIds: [],
        imageFile: '',
        mode: 'online',
        venue: '',
        timezone: 'Asia/Kolkata',
        capacity: 50,
        reservedCount: 1,
        availableSeats: 49,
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
      },
    ]);
    vi.mocked(staffSessionsService.list).mockResolvedValue([]);

    render(
      <MemoryRouter>
        <ToastProvider>
          <CoordinatorTrainerAssignmentsPage />
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Maya Trainer')).toBeInTheDocument();
    expect(screen.getByText(/cannot assign, reassign, or remove trainers/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /assign/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument();
  });

  it('CoordinatorAttendanceCorrectionsPage requires mandatory reason before submitting', async () => {
    const user = userEvent.setup();
    vi.mocked(staffWorkshopsService.list).mockResolvedValue([
      {
        id: 'ws-1',
        categoryId: 'cat-1',
        title: 'API Security Lab',
        slug: 'api-sec-lab',
        description: 'Workshop',
        agenda: [],
        outcomes: [],
        prerequisites: [],
        trainerIds: [],
        coordinatorIds: [],
        imageFile: '',
        mode: 'online',
        venue: '',
        timezone: 'Asia/Kolkata',
        capacity: 50,
        reservedCount: 1,
        availableSeats: 49,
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
      },
    ]);
    vi.mocked(staffSessionsService.list).mockResolvedValue([
      {
        id: 'sess-1',
        workshopId: 'ws-1',
        title: 'Session 1',
        description: '',
        trainerId: null,
        startTime: new Date().toISOString(),
        endTime: new Date(Date.now() + 3600_000).toISOString(),
        checkInOpenAt: new Date().toISOString(),
        checkInCloseAt: new Date(Date.now() + 3600_000).toISOString(),
        status: 'Finalized',
        finalizedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);
    vi.mocked(staffAttendanceService.getSessionRoster).mockResolvedValue({
      session: {
        id: 'sess-1',
        workshopId: 'ws-1',
        title: 'Session 1',
        description: '',
        trainerId: null,
        startTime: new Date().toISOString(),
        endTime: new Date(Date.now() + 3600_000).toISOString(),
        checkInOpenAt: new Date().toISOString(),
        checkInCloseAt: new Date(Date.now() + 3600_000).toISOString(),
        status: 'Finalized',
        finalizedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      roster: [
        {
          registrationId: 'reg-1',
          registrationRef: 'REG-001',
          student: { id: 's-1', name: 'Alice', email: 'alice@test.local' },
          status: 'Absent',
          attendanceId: 'att-1',
          method: 'manual',
          markedAt: new Date().toISOString(),
        },
      ],
    });

    render(
      <MemoryRouter>
        <ToastProvider>
          <CoordinatorAttendanceCorrectionsPage />
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Previous Attendance Status/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /apply audited correction/i }));
    expect(await screen.findByText(/correction reason is mandatory/i)).toBeInTheDocument();
    expect(staffAttendanceService.correct).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText(/new attendance status/i), 'Present');
    await user.type(screen.getByLabelText(/correction reason/i), 'Verified signed sheet');
    await user.click(screen.getByRole('button', { name: /apply audited correction/i }));

    await waitFor(() => {
      expect(staffAttendanceService.correct).toHaveBeenCalledWith(
        'att-1',
        'Present',
        'Verified signed sheet'
      );
    });
  });
});
