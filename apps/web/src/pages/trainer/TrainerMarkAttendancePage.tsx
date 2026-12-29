import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCheck, CheckSquare, Lock, Save } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { getErrorMessage } from '@/services/apiClient';
import {
  staffAttendanceService,
  staffSessionsService,
  staffWorkshopsService,
} from '@/services/endpoints';
import { AttendanceStatus, Session, SessionRosterItem, StaffWorkshop } from '@/types/api';
import { formatDateTime } from '@/utils/format';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ConfirmModal } from '@/components/common/Modal';

type MarkableStatus = 'Present' | 'Absent' | 'Excused';

export function TrainerMarkAttendancePage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [workshops, setWorkshops] = useState<StaffWorkshop[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selectedWorkshopId, setSelectedWorkshopId] = useState(
    searchParams.get('workshopId') || ''
  );
  const [selectedSessionId, setSelectedSessionId] = useState(
    searchParams.get('sessionId') || ''
  );

  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [roster, setRoster] = useState<SessionRosterItem[]>([]);
  const [draftStatuses, setDraftStatuses] = useState<Record<string, MarkableStatus>>({});
  const [loadingInit, setLoadingInit] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadBase = useCallback(async () => {
    setLoadingInit(true);
    setError(null);
    try {
      const [ws, sess] = await Promise.all([
        staffWorkshopsService.list(),
        staffSessionsService.list(),
      ]);
      setWorkshops(ws);
      setSessions(sess);
      if (!selectedWorkshopId && ws.length > 0) {
        setSelectedWorkshopId(ws[0].id);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load workshops and sessions.'));
    } finally {
      setLoadingInit(false);
    }
  }, [selectedWorkshopId]);

  useEffect(() => {
    void loadBase();
  }, [loadBase]);

  const workshopSessions = useMemo(
    () =>
      sessions.filter(
        (s) =>
          String(s.workshopId) === selectedWorkshopId && s.status !== 'Cancelled'
      ),
    [sessions, selectedWorkshopId]
  );

  useEffect(() => {
    if (
      workshopSessions.length > 0 &&
      !workshopSessions.some((s) => s.id === selectedSessionId)
    ) {
      setSelectedSessionId(workshopSessions[0].id);
    } else if (workshopSessions.length === 0) {
      setSelectedSessionId('');
      setRoster([]);
      setActiveSession(null);
    }
  }, [workshopSessions, selectedSessionId]);

  const loadRoster = useCallback(async (sessionId: string) => {
    if (!sessionId) return;
    setLoadingRoster(true);
    setError(null);
    try {
      const data = await staffAttendanceService.getSessionRoster(sessionId);
      setActiveSession(data.session);
      setRoster(data.roster);
      const initialDraft: Record<string, MarkableStatus> = {};
      for (const item of data.roster) {
        if (item.status === 'Not marked') {
          initialDraft[item.registrationId] = 'Present';
        }
      }
      setDraftStatuses(initialDraft);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load session roster.'));
    } finally {
      setLoadingRoster(false);
    }
  }, []);

  useEffect(() => {
    if (selectedSessionId) {
      void loadRoster(selectedSessionId);
    }
  }, [selectedSessionId, loadRoster]);

  const isLocked =
    activeSession?.status === 'Finalized' || activeSession?.status === 'Cancelled';

  const unmarkedItems = roster.filter((r) => r.status === 'Not marked');

  const handleSelectAllPresent = () => {
    const next: Record<string, MarkableStatus> = {};
    for (const item of unmarkedItems) {
      next[item.registrationId] = 'Present';
    }
    setDraftStatuses(next);
  };

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let excused = 0;
    for (const item of roster) {
      const effStatus: AttendanceStatus | 'Not marked' =
        item.status !== 'Not marked'
          ? item.status
          : draftStatuses[item.registrationId] ?? 'Not marked';
      if (effStatus === 'Present') present += 1;
      else if (effStatus === 'Absent') absent += 1;
      else if (effStatus === 'Excused') excused += 1;
    }
    return { total: roster.length, present, absent, excused };
  }, [roster, draftStatuses]);

  const handleConfirmSave = async () => {
    if (!selectedSessionId || unmarkedItems.length === 0) return;
    setSaving(true);
    try {
      const entries = unmarkedItems.map((item) => ({
        registrationId: item.registrationId,
        status: draftStatuses[item.registrationId] ?? 'Present',
      }));
      const res = await staffAttendanceService.markBatch(selectedSessionId, entries);
      toast.success(`Saved attendance for ${res.createdCount} student(s).`);
      setConfirmOpen(false);
      await loadRoster(selectedSessionId);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not save attendance.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mark Attendance"
        description="Select your assigned workshop and session to mark student attendance."
      />

      {loadingInit ? (
        <PageLoader label="Loading assigned workshops..." />
      ) : error && workshops.length === 0 ? (
        <ErrorState message={error} onRetry={loadBase} />
      ) : (
        <>
          <div className="card grid gap-4 p-5 sm:grid-cols-2">
            <div>
              <label htmlFor="trainer-ws-select" className="label-text">
                1. Assigned Workshop
              </label>
              <select
                id="trainer-ws-select"
                value={selectedWorkshopId}
                onChange={(e) => {
                  setSelectedWorkshopId(e.target.value);
                  setSearchParams({ workshopId: e.target.value });
                }}
                className="input-field"
              >
                {workshops.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="trainer-session-select" className="label-text">
                2. Assigned Session
              </label>
              <select
                id="trainer-session-select"
                value={selectedSessionId}
                onChange={(e) => {
                  setSelectedSessionId(e.target.value);
                  setSearchParams({
                    workshopId: selectedWorkshopId,
                    sessionId: e.target.value,
                  });
                }}
                className="input-field"
                disabled={workshopSessions.length === 0}
              >
                {workshopSessions.length === 0 ? (
                  <option value="">No active sessions for this workshop</option>
                ) : (
                  workshopSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.status})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {loadingRoster ? (
            <PageLoader label="Loading session roster..." />
          ) : error ? (
            <ErrorState message={error} onRetry={() => loadRoster(selectedSessionId)} />
          ) : !activeSession ? (
            <EmptyState
              icon={<CheckSquare className="h-6 w-6" />}
              title="No session selected"
              description="Choose an assigned non-cancelled session above to view registered students."
            />
          ) : (
            <>
              {isLocked && (
                <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <Lock className="h-5 w-5 shrink-0 text-amber-700" />
                  <span>
                    This session is <strong>{activeSession.status}</strong>. Trainers cannot modify
                    finalized attendance.
                  </span>
                </div>
              )}

              {/* Summary & Actions */}
              <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-3 text-sm">
                  <span className="rounded-lg bg-cream-light px-3 py-1.5 font-semibold text-teal-deep">
                    Total: {summary.total}
                  </span>
                  <span className="rounded-lg bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-700">
                    Present: {summary.present}
                  </span>
                  <span className="rounded-lg bg-amber-50 px-3 py-1.5 font-semibold text-amber-700">
                    Excused: {summary.excused}
                  </span>
                  <span className="rounded-lg bg-red-50 px-3 py-1.5 font-semibold text-red-700">
                    Absent: {summary.absent}
                  </span>
                </div>

                {!isLocked && unmarkedItems.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleSelectAllPresent}
                      className="btn-secondary py-2 text-xs"
                    >
                      <CheckCheck className="h-4 w-4" />
                      Select All Present
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmOpen(true)}
                      className="btn-primary py-2 text-xs"
                    >
                      <Save className="h-4 w-4" />
                      Save Attendance ({unmarkedItems.length})
                    </button>
                  </div>
                )}
              </div>

              {roster.length === 0 ? (
                <EmptyState
                  icon={<CheckSquare className="h-6 w-6" />}
                  title="No confirmed students"
                  description="No students have confirmed registrations for this workshop yet."
                />
              ) : (
                <div className="card overflow-hidden">
                  <div className="border-b border-surface-gray px-5 py-3 text-xs text-teal-muted">
                    Session: <strong className="text-teal-deep">{activeSession.title}</strong> ·{' '}
                    {formatDateTime(activeSession.startTime)}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-surface-gray bg-cream-light text-xs uppercase tracking-wider text-teal-muted">
                        <tr>
                          <th className="px-5 py-3 font-semibold">Student</th>
                          <th className="px-5 py-3 font-semibold">Registration ID</th>
                          <th className="px-5 py-3 font-semibold">Current Status</th>
                          <th className="px-5 py-3 font-semibold">Mark Attendance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-surface-gray">
                        {roster.map((item) => {
                          const alreadyMarked = item.status !== 'Not marked';
                          const currentVal = draftStatuses[item.registrationId] ?? 'Present';
                          return (
                            <tr key={item.registrationId}>
                              <td className="px-5 py-3.5">
                                <p className="font-semibold text-teal-deep">
                                  {item.student?.name || 'Student'}
                                </p>
                                <p className="text-xs text-teal-muted">{item.student?.email}</p>
                              </td>
                              <td className="px-5 py-3.5 font-mono text-xs text-teal-muted">
                                {item.registrationRef}
                              </td>
                              <td className="px-5 py-3.5">
                                <StatusBadge status={item.status} />
                              </td>
                              <td className="px-5 py-3.5">
                                {alreadyMarked || isLocked ? (
                                  <span className="text-xs text-teal-muted">
                                    {alreadyMarked ? 'Submitted' : 'Session locked'}
                                  </span>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Attendance for ${item.student?.name}`}>
                                    {(['Present', 'Excused', 'Absent'] as MarkableStatus[]).map(
                                      (opt) => (
                                        <button
                                          key={opt}
                                          type="button"
                                          onClick={() =>
                                            setDraftStatuses((prev) => ({
                                              ...prev,
                                              [item.registrationId]: opt,
                                            }))
                                          }
                                          aria-pressed={currentVal === opt}
                                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                                            currentVal === opt
                                              ? opt === 'Present'
                                                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                                                : opt === 'Excused'
                                                ? 'border-amber-600 bg-amber-50 text-amber-800'
                                                : 'border-red-600 bg-red-50 text-red-700'
                                              : 'border-surface-gray bg-white text-teal-dark hover:bg-cream-light'
                                          }`}
                                        >
                                          {opt}
                                        </button>
                                      )
                                    )}
                                  </div>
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
            </>
          )}
        </>
      )}

      <ConfirmModal
        open={confirmOpen}
        onClose={() => !saving && setConfirmOpen(false)}
        onConfirm={handleConfirmSave}
        loading={saving}
        title="Confirm Attendance Submission"
        description={`Save attendance for ${unmarkedItems.length} unmarked student(s) in "${
          activeSession?.title || 'this session'
        }"?`}
        confirmLabel="Save Attendance"
      />
    </div>
  );
}
