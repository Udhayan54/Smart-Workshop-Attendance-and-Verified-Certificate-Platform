export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type UserRole = 'Student' | 'Trainer' | 'Coordinator' | 'Administrator';
export type UserStatus = 'active' | 'inactive' | 'suspended';

export interface PublicUser {
  id: string;
  _id?: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  institution: string;
  department: string;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  _id: string;
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type WorkshopMode = 'offline' | 'online' | 'hybrid';
export type WorkshopStatus = 'Draft' | 'Published' | 'Completed' | 'Cancelled' | 'Archived';

export interface Workshop {
  _id: string;
  categoryId: string | { _id: string; name: string; slug: string };
  title: string;
  slug: string;
  description: string;
  agenda: string[];
  outcomes: string[];
  prerequisites: string[];
  trainerIds: Array<string | { _id: string; name: string; email: string; role: string }>;
  coordinatorIds: Array<string | { _id: string; name: string; email: string; role: string }>;
  imageFile: string;
  mode: WorkshopMode;
  venue: string;
  onlineMeetingLink?: string;
  timezone: string;
  capacity: number;
  reservedCount: number;
  registrationOpenAt: string | null;
  registrationCloseAt: string | null;
  cancellationCutoffAt: string | null;
  eligibilityPercentage: number;
  status: WorkshopStatus;
  publishedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SessionStatus = 'Scheduled' | 'Ongoing' | 'Completed' | 'Finalized' | 'Cancelled';

export interface WorkshopSession {
  _id: string;
  workshopId: string;
  title: string;
  description: string;
  trainerId: string | null;
  startTime: string;
  endTime: string;
  checkInOpenAt: string;
  checkInCloseAt: string;
  status: SessionStatus;
  finalizedAt?: string | null;
  createdAt: string;
}

export interface Registration {
  _id: string;
  workshopId: string | { _id: string; title: string; slug?: string; status?: WorkshopStatus };
  studentId:
  | string
  | {
    _id: string;
    name: string;
    email: string;
    phone?: string;
    institution?: string;
    department?: string;
  };
  registrationRef: string;
  ticketToken: string;
  status: 'Confirmed' | 'Cancelled';
  seatReleased: boolean;
  emailStatus: 'pending' | 'sent' | 'failed';
  emailAttempts: number;
  emailLastError?: string;
  certificateConsent: boolean;
  cancelReason?: string;
  cancelledAt?: string | null;
  createdAt: string;
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Excused';

export interface AttendanceRosterItem {
  registrationId: string;
  registrationRef: string;
  student: {
    _id: string;
    name: string;
    email: string;
    institution?: string;
    department?: string;
  };
  status: AttendanceStatus | 'Not marked';
  attendanceId: string | null;
  method: 'qr' | 'manual' | 'finalization' | null;
  markedAt: string | null;
}

export interface AttendanceReportItem {
  _id: string;
  workshopId: string | { _id: string; title: string };
  sessionId: string | { _id: string; title: string; startTime?: string };
  studentId: string | { _id: string; name: string; email: string };
  registrationId: string;
  status: AttendanceStatus;
  method: 'qr' | 'manual' | 'finalization';
  markedAt: string;
  correctedReason?: string;
}

export interface EligibilityStudent {
  registrationId: string;
  registrationRef?: string;
  student: {
    id: string;
    name: string;
    email: string;
  };
  totalSessions: number;
  presentSessions: number;
  excusedSessions: number;
  absentSessions: number;
  attendancePercentage: number;
  requiredPercentage: number;
  isEligible: boolean;
  certificate?: {
    id: string;
    certificateId: string;
    status: string;
  } | null;
}

export type CertificateStatus = 'PendingApproval' | 'Issued' | 'Failed' | 'Revoked';

export interface Certificate {
  _id: string;
  certificateId: string;
  workshopId: string | { _id: string; title: string; slug?: string };
  registrationId: string;
  studentId: string;
  studentNameSnapshot: string;
  workshopTitleSnapshot: string;
  attendancePercentageSnapshot: number;
  consentToDisplayName: boolean;
  status: CertificateStatus;
  issuedAt: string | null;
  revokedAt: string | null;
  revokeReason: string;
  lastError: string;
  generationAttempts: number;
  createdAt: string;
}

export interface DashboardSummary {
  totalWorkshops: number;
  workshopsByStatus: Record<string, number>;
  totalStudents: number;
  confirmedRegistrations: number;
  cancelledRegistrations: number;
  presentAttendanceRecords: number;
  issuedCertificates: number;
  revokedCertificates: number;
  openTickets: number;
}
