import {
  ApiMeta,
  ApiSuccessResponse,
  AttendanceHistoryItem,
  AttendanceRecord,
  AttendanceStatus,
  AttendanceVerificationStatus,
  Category,
  Certificate,
  CertificateVerificationResult,
  CmsContent,
  CoordinatorDashboardSummary,
  EmailStatus,
  MyAttendanceResponse,
  NotificationItem,
  Registration,
  Session,
  SessionRosterItem,
  StaffRegistration,
  StaffWorkshop,
  SupportTicket,
  TicketDetail,
  User,
  Workshop,
  WorkshopEligibilityStudent,
} from '@/types/api';
import { apiClient, refreshCsrfToken, setCsrfToken } from './apiClient';

// ---------- Auth ----------
export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  phone?: string;
  institution?: string;
  department?: string;
}

export interface LoginResponseData {
  user: User;
  csrfToken: string;
  expiresAt: string;
}

export const authService = {
  async register(payload: RegisterPayload): Promise<User> {
    const res = await apiClient.post<ApiSuccessResponse<{ user: User }>>('/auth/register', payload);
    return res.data.data.user;
  },

  async login(email: string, password: string): Promise<LoginResponseData> {
    const res = await apiClient.post<ApiSuccessResponse<LoginResponseData>>('/auth/login', {
      email,
      password,
    });
    setCsrfToken(res.data.data.csrfToken);
    return res.data.data;
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      setCsrfToken(null);
    }
  },

  async me(): Promise<User> {
    const res = await apiClient.get<ApiSuccessResponse<{ user: User }>>('/auth/me');
    return res.data.data.user;
  },

  refreshCsrf: refreshCsrfToken,

  async forgotPassword(email: string): Promise<string> {
    const res = await apiClient.post<ApiSuccessResponse<null>>('/auth/forgot-password', { email });
    return res.data.message;
  },

  async resetPassword(token: string, newPassword: string): Promise<string> {
    const res = await apiClient.post<ApiSuccessResponse<null>>('/auth/reset-password', {
      token,
      newPassword,
    });
    setCsrfToken(null);
    return res.data.message;
  },
};

// ---------- Users ----------
export interface UpdateProfilePayload {
  name?: string;
  phone?: string;
  institution?: string;
  department?: string;
}

export const usersService = {
  async getMe(): Promise<User> {
    const res = await apiClient.get<ApiSuccessResponse<{ user: User }>>('/users/me');
    return res.data.data.user;
  },

  async updateMe(payload: UpdateProfilePayload): Promise<User> {
    const res = await apiClient.patch<ApiSuccessResponse<{ user: User }>>('/users/me', payload);
    return res.data.data.user;
  },
};

// ---------- Categories ----------
export const categoriesService = {
  async listPublic(): Promise<Category[]> {
    const res = await apiClient.get<ApiSuccessResponse<{ categories: Category[] }>>('/categories');
    return res.data.data.categories;
  },
};

// ---------- Workshops (Public endpoints only — Member 2) ----------
export interface ListPublicWorkshopsParams {
  search?: string;
  categoryId?: string;
  page?: number;
  limit?: number;
}

export interface ListPublicWorkshopsResult {
  workshops: Workshop[];
  meta: Required<Pick<ApiMeta, 'page' | 'limit' | 'total'>>;
}

export const workshopsService = {
  async listPublic(params: ListPublicWorkshopsParams = {}): Promise<ListPublicWorkshopsResult> {
    const cleanParams: Record<string, string | number> = {};
    if (params.search?.trim()) cleanParams.search = params.search.trim();
    if (params.categoryId?.trim()) cleanParams.categoryId = params.categoryId.trim();
    if (params.page) cleanParams.page = params.page;
    if (params.limit) cleanParams.limit = params.limit;

    const res = await apiClient.get<ApiSuccessResponse<{ workshops: Workshop[] }>>(
      '/workshops/public',
      { params: cleanParams }
    );
    const meta = res.data.meta;
    return {
      workshops: res.data.data.workshops,
      meta: {
        page: Number(meta?.page ?? params.page ?? 1),
        limit: Number(meta?.limit ?? params.limit ?? 12),
        total: Number(meta?.total ?? res.data.data.workshops.length),
      },
    };
  },

  async getPublicDetail(idOrSlug: string): Promise<{ workshop: Workshop; sessions: Session[] }> {
    const res = await apiClient.get<ApiSuccessResponse<{ workshop: Workshop; sessions: Session[] }>>(
      `/workshops/public/${encodeURIComponent(idOrSlug)}`
    );
    return res.data.data;
  },
};

// ---------- Registrations ----------
export interface ResendEmailResult {
  emailStatus: EmailStatus;
  emailAttempts: number;
  emailLastError: string;
}

