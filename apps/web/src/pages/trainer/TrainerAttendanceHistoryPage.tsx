import { useCallback, useEffect, useState } from 'react';
import { Eye, History } from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import { staffAttendanceService } from '@/services/endpoints';
import { AttendanceHistoryItem, SessionRosterItem } from '@/types/api';
import { formatDate, formatDateTime } from '@/utils/format';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Modal } from '@/components/common/Modal';

export function TrainerAttendanceHistoryPage() {
  const [history, setHistory] = useState<AttendanceHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [inspectItem, setInspectItem] = useState<AttendanceHistoryItem | null>(null);
  const [roster, setRoster] = useState<SessionRosterItem[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await staffAttendanceService.getHistory();
      setHistory(list.filter((h) => h.markedCount > 0 || h.sessionStatus === 'Finalized'));
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load attendance history.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleInspect = async (item: AttendanceHistoryItem) => {
    setInspectItem(item);
    setLoadingRoster(true);
    try {
      const res = await staffAttendanceService.getSessionRoster(item.sessionId);
      setRoster(res.roster);
    } catch {
      setRoster([]);
    } finally {
      setLoadingRoster(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance History"
        description="Read-only record of your submitted attendance and verification status."
      />

      {loading ? (
        <PageLoader label="Loading attendance history..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadHistory} />
      ) : history.length === 0 ? (
        <EmptyState
          icon={<History className="h-6 w-6" />}
          title="No submitted attendance yet"
          description="Submitted session attendance records will appear here."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-surface-gray bg-cream-light text-xs uppercase tracking-wider text-teal-muted">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Workshop / Session</th>
                  <th className="px-5 py-3.5 font-semibold">Session Date</th>
                  <th className="px-5 py-3.5 font-semibold">Total</th>
                  <th className="px-5 py-3.5 font-semibold">Present</th>
                  <th className="px-5 py-3.5 font-semibold">Absent</th>
                  <th className="px-5 py-3.5 font-semibold">Late</th>
                  <th className="px-5 py-3.5 font-semibold">Submitted</th>
                  <th className="px-5 py-3.5 font-semibold">Verification</th>
                  <th className="px-5 py-3.5 font-semibold text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-gray">
                {history.map((item) => (
                  <tr key={item.sessionId} className="hover:bg-cream-light/50">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-teal-deep">{item.sessionTitle}</p>
                      <p className="text-xs text-teal-muted">{item.workshopTitle}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-teal-dark">
                      {formatDate(item.startTime)}
                    </td>
                    <td className="px-5 py-3.5 font-semibold tabular-nums">{item.totalStudents}</td>
                    <td className="px-5 py-3.5 font-semibold tabular-nums text-emerald-700">
                      {item.presentCount}
                    </td>
                    <td className="px-5 py-3.5 font-semibold tabular-nums text-red-700">
                      {item.absentCount}
                    </td>
                    <td className="px-5 py-3.5 font-semibold tabular-nums text-accent">
                      {item.lateCount}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-teal-muted">
                      {item.lastSubmittedAt ? formatDateTime(item.lastSubmittedAt) : '—'}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={item.verificationStatus} />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => void handleInspect(item)}
                        className="btn-ghost py-1 text-xs"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(inspectItem)}
        onClose={() => setInspectItem(null)}
        title={inspectItem?.sessionTitle || 'Session Roster'}
        description={inspectItem?.workshopTitle}
        maxWidthClass="max-w-2xl"
      >
        {loadingRoster ? (
          <PageLoader label="Loading records..." />
        ) : (
          <div className="divide-y divide-surface-gray">
            {roster.map((row) => (
              <div key={row.registrationId} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <p className="font-medium text-teal-deep">{row.student?.name || 'Student'}</p>
                  <p className="font-mono text-xs text-teal-muted">{row.registrationRef}</p>
                </div>
                <StatusBadge status={row.status} />
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
