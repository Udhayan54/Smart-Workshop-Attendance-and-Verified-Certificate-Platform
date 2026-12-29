import { cn } from '@/utils/format';

type BadgeTone = 'blue' | 'green' | 'amber' | 'red' | 'slate';

const TONE_CLASSES: Record<BadgeTone, string> = {
  blue: 'bg-teal-tint text-teal-deep ring-teal-deep/20',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-accent-soft text-accent-hover ring-accent-border',
  red: 'bg-red-50 text-red-700 ring-red-200',
  slate: 'bg-cream-light text-teal-dark ring-surface-gray',
};

const STATUS_MAP: Record<string, { tone: BadgeTone; label?: string }> = {
  // Workshop statuses
  Published: { tone: 'green', label: 'Published' },
  Draft: { tone: 'slate', label: 'Draft' },
  Completed: { tone: 'blue', label: 'Completed' },
  Cancelled: { tone: 'red', label: 'Cancelled' },
  Archived: { tone: 'slate', label: 'Archived' },
  Open: { tone: 'green', label: 'Open' },
  Full: { tone: 'red', label: 'Full' },
  'Opens Soon': { tone: 'amber', label: 'Opens Soon' },
  'Registration Closed': { tone: 'slate', label: 'Closed' },

  // Session statuses
  Scheduled: { tone: 'blue', label: 'Scheduled' },
  Ongoing: { tone: 'amber', label: 'Ongoing' },
  Finalized: { tone: 'slate', label: 'Finalized' },

  // Registration statuses
  Confirmed: { tone: 'green', label: 'Confirmed' },

  // Attendance statuses
  Present: { tone: 'green', label: 'Present' },
  Absent: { tone: 'red', label: 'Absent' },
  Late: { tone: 'amber', label: 'Late' },
  Excused: { tone: 'amber', label: 'Excused' },
  'Not marked': { tone: 'slate', label: 'Not Marked' },
  Verified: { tone: 'green', label: 'Verified' },
  'Pending Review': { tone: 'amber', label: 'Pending Review' },
  'Not Submitted': { tone: 'slate', label: 'Not Submitted' },
  Assigned: { tone: 'blue', label: 'Assigned' },

  // Eligibility labels
  Eligible: { tone: 'green', label: 'Eligible' },
  'Not Eligible': { tone: 'red', label: 'Not Eligible' },
  'Attendance Pending': { tone: 'amber', label: 'Attendance Pending' },
  'Awaiting Certificate Approval': { tone: 'amber', label: 'Awaiting Approval' },
  'Certificate Approved': { tone: 'green', label: 'Certificate Approved' },

  // Certificate statuses
  PendingApproval: { tone: 'amber', label: 'Awaiting Approval' },
  Issued: { tone: 'green', label: 'Approved & Issued' },
  Failed: { tone: 'red', label: 'Generation Failed' },
  Revoked: { tone: 'red', label: 'Revoked' },
  Valid: { tone: 'green', label: 'Valid' },
  'Not found': { tone: 'slate', label: 'Not Found' },

  // Email statuses
  sent: { tone: 'green', label: 'Email Sent' },
  pending: { tone: 'amber', label: 'Email Pending' },
  failed: { tone: 'red', label: 'Email Failed' },

  // Ticket statuses
  InProgress: { tone: 'blue', label: 'In Progress' },
  Resolved: { tone: 'green', label: 'Resolved' },
  Reopened: { tone: 'amber', label: 'Reopened' },

  // Modes
  online: { tone: 'blue', label: 'Online' },
  offline: { tone: 'slate', label: 'In-Person' },
  hybrid: { tone: 'amber', label: 'Hybrid' },
};

export interface StatusBadgeProps {
  status: string;
  label?: string;
  tone?: BadgeTone;
  className?: string;
}

export function StatusBadge({ status, label, tone, className }: StatusBadgeProps) {
  const mapped = STATUS_MAP[status];
  const resolvedTone = tone ?? mapped?.tone ?? 'slate';
  const resolvedLabel = label ?? mapped?.label ?? status;

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap',
        TONE_CLASSES[resolvedTone],
        className
      )}
    >
      {resolvedLabel}
    </span>
  );
}