export const registrationsService = {
  async create(workshopId: string, certificateConsent = false): Promise<Registration> {
    const res = await apiClient.post<ApiSuccessResponse<{ registration: Registration }>>(
      '/registrations',
      { workshopId, certificateConsent }
    );
    return res.data.data.registration;
  },

  async listMy(): Promise<Registration[]> {
    const res = await apiClient.get<ApiSuccessResponse<{ registrations: Registration[] }>>(
      '/registrations/my'
    );
    return res.data.data.registrations;
  },

  async getTicket(registrationId: string): Promise<TicketDetail> {
    const res = await apiClient.get<ApiSuccessResponse<{ ticket: TicketDetail }>>(
      `/registrations/${encodeURIComponent(registrationId)}/ticket`
    );
    return res.data.data.ticket;
  },

  async cancel(registrationId: string, reason: string): Promise<Registration> {
    const res = await apiClient.post<ApiSuccessResponse<{ registration: Registration }>>(
      `/registrations/${encodeURIComponent(registrationId)}/cancel`,
      { reason }
    );
    return res.data.data.registration;
  },

  async resendEmail(registrationId: string): Promise<ResendEmailResult> {
    const res = await apiClient.post<ApiSuccessResponse<ResendEmailResult>>(
      `/registrations/${encodeURIComponent(registrationId)}/resend-email`
    );
    return res.data.data;
  },
};

// ---------- Attendance ----------
export const attendanceService = {
  async getMyForWorkshop(workshopId: string): Promise<MyAttendanceResponse> {
    const res = await apiClient.get<ApiSuccessResponse<MyAttendanceResponse>>(
      `/attendance/my/${encodeURIComponent(workshopId)}`
    );
    return res.data.data;
  },
};

// ---------- Certificates ----------
export const certificatesService = {
  async verifyPublic(certificateId: string): Promise<CertificateVerificationResult> {
    const res = await apiClient.get<ApiSuccessResponse<CertificateVerificationResult>>(
      `/certificates/verify/${encodeURIComponent(certificateId.trim())}`
    );
    return res.data.data;
  },

  async listMy(): Promise<Certificate[]> {
    const res = await apiClient.get<ApiSuccessResponse<{ certificates: Certificate[] }>>(
      '/certificates/my'
    );
    return res.data.data.certificates;
  },

  async downloadPdf(certificateDbId: string, fileName: string): Promise<void> {
    const res = await apiClient.get<Blob>(
      `/certificates/${encodeURIComponent(certificateDbId)}/download`,
      { responseType: 'blob' }
    );
    const blobUrl = URL.createObjectURL(res.data);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  },
};

// ---------- Support, Notifications & Public Content ----------
export interface ContactPayload {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  website?: string;
}

export const supportService = {
  async submitContact(payload: ContactPayload): Promise<{ reference?: string; message: string }> {
    const res = await apiClient.post<
      ApiSuccessResponse<{ id?: string; reference?: string; status?: string; received?: boolean }>
    >('/contact', payload);
    return { reference: res.data.data?.reference, message: res.data.message };
  },

  async createTicket(subject: string, message: string): Promise<SupportTicket> {
    const res = await apiClient.post<ApiSuccessResponse<{ ticket: SupportTicket }>>(
      '/support/tickets',
      { subject, message }
    );
    return res.data.data.ticket;
  },

  async listTickets(): Promise<SupportTicket[]> {
    const res = await apiClient.get<ApiSuccessResponse<{ tickets: SupportTicket[] }>>(
      '/support/tickets'
    );
    return res.data.data.tickets;
  },

  async replyToTicket(ticketId: string, message: string): Promise<SupportTicket> {
    const res = await apiClient.post<ApiSuccessResponse<{ ticket: SupportTicket }>>(
      `/support/tickets/${encodeURIComponent(ticketId)}/reply`,
      { message }
    );
    return res.data.data.ticket;
  },

  async resolveTicket(ticketId: string): Promise<SupportTicket> {
    const res = await apiClient.post<ApiSuccessResponse<{ ticket: SupportTicket }>>(
      `/support/tickets/${encodeURIComponent(ticketId)}/resolve`
    );
    return res.data.data.ticket;
  },

  async reopenTicket(ticketId: string): Promise<SupportTicket> {
    const res = await apiClient.post<ApiSuccessResponse<{ ticket: SupportTicket }>>(
      `/support/tickets/${encodeURIComponent(ticketId)}/reopen`
    );
    return res.data.data.ticket;
  },

  async listNotifications(): Promise<NotificationItem[]> {
    const res = await apiClient.get<ApiSuccessResponse<{ notifications: NotificationItem[] }>>(
      '/support/notifications'
    );
    return res.data.data.notifications;
  },

  async markNotificationRead(notificationId: string): Promise<NotificationItem> {
    const res = await apiClient.patch<ApiSuccessResponse<{ notification: NotificationItem }>>(
      `/support/notifications/${encodeURIComponent(notificationId)}/read`
    );
    return res.data.data.notification;
  },

  async getContent(key: string): Promise<CmsContent> {
    const res = await apiClient.get<ApiSuccessResponse<{ content: CmsContent }>>(
      `/support/content/${encodeURIComponent(key)}`
    );
    return res.data.data.content;
  },
};

