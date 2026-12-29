import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Calendar, UserCheck, Users } from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import {
  staffRegistrationsService,
  staffSessionsService,
  staffWorkshopsService,
} from '@/services/endpoints';
import { Session, StaffRegistration, StaffUserRef, StaffWorkshop } from '@/types/api';
import { formatDate, formatModeLabel, getCategoryName } from '@/utils/format';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';

export function CoordinatorWorkshopsPage() {
  const [workshops, setWorkshops] = useState<StaffWorkshop[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [registrations, setRegistrations] = useState<StaffRegistration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ws, sess, regs] = await Promise.all([
        staffWorkshopsService.list(),
        staffSessionsService.list(),
        staffRegistrationsService.listForCoordinator(),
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Assigned Workshops"
        description="Read-only overview of workshops assigned to you for coordination and attendance verification."
      />

      {loading ? (
        <PageLoader label="Loading workshops..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : workshops.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="No assigned workshops"
          description="You are not currently assigned to coordinate any workshops."
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {workshops.map((ws) => {
            const wsSessions = sessions
              .filter((s) => String(s.workshopId) === ws.id)
              .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
            const regCount = registrations.filter((r) => {
              const wId =
                typeof r.workshopId === 'object' && r.workshopId
                  ? r.workshopId.id || r.workshopId._id
                  : r.workshopId;
              return String(wId) === ws.id && r.status === 'Confirmed';
            }).length;
            const trainers = ws.trainerIds
              .filter((t): t is StaffUserRef => typeof t === 'object' && t !== null && 'name' in t)
              .map((t) => t.name);

            return (
              <article key={ws.id} className="card p-6">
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
                      {formatDate(wsSessions[0]?.startTime, ws.timezone)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-teal-muted">End Date</dt>
                    <dd className="mt-0.5 font-semibold text-teal-deep">
                      {formatDate(wsSessions[wsSessions.length - 1]?.endTime, ws.timezone)}
                    </dd>
                  </div>
                  <div className="flex items-center gap-1.5 text-teal-dark">
                    <Calendar className="h-3.5 w-3.5 text-accent" />
                    <span>{wsSessions.length} session(s)</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-teal-dark">
                    <Users className="h-3.5 w-3.5 text-accent" />
                    <span>{regCount} registered</span>
                  </div>
                </dl>

                <div className="mt-4 flex items-center gap-2 text-xs text-teal-muted">
                  <UserCheck className="h-4 w-4 text-teal-deep" />
                  <span>
                    Assigned Trainer(s):{' '}
                    <strong className="text-teal-deep">
                      {trainers.length > 0 ? trainers.join(', ') : 'None assigned'}
                    </strong>
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
