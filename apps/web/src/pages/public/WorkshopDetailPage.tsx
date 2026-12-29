import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Globe,
  MapPin,
  Ticket,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { getErrorMessage } from '@/services/apiClient';
import { registrationsService, workshopsService } from '@/services/endpoints';
import { PublicTrainer, Registration, Session, Workshop } from '@/types/api';
import {
  formatDateTime,
  formatModeLabel,
  getCategoryName,
  getRegistrationWindowState,
  getWorkshopIdFromRef,
  getWorkshopImageUrl,
} from '@/utils/format';
import { Breadcrumb } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Modal } from '@/components/common/Modal';
import { QrTicketModal } from '@/components/student/QrTicketModal';

export function WorkshopDetailPage() {
  const { idOrSlug } = useParams<{ idOrSlug: string }>();
  const { isAuthenticated, isStudent } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [workshop, setWorkshop] = useState<Workshop | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [existingReg, setExistingReg] = useState<Registration | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [certificateConsent, setCertificateConsent] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [ticketModalOpen, setTicketModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!idOrSlug) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await workshopsService.getPublicDetail(idOrSlug);
      setWorkshop(detail.workshop);
      setSessions(detail.sessions);
      setImageError(false);

      if (isAuthenticated && isStudent) {
        try {
          const myRegs = await registrationsService.listMy();
          const match = myRegs.find(
            (r) =>
              r.status === 'Confirmed' && getWorkshopIdFromRef(r.workshopId) === detail.workshop.id
          );
          setExistingReg(match ?? null);
        } catch {
          setExistingReg(null);
        }
      } else {
        setExistingReg(null);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Published workshop not found.'));
    } finally {
      setLoading(false);
    }
  }, [idOrSlug, isAuthenticated, isStudent]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRegisterClick = () => {
    if (!workshop) return;
    if (!isAuthenticated) {
      const next = encodeURIComponent(`/workshops/${workshop.slug || workshop.id}`);
      navigate(`/login?next=${next}`);
      return;
    }
    if (!isStudent) {
      toast.info('Only Student accounts can register for workshops.');
      return;
    }
    setRegisterError(null);
    setCertificateConsent(false);
    setConfirmOpen(true);
  };

  const handleConfirmRegister = async () => {
    if (!workshop) return;
    setRegistering(true);
    setRegisterError(null);
    try {
      const created = await registrationsService.create(workshop.id, certificateConsent);
      setExistingReg(created);
      setConfirmOpen(false);
      toast.success(`Registration confirmed! Ref: ${created.registrationRef}`);
      // Best-effort refresh of workshop seat counts from backend
      try {
        const detail = await workshopsService.getPublicDetail(workshop.id);
        setWorkshop(detail.workshop);
        setSessions(detail.sessions);
      } catch {
        // Non-blocking refresh; registration already succeeded
      }
      setTicketModalOpen(true);
    } catch (err) {
      const msg = getErrorMessage(err, 'Could not complete registration.');
      setRegisterError(msg);
      toast.error(msg);
    } finally {
      setRegistering(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <PageLoader label="Loading workshop details..." />
      </div>
    );
  }

  if (error || !workshop) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <ErrorState
          title="Workshop unavailable"
          message={error || 'This workshop does not exist or is not currently published.'}
          onRetry={loadData}
        />
        <div className="mt-6 text-center">
          <Link to="/workshops" className="btn-secondary">
            Back to All Workshops
          </Link>
        </div>
      </div>
    );
  }

  const regState = getRegistrationWindowState(workshop);
  const categoryName = getCategoryName(workshop.categoryId);
  const imageUrl = getWorkshopImageUrl(workshop.id, Boolean(workshop.imageFile));
  const trainers = workshop.trainerIds.filter(
    (t): t is PublicTrainer => typeof t === 'object' && t !== null && 'name' in t
  );
  const firstSessionStart = sessions[0]?.startTime ?? null;
  const lastSessionEnd = sessions[sessions.length - 1]?.endTime ?? null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumb
        items={[
          { label: 'Home', to: '/' },
          { label: 'Workshops', to: '/workshops' },
          { label: workshop.title },
        ]}
      />

      <div className="grid gap-8 lg:grid-cols-3">
        {/* Main Content */}
        <div className="space-y-6 lg:col-span-2">
          <div className="card overflow-hidden">
            {imageUrl && !imageError && (
              <div className="h-64 w-full overflow-hidden bg-slate-100 sm:h-80">
                <img
                  src={imageUrl}
                  alt={workshop.title}
                  onError={() => setImageError(true)}
                  className="h-full w-full object-cover"
                />
              </div>
            )}
            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={workshop.mode} label={formatModeLabel(workshop.mode)} />
                <StatusBadge status={regState.label} />
                <span className="rounded-full bg-teal-tint px-2.5 py-0.5 text-xs font-semibold text-teal-deep">
                  {categoryName}
                </span>
              </div>

              <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {workshop.title}
              </h1>

              <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-600 sm:text-base">
                {workshop.description}
              </p>
            </div>
          </div>

          {/* Learning Outcomes / Agenda / Prerequisites */}
          {(workshop.outcomes.length > 0 ||
            workshop.agenda.length > 0 ||
            workshop.prerequisites.length > 0) && (
            <div className="card space-y-6 p-6 sm:p-8">
              {workshop.outcomes.length > 0 && (
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Learning Outcomes</h2>
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                    {workshop.outcomes.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-600">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {workshop.agenda.length > 0 && (
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Agenda</h2>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-600">
                    {workshop.agenda.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ol>
                </div>
              )}

              {workshop.prerequisites.length > 0 && (
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Prerequisites</h2>
                  <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-600">
                    {workshop.prerequisites.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Sessions */}
          <div className="card p-6 sm:p-8">
            <h2 className="text-lg font-semibold text-slate-900">
              Sessions Schedule ({sessions.length})
            </h2>
            {sessions.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                Session details will be published soon.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
                {sessions.map((session, idx) => (
                  <div
                    key={session.id}
                    className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        Session {idx + 1}: {session.title}
                      </p>
                      {session.description && (
                        <p className="mt-0.5 text-xs text-slate-500">{session.description}</p>
                      )}
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {formatDateTime(session.startTime, workshop.timezone)} —{' '}
                        {formatDateTime(session.endTime, workshop.timezone)}
                      </p>
                    </div>
                    <StatusBadge status={session.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Trainers */}
          {trainers.length > 0 && (
            <div className="card p-6 sm:p-8">
              <h2 className="text-lg font-semibold text-slate-900">Trainers</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {trainers.map((trainer, idx) => (
                  <div
                    key={trainer.id || trainer._id || idx}
                    className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">
                      {trainer.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{trainer.name}</p>
                      {(trainer.department || trainer.institution) && (
                        <p className="truncate text-xs text-slate-500">
                          {[trainer.department, trainer.institution].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Registration Sidebar */}
        <aside className="lg:col-span-1">
          <div className="card sticky top-24 p-6">
            <h2 className="text-base font-semibold text-slate-900">Workshop Summary</h2>

            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-start gap-2.5">
                {workshop.mode === 'online' ? (
                  <Video className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                ) : (
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                )}
                <div>
                  <dt className="text-xs text-slate-500">Delivery Mode &amp; Venue</dt>
                  <dd className="font-medium text-slate-900">
                    {formatModeLabel(workshop.mode)}
                    {workshop.venue ? ` · ${workshop.venue}` : ''}
                  </dd>
                  {(workshop.mode === 'online' || workshop.mode === 'hybrid') && (
                    <dd className="mt-0.5 text-xs text-slate-500">
                      Private meeting link is shared only with confirmed participants.
                    </dd>
                  )}
                </div>
              </div>

              {firstSessionStart && (
                <div className="flex items-start gap-2.5">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div>
                    <dt className="text-xs text-slate-500">Schedule</dt>
                    <dd className="font-medium text-slate-900">
                      {formatDateTime(firstSessionStart, workshop.timezone)}
                    </dd>
                    {lastSessionEnd && (
                      <dd className="text-xs text-slate-500">
                        to {formatDateTime(lastSessionEnd, workshop.timezone)}
                      </dd>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2.5">
                <Globe className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-xs text-slate-500">Timezone</dt>
                  <dd className="font-medium text-slate-900">{workshop.timezone}</dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-xs text-slate-500">Available Capacity</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">
                    {workshop.availableSeats} / {workshop.capacity} seats left
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Award className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-xs text-slate-500">Certificate Eligibility</dt>
                  <dd className="font-medium text-slate-900">
                    Minimum {workshop.eligibilityPercentage}% attendance
                  </dd>
                </div>
              </div>

              {workshop.registrationCloseAt && (
                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div>
                    <dt className="text-xs text-slate-500">Registration Deadline</dt>
                    <dd className="font-medium text-slate-900">
                      {formatDateTime(workshop.registrationCloseAt, workshop.timezone)}
                    </dd>
                  </div>
                </div>
              )}
            </dl>

            <div className="mt-6 border-t border-slate-100 pt-5">
              {existingReg ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800">
                    <UserCheck className="h-4 w-4 shrink-0" />
                    <span>Registered ({existingReg.registrationRef})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTicketModalOpen(true)}
                    className="btn-primary w-full"
                  >
                    <Ticket className="h-4 w-4" />
                    View QR Ticket
                  </button>
                  <Link to="/registrations" className="btn-secondary w-full">
                    Manage in My Registrations
                  </Link>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={handleRegisterClick}
                    disabled={!regState.canRegister}
                    className="btn-primary w-full py-3"
                  >
                    {!isAuthenticated
                      ? 'Sign In to Register'
                      : regState.canRegister
                      ? 'Register Now'
                      : regState.label}
                  </button>
                  {!isAuthenticated && regState.canRegister && (
                    <p className="text-center text-xs text-slate-500">
                      New here?{' '}
                      <Link
                        to={`/signup?next=${encodeURIComponent(
                          `/workshops/${workshop.slug || workshop.id}`
                        )}`}
                        className="font-semibold text-brand-700 hover:underline"
                      >
                        Create a student account
                      </Link>
                    </p>
                  )}
                  {regState.reason && (
                    <p className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">
                      {regState.reason}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Registration Confirmation Modal */}
      <Modal
        open={confirmOpen}
        onClose={() => !registering && setConfirmOpen(false)}
        title="Confirm Workshop Registration"
        description="Your seat will be reserved immediately upon confirmation."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <p className="font-semibold text-slate-900">{workshop.title}</p>
            <p className="mt-1 text-xs text-slate-500">
              {formatModeLabel(workshop.mode)}
              {workshop.venue ? ` · ${workshop.venue}` : ''} · {workshop.availableSeats} seats left
            </p>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3.5 text-sm">
            <input
              type="checkbox"
              checked={certificateConsent}
              onChange={(e) => setCertificateConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-600"
            />
            <span className="text-xs leading-relaxed text-slate-600">
              <strong className="text-slate-900">Public verification name consent (optional):</strong>{' '}
              Display my full name on the public certificate verification page if I earn a
              certificate. If unchecked, my name will be masked for privacy.
            </span>
          </label>

          {registerError && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {registerError}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              disabled={registering}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmRegister}
              disabled={registering}
              className="btn-primary"
            >
              {registering ? 'Reserving Seat...' : 'Confirm Registration'}
            </button>
          </div>
        </div>
      </Modal>

      <QrTicketModal
        registrationId={existingReg?.id ?? null}
        open={ticketModalOpen}
        onClose={() => setTicketModalOpen(false)}
        emailAttempts={existingReg?.emailAttempts ?? 0}
        onEmailResent={loadData}
      />
    </div>
  );
}
