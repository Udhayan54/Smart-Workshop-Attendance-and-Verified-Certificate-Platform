import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Compass,
  ExternalLink,
  Mail,
  MapPin,
  Search,
  Ticket,
  Video,
  XCircle,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { getErrorMessage } from '@/services/apiClient';
import { registrationsService } from '@/services/endpoints';
import { Registration } from '@/types/api';
import {
  canStudentCancelRegistration,
  formatDate,
  formatDateTime,
  formatModeLabel,
  getSafeMeetingLink,
  getWorkshopIdFromRef,
  getWorkshopSummary,
} from '@/utils/format';
import { CancelRegistrationFormValues, cancelRegistrationSchema } from '@/validations/schemas';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Modal } from '@/components/common/Modal';
import { FormField } from '@/components/forms/FormField';
import { QrTicketModal } from '@/components/student/QrTicketModal';

type FilterTab = 'All' | 'Confirmed' | 'Cancelled';

export function MyRegistrationsPage() {
  const toast = useToast();
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<FilterTab>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [ticketReg, setTicketReg] = useState<Registration | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Registration | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CancelRegistrationFormValues>({
    resolver: zodResolver(cancelRegistrationSchema),
    defaultValues: { reason: '' },
  });

  const loadRegistrations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await registrationsService.listMy();
      setRegistrations(list);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load your registrations.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRegistrations();
  }, [loadRegistrations]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return registrations.filter((reg) => {
      if (statusFilter !== 'All' && reg.status !== statusFilter) return false;
      if (!q) return true;
      const w = getWorkshopSummary(reg.workshopId);
      return (
        reg.registrationRef.toLowerCase().includes(q) ||
        (w?.title || '').toLowerCase().includes(q)
      );
    });
  }, [registrations, statusFilter, searchQuery]);

  const openCancelModal = (reg: Registration) => {
    setCancelTarget(reg);
    setCancelError(null);
    reset({ reason: '' });
  };

  const handleConfirmCancel = async (values: CancelRegistrationFormValues) => {
    if (!cancelTarget) return;
    setCancelError(null);
    try {
      const updated = await registrationsService.cancel(cancelTarget.id, values.reason);
      setRegistrations((prev) =>
        prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r))
      );
      toast.success('Registration cancelled and seat released.');
      setCancelTarget(null);
      reset();
    } catch (err) {
      setCancelError(getErrorMessage(err, 'Unable to cancel registration.'));
    }
  };

  const handleResendEmail = async (reg: Registration) => {
    setResendingId(reg.id);
    try {
      const res = await registrationsService.resendEmail(reg.id);
      setRegistrations((prev) =>
        prev.map((r) =>
          r.id === reg.id
            ? {
                ...r,
                emailStatus: res.emailStatus,
                emailAttempts: res.emailAttempts,
                emailLastError: res.emailLastError,
              }
            : r
        )
      );
      if (res.emailStatus === 'sent') {
        toast.success('Ticket email sent successfully.');
      } else {
        toast.info(res.emailLastError || `Email status: ${res.emailStatus}`);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not resend ticket email.'));
    } finally {
      setResendingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Registrations"
        description="View your confirmed and cancelled registrations, access official QR tickets, and manage cancellations."
        actions={
          <Link to="/workshops" className="btn-primary">
            <Compass className="h-4 w-4" />
            Explore Workshops
          </Link>
        }
      />

      {/* Filters */}
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Registration status filter">
          {(['All', 'Confirmed', 'Cancelled'] as FilterTab[]).map((tab) => {
            const count =
              tab === 'All'
                ? registrations.length
                : registrations.filter((r) => r.status === tab).length;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab}
                onClick={() => setStatusFilter(tab)}
                className={`rounded-xl px-3 py-1.5 text-sm font-medium transition-colors ${
                  statusFilter === tab
                    ? 'bg-teal-deep text-white'
                    : 'bg-cream-light text-teal-dark hover:bg-cream'
                }`}
              >
                {tab} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search workshop or ref..."
            aria-label="Search registrations"
            className="input-field py-2 pl-9"
          />
        </div>
      </div>

      {loading ? (
        <PageLoader label="Loading your registrations..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadRegistrations} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Ticket className="h-6 w-6" />}
          title={registrations.length === 0 ? 'No registrations yet' : 'No matching registrations'}
          description={
            registrations.length === 0
              ? 'Explore published workshops to reserve your seat and get your QR check-in ticket.'
              : 'Try changing the status tab or search term.'
          }
          action={
            registrations.length === 0 ? (
              <Link to="/workshops" className="btn-primary">
                Browse Workshops
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((reg) => {
            const workshop = getWorkshopSummary(reg.workshopId);
            const workshopId = getWorkshopIdFromRef(reg.workshopId);
            const canCancel = canStudentCancelRegistration(reg);
            // Defensive guard: never expose meeting link on cancelled registrations/workshops.
            const safeMeetingLink = getSafeMeetingLink(reg);

            return (
              <article key={reg.id} className="card p-5 sm:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={reg.status} />
                      {workshop?.status && workshop.status !== 'Published' && (
                        <StatusBadge status={workshop.status} />
                      )}
                      {workshop?.mode && (
                        <StatusBadge status={workshop.mode} label={formatModeLabel(workshop.mode)} />
                      )}
                      <StatusBadge status={reg.emailStatus} />
                    </div>

                    <h2 className="text-lg font-semibold text-slate-900">
                      {workshop?.slug ? (
                        <Link
                          to={`/workshops/${workshop.slug}`}
                          className="hover:text-brand-700"
                        >
                          {workshop.title}
                        </Link>
                      ) : (
                        workshop?.title || 'Workshop'
                      )}
                    </h2>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="font-mono font-medium text-slate-700">
                        Ref: {reg.registrationRef}
                      </span>
                      <span>Registered {formatDate(reg.createdAt)}</span>
                      {workshop?.venue && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {workshop.venue}
                        </span>
                      )}
                      {workshop?.cancellationCutoffAt && reg.status === 'Confirmed' && (
                        <span>
                          Cancel cutoff: {formatDateTime(workshop.cancellationCutoffAt, workshop.timezone)}
                        </span>
                      )}
                    </div>

                    {safeMeetingLink && (
                      <a
                        href={safeMeetingLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100"
                      >
                        <Video className="h-3.5 w-3.5" />
                        Join Online Meeting
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}

                    {reg.status === 'Cancelled' && (
                      <p className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">
                        Cancelled{reg.cancelledAt ? ` on ${formatDate(reg.cancelledAt)}` : ''}
                        {reg.cancelReason ? ` · Reason: ${reg.cancelReason}` : ''}
                      </p>
                    )}

                    {reg.status === 'Confirmed' && reg.emailStatus !== 'sent' && reg.emailLastError && (
                      <p className="text-xs text-amber-700">
                        Ticket email note: {reg.emailLastError} ({reg.emailAttempts}/3 attempts)
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2 lg:flex-col lg:items-stretch">
                    <button
                      type="button"
                      onClick={() => setTicketReg(reg)}
                      className="btn-primary py-2"
                    >
                      <Ticket className="h-4 w-4" />
                      View QR Ticket
                    </button>

                    {reg.status === 'Confirmed' && (
                      <>
                        <Link
                          to={`/attendance?workshopId=${encodeURIComponent(workshopId)}`}
                          className="btn-secondary py-2"
                        >
                          View Attendance
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleResendEmail(reg)}
                          disabled={resendingId === reg.id || reg.emailAttempts >= 3}
                          className="btn-secondary py-2"
                        >
                          <Mail className="h-4 w-4" />
                          {reg.emailAttempts >= 3
                            ? 'Email Limit (3/3)'
                            : resendingId === reg.id
                            ? 'Sending...'
                            : 'Resend Ticket'}
                        </button>
                        {canCancel ? (
                          <button
                            type="button"
                            onClick={() => openCancelModal(reg)}
                            className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50"
                          >
                            <XCircle className="h-4 w-4" />
                            Cancel
                          </button>
                        ) : (
                          <p className="max-w-[200px] text-center text-[11px] text-slate-500">
                            Cancellation cutoff passed or workshop ended. Contact Support if
                            needed.
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => !isSubmitting && setCancelTarget(null)}
        title="Cancel Registration"
        description="Your registration will be marked Cancelled (never deleted) and your seat will be released."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmit(handleConfirmCancel)} className="space-y-4">
          <div className="rounded-lg bg-slate-50 p-3.5 text-sm">
            <p className="font-semibold text-slate-900">
              {cancelTarget ? getWorkshopSummary(cancelTarget.workshopId)?.title || 'Workshop' : ''}
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-500">
              Ref: {cancelTarget?.registrationRef}
            </p>
          </div>

          <FormField
            id="cancel-reason"
            label="Cancellation Reason"
            required
            error={errors.reason?.message}
          >
            <textarea
              id="cancel-reason"
              rows={3}
              placeholder="Briefly explain why you are cancelling..."
              className="input-field resize-y"
              {...register('reason')}
            />
          </FormField>

          {cancelError && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {cancelError}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              disabled={isSubmitting}
              className="btn-secondary"
            >
              Keep Registration
            </button>
            <button type="submit" disabled={isSubmitting} className="btn-danger">
              {isSubmitting ? 'Cancelling...' : 'Confirm Cancellation'}
            </button>
          </div>
        </form>
      </Modal>

      <QrTicketModal
        registrationId={ticketReg?.id ?? null}
        open={Boolean(ticketReg)}
        onClose={() => setTicketReg(null)}
        emailAttempts={ticketReg?.emailAttempts ?? 0}
        onEmailResent={loadRegistrations}
      />
    </div>
  );
}