// ---------- Staff (Trainer & Coordinator) Portal Services ----------
export const staffWorkshopsService = {
  async list(params: { status?: string; categoryId?: string } = {}): Promise<StaffWorkshop[]> {
    const res = await apiClient.get<ApiSuccessResponse<{ workshops: StaffWorkshop[] }>>(
      '/workshops',
      { params }
    );
    return res.data.data.workshops;
  },

  async getDetail(id: string): Promise<{ workshop: StaffWorkshop; sessions: Session[] }> {
    const res = await apiClient.get<
      ApiSuccessResponse<{ workshop: StaffWorkshop; sessions: Session[] }>
    >(`/workshops/${encodeURIComponent(id)}`);
    return res.data.data;
  },
};

export const staffSessionsService = {
  async list(workshopId?: string): Promise<Session[]> {
    const res = await apiClient.get<ApiSuccessResponse<{ sessions: Session[] }>>('/sessions', {
      params: workshopId ? { workshopId } : undefined,
    });
    return res.data.data.sessions;
  },
};

export const staffRegistrationsService = {
  async listForTrainer(workshopId?: string): Promise<StaffRegistration[]> {
    const [sessions, workshops] = await Promise.all([
      staffSessionsService.list(workshopId),
      staffWorkshopsService.list(),
    ]);
    const wsMap = new Map(workshops.map((w) => [w.id, w]));
    const seenWorkshops = new Set<string>();
    const sampleSessions: Session[] = [];
    for (const s of sessions) {
      if (s.status === 'Cancelled') continue;
      const wid = String(s.workshopId);
      if (!seenWorkshops.has(wid)) {
        seenWorkshops.add(wid);
        sampleSessions.push(s);
      }
    }
    const rosters = await Promise.all(
      sampleSessions.map(async (s) => {
        try {
          return await staffAttendanceService.getSessionRoster(s.id);
        } catch {
          return null;
        }
      })
    );
    const byRegId = new Map<string, StaffRegistration>();
    for (const res of rosters) {
      if (!res) continue;
      const wid = String(res.session.workshopId);
      const ws = wsMap.get(wid);
      for (const item of res.roster) {
        if (!byRegId.has(item.registrationId)) {
          byRegId.set(item.registrationId, {
            id: item.registrationId,
            registrationRef: item.registrationRef,
            status: 'Confirmed',
            workshopId: ws
              ? {
                  id: ws.id,
                  _id: ws.id,
                  title: ws.title,
                  slug: ws.slug,
                  status: ws.status,
                }
              : wid,
            studentId: item.student ?? '',
            createdAt: res.session.startTime,
          });
        }
      }
    }
    return Array.from(byRegId.values());
  },

  async listForCoordinator(workshopId?: string): Promise<StaffRegistration[]> {
    const res = await apiClient.get<ApiSuccessResponse<{ registrations: StaffRegistration[] }>>(
      '/registrations',
      { params: workshopId ? { workshopId } : undefined }
    );
    return res.data.data.registrations;
  },
};

