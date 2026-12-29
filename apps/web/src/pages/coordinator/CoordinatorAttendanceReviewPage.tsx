import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, Eye } from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import { staffAttendanceService } from '@/services/endpoints';
import { AttendanceHistoryItem, SessionRosterItem } from '@/types/api';
import { formatDateTime } from '@/utils/format';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Modal } from '@/components/common/Modal';

export function CoordinatorAttendanceReviewPage() {
  const [items, setItems] = useState<AttendanceHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reviewItem, setReviewItem] = useState<AttendanceHistoryItem | null>(null);
  const [roster, setRoster] = useState<SessionRosterItem[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await staffAttendanceService.getHistory();
      setItems(list);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load attendance submissions.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const onFocus = () => void loadData();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadData]);

  const openRoster = async (item: AttendanceHistoryItem) => {
    setReviewItem(item);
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
        title="Attendance Review"
        description="Inspect trainer-submitted session attendance records across your assigned workshops."
      />

      {loading ? (
        <PageLoader label="Loading attendance submissions..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-6 w-6" />}
          title="No sessions to review"
          description="Session attendance submissions will appear here."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-surface-gray bg-cream-light text-xs uppercase tracking-wider text-teal-muted">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Workshop / Session</th>
                  <th className="px-5 py-3.5 font-semibold">Trainer</th>
                  <th className="px-5 py-3.5 font-semibold">Students</th>
                  <th className="px-5 py-3.5 font-semibold">Present</th>
                  <th className="px-5 py-3.5 font-semibold">Absent</th>
                  <th className="px-5 py-3.5 font-semibold">Late</th>
                  <th className="px-5 py-3.5 font-semibold">Submitted</th>
                  <th className="px-5 py-3.5 font-semibold">Verification</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-gray">
                {items.map((item) => {
                  const trainerName =
                    item.trainer && typeof item.trainer === 'object' && 'name' in item.trainer
                      ? item.trainer.name
                      : 'Workshop Trainer';
                  return (
                    <tr key={item.sessionId} className="hover:bg-cream-light/50">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-teal-deep">{item.sessionTitle}</p>
                        <p className="text-xs text-teal-muted">{item.workshopTitle}</p>
                      </td>
                      <td className="px-5 py-3.5 text-teal-dark">{trainerName}</td>
                      <td className="px-5 py-3.5 font-semibold tabular-nums">
                        {item.totalStudents}
                      </td>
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
                          onClick={() => void openRoster(item)}
                          className="btn-secondary py-1.5 text-xs"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Review
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(reviewItem)}
        onClose={() => setReviewItem(null)}
        title={reviewItem?.sessionTitle || 'Session Attendance Review'}
        description={reviewItem?.workshopTitle}
        maxWidthClass="max-w-2xl"
      >
        {loadingRoster ? (
          <PageLoader label="Loading student attendance..." />
        ) : (
          <div className="space-y-4">
            <div className="divide-y divide-surface-gray rounded-xl border border-surface-gray">
              {roster.map((row) => (
                <div
                  key={row.registrationId}
                  className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-semibold text-teal-deep">
                      {row.student?.name || 'Student'}
                    </p>
                    <p className="text-xs text-teal-muted">
                      {row.student?.email} · {row.registrationRef}
                    </p>
                    {row.correctedReason && (
                      <p className="mt-0.5 text-xs text-accent">
                        Correction: {row.correctedReason}
                      </p>
                    )}
                  </div>
                  <StatusBadge status={row.status} />
                </div>
              ))}
            </div>
            {reviewItem && (
              <div className="flex flex-wrap justify-end gap-2">
                <Link
                  to={`/coordinator/attendance-corrections?workshopId=${encodeURIComponent(
                    reviewItem.workshopId
                  )}&sessionId=${encodeURIComponent(reviewItem.sessionId)}`}
                  className="btn-outline py-2 text-xs"
                >
                  Correct Attendance
                </Link>
                {reviewItem.verificationStatus !== 'Verified' && (
                  <Link
                    to={`/coordinator/attendance-verification?sessionId=${encodeURIComponent(
                      reviewItem.sessionId
                    )}`}
                    className="btn-primary py-2 text-xs"
                  >
                    Proceed to Verification
                  </Link>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
