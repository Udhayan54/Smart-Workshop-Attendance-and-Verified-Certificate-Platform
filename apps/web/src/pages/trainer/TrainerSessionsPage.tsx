import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, CheckSquare } from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import {
  staffAttendanceService,
  staffSessionsService,
  staffWorkshopsService,
} from '@/services/endpoints';
import { AttendanceHistoryItem, Session, StaffWorkshop } from '@/types/api';
import { formatDate, formatDateTime } from '@/utils/format';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';

type SessionFilter = 'All' | 'Upcoming' | 'Completed' | 'Today';

export function TrainerSessionsPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [workshops, setWorkshops] = useState<StaffWorkshop[]>([]);
  const [history, setHistory] = useState<AttendanceHistoryItem[]>([]);
  const [filter, setFilter] = useState<SessionFilter>('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sess, ws, hist] = await Promise.all([
        staffSessionsService.list(),
        staffWorkshopsService.list(),
        staffAttendanceService.getHistory(),
      ]);
      setSessions(sess);
      setWorkshops(ws);
      setHistory(hist);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load assigned sessions.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const workshopMap = useMemo(() => new Map(workshops.map((w) => [w.id, w])), [workshops]);
  const historyMap = useMemo(
    () => new Map(history.map((h) => [h.sessionId, h])),
    [history]
  );

  const filtered = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    return sessions.filter((s) => {
      if (filter === 'Upcoming') {
        return s.status !== 'Finalized' && s.status !== 'Cancelled' && new Date(s.endTime) >= now;
      }
      if (filter === 'Completed') {
        return s.status === 'Finalized';
      }
      if (filter === 'Today') {
        return s.startTime.slice(0, 10) === todayStr;
      }
      return true;
    });
  }, [sessions, filter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Sessions"
        description="Sessions assigned to you across your workshops."
      />

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Session filter">
        {(['All', 'Upcoming', 'Today', 'Completed'] as SessionFilter[]).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={filter === tab}
            onClick={() => setFilter(tab)}
            className={`rounded-xl px-3 py-1.5 text-sm font-medium transition-colors ${
              filter === tab
                ? 'bg-teal-deep text-white'
                : 'bg-white text-teal-dark ring-1 ring-surface-gray hover:bg-cream-light'
            }`}
          >
            {tab === 'All' ? 'All Sessions' : tab}
          </button>
        ))}
      </div>

      {loading ? (
        <PageLoader label="Loading sessions..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Calendar className="h-6 w-6" />}
          title="No sessions match this filter"
          description="Try switching to All Sessions or check back when new sessions are scheduled."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-surface-gray bg-cream-light text-xs uppercase tracking-wider text-teal-muted">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Session</th>
                  <th className="px-5 py-3.5 font-semibold">Workshop</th>
                  <th className="px-5 py-3.5 font-semibold">Date &amp; Time</th>
                  <th className="px-5 py-3.5 font-semibold">Venue</th>
                  <th className="px-5 py-3.5 font-semibold">Session</th>
                  <th className="px-5 py-3.5 font-semibold">Attendance</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-gray">
                {filtered.map((s) => {
                  const ws = workshopMap.get(String(s.workshopId));
                  const hist = historyMap.get(s.id);
                  const canMark = s.status !== 'Cancelled' && s.status !== 'Finalized';
                  return (
                    <tr key={s.id} className="hover:bg-cream-light/50">
                      <td className="px-5 py-3.5 font-semibold text-teal-deep">{s.title}</td>
                      <td className="px-5 py-3.5 text-teal-dark">{ws?.title || 'Workshop'}</td>
                      <td className="px-5 py-3.5 text-xs text-teal-muted">
                        <span className="block font-medium text-teal-dark">
                          {formatDate(s.startTime)}
                        </span>
                        {formatDateTime(s.startTime)} – {formatDateTime(s.endTime)}
                      </td>
                      <td className="px-5 py-3.5 text-teal-dark">{ws?.venue || 'Online'}</td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={s.status} />
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={hist?.verificationStatus || 'Not Submitted'} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {canMark ? (
                          <Link
                            to={`/trainer/mark-attendance?workshopId=${encodeURIComponent(
                              String(s.workshopId)
                            )}&sessionId=${encodeURIComponent(s.id)}`}
                            className="btn-primary py-1.5 text-xs"
                          >
                            <CheckSquare className="h-3.5 w-3.5" />
                            Mark
                          </Link>
                        ) : (
                          <span className="text-xs text-teal-muted">Locked</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