export const staffAttendanceService = {
  async getHistory(workshopId?: string): Promise<AttendanceHistoryItem[]> {
    const [sessions, workshops] = await Promise.all([
      staffSessionsService.list(workshopId),
      staffWorkshopsService.list(),
    ]);
    const wsMap = new Map(workshops.map((w) => [w.id, w]));
    const activeSessions = sessions.filter((s) => s.status !== 'Cancelled');

    const items = await Promise.all(
      activeSessions.map(async (session): Promise<AttendanceHistoryItem> => {
        const ws = wsMap.get(String(session.workshopId));
        let roster: SessionRosterItem[] = [];
        try {
          const res = await staffAttendanceService.getSessionRoster(session.id);
          roster = res.roster;
        } catch {
          roster = [];
        }

        let presentCount = 0;
        let absentCount = 0;
        let excusedCount = 0;
        let markedCount = 0;
        let lastMarkedAt: string | null = null;

        for (const row of roster) {
          if (row.status !== 'Not marked') {
            markedCount += 1;
            if (row.status === 'Present') presentCount += 1;
            else if (row.status === 'Absent') absentCount += 1;
            else if (row.status === 'Excused') excusedCount += 1;
            if (row.markedAt && (!lastMarkedAt || row.markedAt > lastMarkedAt)) {
              lastMarkedAt = row.markedAt;
            }
          }
        }

        const verificationStatus: AttendanceVerificationStatus =
          session.status === 'Finalized'
            ? 'Verified'
            : markedCount > 0
            ? 'Pending Review'
            : 'Not Submitted';

        return {
          sessionId: session.id,
          sessionTitle: session.title,
          sessionStatus: session.status,
          startTime: session.startTime,
          endTime: session.endTime,
          finalizedAt: session.finalizedAt ?? null,
          workshopId: String(session.workshopId),
          workshopTitle: ws?.title ?? 'Workshop',
          workshopStatus: ws?.status ?? '',
          venue: ws?.venue ?? '',
          trainer: session.trainerId ?? null,
          totalStudents: roster.length,
          presentCount,
          absentCount,
          lateCount: 0,
          excusedCount,
          markedCount,
          lastSubmittedAt: lastMarkedAt,
          verificationStatus,
        };
      })
    );

    return items.sort(
      (a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
    );
  },

  async getSessionRoster(
    sessionId: string
  ): Promise<{ session: Session; roster: SessionRosterItem[] }> {
    const res = await apiClient.get<
      ApiSuccessResponse<{ session: Session; roster: SessionRosterItem[] }>
    >(`/attendance/sessions/${encodeURIComponent(sessionId)}/roster`);
    return res.data.data;
  },

  async markBatch(
    sessionId: string,
    entries: Array<{ registrationId: string; status: AttendanceStatus }>
  ): Promise<{ createdCount: number; skippedCount: number }> {
    let createdCount = 0;
    let skippedCount = 0;
    for (const entry of entries) {
      try {
        await apiClient.post('/attendance/manual', {
          sessionId,
          registrationId: entry.registrationId,
          status: entry.status,
        });
        createdCount += 1;
      } catch (err: unknown) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 409) {
          skippedCount += 1;
        } else {
          throw err;
        }
      }
    }
    return { createdCount, skippedCount };
  },

  async correct(
    attendanceId: string,
    status: AttendanceStatus,
    reason: string
  ): Promise<AttendanceRecord> {
    const res = await apiClient.patch<ApiSuccessResponse<{ attendance: AttendanceRecord }>>(
      `/attendance/${encodeURIComponent(attendanceId)}/correct`,
      { status, reason }
    );
    return res.data.data.attendance;
  },

  async finalizeSession(
    sessionId: string
  ): Promise<{ session: Session; autoMarkedAbsentCount: number }> {
    const res = await apiClient.post<
      ApiSuccessResponse<{ session: Session; autoMarkedAbsentCount: number }>
    >(`/attendance/sessions/${encodeURIComponent(sessionId)}/finalize`);
    return res.data.data;
  },

  async getWorkshopEligibility(workshopId: string): Promise<WorkshopEligibilityStudent[]> {
    const res = await apiClient.get<
      ApiSuccessResponse<{ workshopId: string; students: WorkshopEligibilityStudent[] }>
    >(`/attendance/workshops/${encodeURIComponent(workshopId)}/eligibility`);
    return res.data.data.students;
  },
};

export interface StaffAttendanceReportRow {
  id: string;
  workshopId: { id?: string; _id?: string; title: string } | string;
  sessionId: { id?: string; _id?: string; title: string; startTime: string } | string;
  studentId: { id?: string; _id?: string; name: string; email: string } | string;
  status: AttendanceStatus;
  method: string;
  markedAt: string;
  correctedReason?: string;
}

export const reportsService = {
  async getDashboard(): Promise<CoordinatorDashboardSummary> {
    const res = await apiClient.get<ApiSuccessResponse<CoordinatorDashboardSummary>>(
      '/reports/dashboard'
    );
    return res.data.data;
  },

  async getAttendanceReport(params: {
    workshopId?: string;
    from?: string;
    to?: string;
  }): Promise<{ total: number; attendance: StaffAttendanceReportRow[] }> {
    const res = await apiClient.get<
      ApiSuccessResponse<{ total: number; attendance: StaffAttendanceReportRow[] }>
    >('/reports/attendance', { params });
    return res.data.data;
  },

  async downloadAttendanceCsv(params: {
    workshopId?: string;
    from?: string;
    to?: string;
  }): Promise<void> {
    const res = await apiClient.get<Blob>('/reports/attendance', {
      params: { ...params, format: 'csv' },
      responseType: 'blob',
    });
    const blobUrl = URL.createObjectURL(res.data);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = 'attendance-report.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  },
};
