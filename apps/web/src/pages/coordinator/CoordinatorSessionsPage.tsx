import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar } from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import {
  staffAttendanceService,
  staffSessionsService,
  staffWorkshopsService,
} from '@/services/endpoints';
import { AttendanceHistoryItem, Session, StaffUserRef, StaffWorkshop } from '@/types/api';
import { formatDate, formatDateTime } from '@/utils/format';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';

type CoordSessionFilter =
  | 'All'
  | 'Upcoming'
  | 'Completed'
  | 'Attendance Pending'
  | 'Attendance Verified';

export function CoordinatorSessionsPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [workshops, setWorkshops] = useState<StaffWorkshop[]>([]);
  const [history, setHistory] = useState<AttendanceHistoryItem[]>([]);
  const [filter, setFilter] = useState<CoordSessionFilter>('All');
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
      setError(getErrorMessage(err, 'Could not load sessions.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const workshopMap = useMemo(() => new Map(workshops.map((w) => [w.id, w])), [workshops]);
  const historyMap = useMemo(() => new Map(history.map((h) => [h.sessionId, h])), [history]);

  const filtered = useMemo(() => {
    const now = new Date();
    return sessions.filter((s) => {
      const hist = historyMap.get(s.id);
      if (filter === 'Upcoming') {
        return s.status !== 'Finalized' && s.status !== 'Cancelled' && new Date(s.endTime) >= now;
      }
      if (filter === 'Completed') return s.status === 'Finalized';
      if (filter === 'Attendance Pending') return hist?.verificationStatus === 'Pending Review';
      if (filter === 'Attendance Verified') return hist?.verificationStatus === 'Verified';
      return true;
    });
  }, [sessions, historyMap, filter]);

  const getTrainerLabel = (s: Session, ws?: StaffWorkshop): string => {
    const hist = historyMap.get(s.id);
    if (hist?.trainer && typeof hist.trainer === 'object' && 'name' in hist.trainer) {
      return hist.trainer.name;
    }
    const wsTrainers = (ws?.trainerIds ?? []).filter(
      (t): t is StaffUserRef => typeof t === 'object' && t !== null && 'name' in t
    );
    return wsTrainers.map((t) => t.name).join(', ') || 'Unassigned';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workshop Sessions"
        description="Monitor all sessions under your assigned workshops and their attendance verification state."
      />

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter sessions">
        {(
          ['All', 'Upcoming', 'Completed', 'Attendance Pending', 'Attendance Verified'] as CoordSessionFilter[]
        ).map((tab) => (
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
            {tab}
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
          description="Try selecting a different filter above."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-surface-gray bg-cream-light text-xs uppercase tracking-wider text-teal-muted">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Session</th>
                  <th className="px-5 py-3.5 font-semibold">Workshop</th>
                  <th className="px-5 py-3.5 font-semibold">Trainer</th>
                  <th className="px-5 py-3.5 font-semibold">Date &amp; Time</th>
                  <th className="px-5 py-3.5 font-semibold">Venue</th>
                  <th className="px-5 py-3.5 font-semibold">Session Status</th>
                  <th className="px-5 py-3.5 font-semibold">Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-gray">
                {filtered.map((s) => {
                  const ws = workshopMap.get(String(s.workshopId));
                  const hist = historyMap.get(s.id);
                  return (
                    <tr key={s.id} className="hover:bg-cream-light/50">
                      <td className="px-5 py-3.5 font-semibold text-teal-deep">{s.title}</td>
                      <td className="px-5 py-3.5 text-teal-dark">{ws?.title || 'Workshop'}</td>
                      <td className="px-5 py-3.5 text-teal-dark">{getTrainerLabel(s, ws)}</td>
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
