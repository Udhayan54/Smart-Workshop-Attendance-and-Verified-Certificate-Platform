import { useEffect, useState } from 'react';
import { ExternalLink, Mail, MapPin, Printer, Video } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { getErrorMessage } from '@/services/apiClient';
import { registrationsService } from '@/services/endpoints';
import { TicketDetail } from '@/types/api';
import { formatModeLabel } from '@/utils/format';
import { Modal } from '@/components/common/Modal';
import { PageLoader } from '@/components/common/LoadingState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';

export interface QrTicketModalProps {
  registrationId: string | null;
  open: boolean;
  onClose: () => void;
  emailAttempts?: number;
  onEmailResent?: () => void;
}

export function QrTicketModal({
  registrationId,
  open,
  onClose,
  emailAttempts = 0,
  onEmailResent,
}: QrTicketModalProps) {
  const { user } = useAuth();
  const toast = useToast();
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!open || !registrationId) {
      setTicket(null);
      setError(null);
      return;
    }
    let active = true;
    setLoading(true);
    setTicket(null);
    setError(null);
    registrationsService
      .getTicket(registrationId)
      .then((data) => {
        if (active) setTicket(data);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, 'Could not load your QR ticket.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, registrationId]);

  const handleResend = async () => {
    if (!registrationId) return;
    setResending(true);
    try {
      const result = await registrationsService.resendEmail(registrationId);
      setTicket((prev) => (prev ? { ...prev, emailStatus: result.emailStatus } : prev));
      if (result.emailStatus === 'sent') {
        toast.success('Ticket email sent successfully.');
      } else {
        toast.info(result.emailLastError || `Email status: ${result.emailStatus}`);
      }
      onEmailResent?.();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not resend ticket email.'));
    } finally {
      setResending(false);
    }
  };

  const canShowMeetingLink =
    ticket &&
    ticket.status === 'Confirmed' &&
    ticket.workshop.onlineMeetingLink &&
    /^https?:\/\//i.test(ticket.workshop.onlineMeetingLink);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Workshop QR Ticket"
      description="Present this official QR ticket at session check-in."
      maxWidthClass="max-w-md"
    >
      {loading ? (
        <PageLoader label="Loading your ticket..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : ticket ? (
        <div className="space-y-5">
          <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
            <img
              src={ticket.qrDataUrl}
              alt={`QR ticket for ${ticket.workshop.title}`}
              className="h-48 w-48 rounded-lg border border-slate-200 bg-white p-2 shadow-sm"
            />
            <p className="mt-3 font-mono text-xs font-semibold text-slate-600">
              {ticket.registrationRef}
            </p>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              <StatusBadge status={ticket.status} />
              <StatusBadge status={ticket.emailStatus} />
            </div>
          </div>

          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm">
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-slate-500">Student</dt>
              <dd className="text-right font-medium text-slate-900">{user?.name || 'Student'}</dd>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-slate-500">Workshop</dt>
              <dd className="text-right font-medium text-slate-900">{ticket.workshop.title}</dd>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-slate-500">Mode</dt>
              <dd className="text-right font-medium text-slate-900">
                {formatModeLabel(ticket.workshop.mode)}
              </dd>
            </div>
            {ticket.workshop.venue && (
              <div className="flex justify-between gap-4 px-4 py-3">
                <dt className="flex items-center gap-1 text-slate-500">
                  <MapPin className="h-3.5 w-3.5" />
                  Venue
                </dt>
                <dd className="text-right font-medium text-slate-900">{ticket.workshop.venue}</dd>
              </div>
            )}
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-slate-500">Ticket Token</dt>
              <dd className="break-all text-right font-mono text-xs text-slate-700">
                {ticket.ticketToken}
              </dd>
            </div>
          </dl>

          {canShowMeetingLink && (
            <div className="rounded-xl border border-brand-200 bg-brand-50 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-800">
                <Video className="h-3.5 w-3.5" />
                Online Meeting Link
              </p>
              <a
                href={ticket.workshop.onlineMeetingLink}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1.5 inline-flex items-center gap-1.5 break-all text-sm font-semibold text-brand-700 hover:underline"
              >
                Join Online Session
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            </div>
          )}

          {ticket.status === 'Cancelled' && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              This registration has been cancelled and this ticket cannot be used for check-in.
            </p>
          )}

          <div className="no-print flex flex-wrap gap-2">
            <button type="button" onClick={() => window.print()} className="btn-secondary flex-1">
              <Printer className="h-4 w-4" />
              Print
            </button>
            {ticket.status === 'Confirmed' && (
              <button
                type="button"
                onClick={handleResend}
                disabled={resending || emailAttempts >= 3}
                className="btn-primary flex-1"
              >
                <Mail className="h-4 w-4" />
                {emailAttempts >= 3
                  ? 'Retry Limit Reached'
                  : resending
                  ? 'Sending...'
                  : 'Resend Email'}
              </button>
            )}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
