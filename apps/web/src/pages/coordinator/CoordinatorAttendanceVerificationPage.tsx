import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Edit3, Lock, ShieldCheck } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { getErrorMessage } from '@/services/apiClient';
import { staffAttendanceService } from '@/services/endpoints';
import { AttendanceHistoryItem, SessionRosterItem } from '@/types/api';
import { formatDateTime } from '@/utils/format';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ConfirmModal } from '@/components/common/Modal';

export function CoordinatorAttendanceVerificationPage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [sessions, setSessions] = useState<AttendanceHistoryItem[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState(
    searchParams.get('sessionId') || ''
  );
  const [roster, setRoster] = useState<SessionRosterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [finalizing, setFinalizing] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await staffAttendanceService.getHistory();
      const nonCancelled = list.filter((h) => h.sessionStatus !== 'Cancelled');
      setSessions(nonCancelled);
      if (!selectedSessionId && nonCancelled.length > 0) {
        const firstPending =
          nonCancelled.find((h) => h.verificationStatus !== 'Verified') ?? nonCancelled[0];
        setSelectedSessionId(firstPending.sessionId);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load sessions for verification.'));
    } finally {
      setLoading(false);
    }
  }, [selectedSessionId]);

  useEffect(() => {
    void loadSessions();
    const onFocus = () => void loadSessions();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadSessions]);

  const loadRoster = useCallback(async (sessionId: string) => {
    if (!sessionId) return;
    setLoadingRoster(true);
    try {
      const res = await staffAttendanceService.getSessionRoster(sessionId);
      setRoster(res.roster);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not load session roster.'));
      setRoster([]);
    } finally {
      setLoadingRoster(false);
    }
  }, [toast]);

  useEffect(() => {
    if (selectedSessionId) {
      void loadRoster(selectedSessionId);
    }
  }, [selectedSessionId, loadRoster]);

  const activeItem = sessions.find((s) => s.sessionId === selectedSessionId) ?? null;
  const isFinalized = activeItem?.sessionStatus === 'Finalized';
  const unmarkedCount = roster.filter((r) => r.status === 'Not marked').length;

  const handleFinalize = async () => {
    if (!selectedSessionId) return;
    setFinalizing(true);
    try {
      const res = await staffAttendanceService.finalizeSession(selectedSessionId);
      toast.success(
        `Session attendance finalized and verified (${res.autoMarkedAbsentCount} unmarked marked Absent).`
      );
      setConfirmOpen(false);
      await loadSessions();
      await loadRoster(selectedSessionId);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not finalize session attendance.'));
    } finally {
      setFinalizing(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Verification & Finalization"
        description="Verify trainer-submitted attendance and finalize sessions. Finalization is audit-logged and locks records."
      />

      {loading ? (
        <PageLoader label="Loading sessions..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadSessions} />
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-6 w-6" />}
          title="No sessions available"
          description="Assigned workshop sessions will appear here for verification."
        />
      ) : (
        <>
          <div className="card p-5">
            <label htmlFor="verify-session-select" className="label-text">
              Select Session to Verify
            </label>
            <select
              id="verify-session-select"
              value={selectedSessionId}
              onChange={(e) => {
                setSelectedSessionId(e.target.value);
                setSearchParams({ sessionId: e.target.value });
              }}
              className="input-field"
            >
              {sessions.map((s) => (
                <option key={s.sessionId} value={s.sessionId}>
                  {s.workshopTitle} — {s.sessionTitle} ({s.verificationStatus})
                </option>
              ))}
            </select>
          </div>

          {activeItem && (
            <div className="card p-6">
              <div className="flex flex-col gap-4 border-b border-surface-gray pb-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold text-teal-deep">
                      {activeItem.sessionTitle}
                    </h2>
                    <StatusBadge status={activeItem.verificationStatus} />
                  </div>
                  <p className="mt-1 text-xs text-teal-muted">
                    {activeItem.workshopTitle} · {formatDateTime(activeItem.startTime)}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/coordinator/attendance-corrections?workshopId=${encodeURIComponent(
                      activeItem.workshopId
                    )}&sessionId=${encodeURIComponent(activeItem.sessionId)}`}
                    className="btn-outline py-2 text-xs"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Correct Attendance
                  </Link>

                  {!isFinalized ? (
                    <button
                      type="button"
                      onClick={() => setConfirmOpen(true)}
                      className="btn-primary py-2 text-xs"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Verify &amp; Finalize Session
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                      <Lock className="h-3.5 w-3.5" />
                      Finalized &amp; Verified
                    </span>
                  )}
                </div>
              </div>

              {loadingRoster ? (
                <PageLoader label="Loading session roster..." />
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-surface-gray text-xs uppercase tracking-wider text-teal-muted">
                      <tr>
                        <th className="pb-2.5 pr-4 font-semibold">Student</th>
                        <th className="pb-2.5 pr-4 font-semibold">Registration ID</th>
                        <th className="pb-2.5 pr-4 font-semibold">Status</th>
                        <th className="pb-2.5 font-semibold">Method / Audit Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-gray">
                      {roster.map((row) => (
                        <tr key={row.registrationId}>
                          <td className="py-3 pr-4">
                            <p className="font-semibold text-teal-deep">
                              {row.student?.name || 'Student'}
                            </p>
                            <p className="text-xs text-teal-muted">{row.student?.email}</p>
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-teal-muted">
                            {row.registrationRef}
                          </td>
                          <td className="py-3 pr-4">
                            <StatusBadge status={row.status} />
                          </td>
                          <td className="py-3 text-xs text-teal-muted">
                            <span className="uppercase">{row.method || '—'}</span>
                            {row.correctedReason && (
                              <span className="mt-0.5 block text-accent">
                                Correction: {row.correctedReason}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}

      <ConfirmModal
        open={confirmOpen}
        onClose={() => !finalizing && setConfirmOpen(false)}
        onConfirm={handleFinalize}
        loading={finalizing}
        title="Verify and Finalize Session Attendance"
        description={`Finalizing "${
          activeItem?.sessionTitle || 'this session'
        }" will mark ${unmarkedCount} unmarked student(s) as Absent, record your verification in the audit log, and lock this session from trainer edits.`}
        confirmLabel="Finalize Attendance"
      />
    </div>
  );
}
