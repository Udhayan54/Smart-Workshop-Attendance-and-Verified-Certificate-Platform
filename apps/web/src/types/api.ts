export type UserRole = 'Student' | 'Trainer' | 'Coordinator' | 'Administrator';
export type UserStatus = 'active' | 'inactive' | 'suspended';

export interface User {
  id: string;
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

export interface ApiMeta {
  page?: number;
  limit?: number;
  total?: number;
  [key: string]: unknown;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
  meta?: ApiMeta;
}

export interface ApiErrorDetail {
  path: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type WorkshopMode = 'offline' | 'online' | 'hybrid';
export type WorkshopStatus = 'Draft' | 'Published' | 'Completed' | 'Cancelled' | 'Archived';

export interface PublicTrainer {
  id?: string;
  _id?: string;
  name: string;
  institution?: string;
  department?: string;
}

export interface CategoryRef {
  id?: string;
  _id?: string;
  name: string;
  slug: string;
}

export interface Workshop {
  id: string;
  categoryId: CategoryRef | string;
  title: string;
  slug: string;
  description: string;
  agenda: string[];
  outcomes: string[];
  prerequisites: string[];
  trainerIds: Array<PublicTrainer | string>;
  imageFile: string;
  mode: WorkshopMode;
  venue: string;
  timezone: string;
  capacity: number;
  reservedCount: number;
  availableSeats: number;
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

export type SessionStatus = 'Scheduled' | 'Ongoing' | 'Finalized' | 'Cancelled';

export interface Session {
  id: string;
  workshopId: string;
  title: string;
  description: string;
  trainerId: string | null;
  startTime: string;
  endTime: string;
  checkInOpenAt: string;
  checkInCloseAt: string;
  status: SessionStatus;
  finalizedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type RegistrationStatus = 'Confirmed' | 'Cancelled';
export type EmailStatus = 'pending' | 'sent' | 'failed';

export interface RegistrationWorkshopSummary {
  id?: string;
  _id?: string;
  title: string;
  slug: string;
  mode: WorkshopMode;
  venue: string;
  onlineMeetingLink?: string;
  timezone: string;
  status: WorkshopStatus;
  cancellationCutoffAt: string | null;
}

export interface Registration {
  id: string;
  workshopId: RegistrationWorkshopSummary | string;
  studentId: string;
  registrationRef: string;
  ticketToken: string;
  status: RegistrationStatus;
  seatReleased: boolean;
  cancelledAt: string | null;
  cancelReason: string;
  emailStatus: EmailStatus;
  emailAttempts: number;
  emailLastError: string;
  emailSentAt: string | null;
  certificateConsent: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TicketDetail {
  registrationId: string;
  registrationRef: string;
  ticketToken: string;
  status: RegistrationStatus;
  emailStatus: EmailStatus;
  qrDataUrl: string;
  workshop: {
    id: string;
    title: string;
    mode: WorkshopMode;
    venue: string;
    onlineMeetingLink: string;
    timezone: string;
  };
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Excused';
export type AttendanceMethod = 'qr' | 'manual' | 'finalization';

export interface AttendanceSessionRef {
  id?: string;
  _id?: string;
  title: string;
  startTime: string;
  endTime: string;
  status: SessionStatus;
}

export interface AttendanceRecord {
  id: string;
  workshopId: string;
  sessionId: AttendanceSessionRef | string;
  registrationId: string;
  studentId: string;
  status: AttendanceStatus;
  method: AttendanceMethod;
  markedAt: string;
  correctedReason: string;
  correctedAt: string | null;
}

export interface EligibilitySummary {
  totalSessions: number;
  presentSessions: number;
  excusedSessions: number;
  absentSessions: number;
  attendancePercentage: number;
  requiredPercentage: number;
  isEligible: boolean;
}

export interface MyAttendanceResponse {
  eligibility: EligibilitySummary;
  records: AttendanceRecord[];
}

export type CertificateStatus = 'PendingApproval' | 'Issued' | 'Failed' | 'Revoked';

export interface CertificateWorkshopRef {
  id?: string;
  _id?: string;
  title: string;
  slug: string;
  status: WorkshopStatus;
}

export interface Certificate {
  id: string;
  certificateId: string;
  verificationToken: string;
  workshopId: CertificateWorkshopRef | string;
  registrationId: string;
  studentId: string;
  studentNameSnapshot: string;
  workshopTitleSnapshot: string;
  attendancePercentageSnapshot: number;
  consentToDisplayName: boolean;
  status: CertificateStatus;
  pdfFile: string;
  issuedAt: string | null;
  revokedAt: string | null;
  revokeReason: string;
  generationAttempts: number;
  lastError: string;
  createdAt: string;
  updatedAt: string;
}

export type VerificationStatus = 'Valid' | 'Revoked' | 'Not found';

export interface CertificateVerificationResult {
  status: VerificationStatus;
  certificate: {
    certificateId: string;
    participantName: string;
    workshopTitle: string;
    workshopDescription?: string;
    registrationRef?: string;
    completedAt?: string | null;
    totalSessions?: number;
    attendancePercentage?: number;
    issuedAt: string | null;
    revokedAt?: string | null;
    revokeReason?: string;
  } | null;
}

export type NotificationType =
  | 'registration_confirmed'
  | 'schedule_or_venue_change'
  | 'workshop_reminder'
  | 'workshop_cancelled'
  | 'certificate_issued'
  | 'certificate_revoked'
  | 'support_reply';

export interface NotificationItem {
  id: string;
  userId: string;
  eventKey: string;
  type: NotificationType;
  title: string;
  message: string;
  metadata: Record<string, unknown>;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TicketType = 'contact' | 'support';
export type TicketStatus = 'Open' | 'InProgress' | 'Resolved' | 'Reopened';

export interface TicketReply {
  _id?: string;
  authorId: string | null;
  authorName: string;
  authorRole: string;
  message: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  reference: string;
  type: TicketType;
  userId: string | null;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: TicketStatus;
  assignedTo: string | null;
  replies: TicketReply[];
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CmsContent {
  id: string;
  key: string;
  title: string;
  body: string;
  isPublished: boolean;
  updatedAt: string;
}

// ---------- Trainer & Coordinator Portal Types ----------
export interface StaffUserRef {
  id?: string;
  _id?: string;
  name: string;
  email: string;
  role?: UserRole;
  department?: string;
}

export interface StaffWorkshop extends Omit<Workshop, 'trainerIds'> {
  trainerIds: Array<StaffUserRef | string>;
  coordinatorIds: Array<StaffUserRef | string>;
  onlineMeetingLink?: string;
}

export interface StaffRegistration {
  id: string;
  workshopId: { id?: string; _id?: string; title: string; slug: string; status: WorkshopStatus } | string;
  studentId: { id?: string; _id?: string; name: string; email: string; institution?: string; department?: string } | string;
  registrationRef: string;
  status: RegistrationStatus;
  createdAt: string;
}

export interface SessionRosterItem {
  registrationId: string;
  registrationRef: string;
  student: { id?: string; _id?: string; name: string; email: string; institution?: string; department?: string } | null;
  status: AttendanceStatus | 'Not marked';
  attendanceId: string | null;
  method: AttendanceMethod | null;
  markedAt: string | null;
  markedBy?: StaffUserRef | string | null;
  correctedReason?: string;
  correctedAt?: string | null;
}

export type AttendanceVerificationStatus = 'Verified' | 'Pending Review' | 'Not Submitted';

export interface AttendanceHistoryItem {
  sessionId: string;
  sessionTitle: string;
  sessionStatus: SessionStatus;
  startTime: string;
  endTime: string;
  finalizedAt: string | null;
  workshopId: string;
  workshopTitle: string;
  workshopStatus: WorkshopStatus | string;
  venue: string;
  trainer: StaffUserRef | string | null;
  totalStudents: number;
  markedCount: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  lastSubmittedAt: string | null;
  verificationStatus: AttendanceVerificationStatus;
}

export interface WorkshopEligibilityStudent extends EligibilitySummary {
  registrationId: string;
  registrationRef: string;
  student: { id: string; name: string; email: string };
}

export interface CoordinatorDashboardSummary {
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
