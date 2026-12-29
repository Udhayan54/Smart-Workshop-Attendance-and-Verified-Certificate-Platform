import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Calendar, MapPin, Users } from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import {
  staffRegistrationsService,
  staffSessionsService,
  staffWorkshopsService,
} from '@/services/endpoints';
import { Session, StaffRegistration, StaffWorkshop } from '@/types/api';
import { formatDate, formatModeLabel, getCategoryName } from '@/utils/format';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Modal } from '@/components/common/Modal';

export function TrainerWorkshopsPage() {
  const [workshops, setWorkshops] = useState<StaffWorkshop[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [registrations, setRegistrations] = useState<StaffRegistration[]>([]);
  const [selected, setSelected] = useState<StaffWorkshop | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ws, sess, regs] = await Promise.all([
        staffWorkshopsService.list(),
        staffSessionsService.list(),
        staffRegistrationsService.listForTrainer(),
      ]);
      setWorkshops(ws);
      setSessions(sess);
      setRegistrations(regs);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load assigned workshops.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const getWorkshopMeta = (workshopId: string) => {
    const wsSessions = sessions
      .filter((s) => String(s.workshopId) === workshopId)
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
    const regCount = registrations.filter((r) => {
      const wId =
        typeof r.workshopId === 'object' && r.workshopId
          ? r.workshopId.id || r.workshopId._id
          : r.workshopId;
      return String(wId) === workshopId && r.status === 'Confirmed';
    }).length;
    return {
      sessions: wsSessions,
      startDate: wsSessions[0]?.startTime ?? null,
      endDate: wsSessions[wsSessions.length - 1]?.endTime ?? null,
      regCount,
    };
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Assigned Workshops"
        description="View workshops and schedules assigned to you by the Administrator."
      />

      {loading ? (
        <PageLoader label="Loading your workshops..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : workshops.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="No assigned workshops"
          description="You have not been assigned to any workshops yet."
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {workshops.map((ws) => {
            const meta = getWorkshopMeta(ws.id);
            return (
              <article key={ws.id} className="card flex flex-col p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-accent">
                    {getCategoryName(ws.categoryId)}
                  </span>
                  <div className="flex gap-1.5">
                    <StatusBadge status={ws.mode} label={formatModeLabel(ws.mode)} />
                    <StatusBadge status={ws.status} />
                  </div>
                </div>

                <h2 className="mt-2 text-lg font-semibold text-teal-deep">{ws.title}</h2>
                <p className="mt-2 line-clamp-2 text-sm text-teal-dark">{ws.description}</p>

                <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-cream-light p-3.5 text-xs">
                  <div>
                    <dt className="text-teal-muted">Start Date</dt>
                    <dd className="mt-0.5 font-semibold text-teal-deep">
                      {formatDate(meta.startDate, ws.timezone)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-teal-muted">End Date</dt>
                    <dd className="mt-0.5 font-semibold text-teal-deep">
                      {formatDate(meta.endDate, ws.timezone)}
                    </dd>
                  </div>
                  <div className="flex items-center gap-1.5 text-teal-dark">
                    <Calendar className="h-3.5 w-3.5 text-accent" />
                    <span>{meta.sessions.length} assigned session(s)</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-teal-dark">
                    <Users className="h-3.5 w-3.5 text-accent" />
                    <span>{meta.regCount} registered student(s)</span>
                  </div>
                </dl>

                <div className="mt-auto flex items-center justify-between pt-5">
                  <span className="inline-flex items-center gap-1 text-xs text-teal-muted">
                    <MapPin className="h-3.5 w-3.5" />
                    {ws.venue || formatModeLabel(ws.mode)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelected(ws)}
                    className="btn-secondary py-2 text-xs"
                  >
                    Workshop Details
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title || 'Workshop Details'}
        description={selected ? `${getCategoryName(selected.categoryId)} · ${formatModeLabel(selected.mode)}` : undefined}
      >
        {selected && (
          <div className="space-y-4 text-sm text-teal-dark">
            <p className="leading-relaxed">{selected.description}</p>
            {selected.venue && (
              <p>
                <strong className="text-teal-deep">Venue:</strong> {selected.venue}
              </p>
            )}
            {selected.onlineMeetingLink && (
              <p>
                <strong className="text-teal-deep">Meeting Link:</strong>{' '}
                <a
                  href={selected.onlineMeetingLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent hover:underline"
                >
                  {selected.onlineMeetingLink}
                </a>
              </p>
            )}
            <div>
              <h3 className="font-semibold text-teal-deep">Your Assigned Sessions</h3>
              <ul className="mt-2 divide-y divide-surface-gray rounded-xl border border-surface-gray">
                {getWorkshopMeta(selected.id).sessions.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                    <div>
                      <p className="font-semibold text-teal-deep">{s.title}</p>
                      <p className="text-teal-muted">{formatDate(s.startTime, selected.timezone)}</p>
                    </div>
                    <StatusBadge status={s.status} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
