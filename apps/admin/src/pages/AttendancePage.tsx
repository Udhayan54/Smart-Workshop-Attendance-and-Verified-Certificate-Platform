import React, { useEffect, useState } from 'react';
import { Check, Lock, QrCode, RefreshCw, Loader2 } from 'lucide-react';
import { AlertBanner } from '../components/StatusBanner';
import { useAuth } from '../context/AuthContext';
import { api, getApiErrorMessage } from '../services/api';
import type {
  ApiSuccessResponse,
  AttendanceRosterItem,
  AttendanceStatus,
  EligibilityStudent,
  Workshop,
  WorkshopSession,
} from '../types/api';

export const AttendancePage: React.FC = () => {
  const { user } = useAuth();
  const canFinalizeOrCorrect = user?.role === 'Administrator' || user?.role === 'Coordinator';

  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [selectedWorkshopId, setSelectedWorkshopId] = useState('');
  const [sessions, setSessions] = useState<WorkshopSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [roster, setRoster] = useState<AttendanceRosterItem[]>([]);
  const [eligibility, setEligibility] = useState<EligibilityStudent[]>([]);
  const [ticketToken, setTicketToken] = useState('');

  const [loading, setLoading] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      try {
        const res = await api.get<ApiSuccessResponse<{ workshops: Workshop[] }>>('/workshops');
        const list = res.data.data.workshops;
        setWorkshops(list);
        if (list.length > 0) {
          setSelectedWorkshopId(list[0]._id);
        }
      } catch (err) {
        setError(getApiErrorMessage(err, 'Failed to load workshops'));
      } finally {
        setLoading(false);
      }
    };
    void init();
  }, []);

  useEffect(() => {
    if (!selectedWorkshopId) {
      setSessions([]);
      setSelectedSessionId('');
      return;
    }
    const loadSessionsAndEligibility = async () => {
      setError(null);
      try {
        const [sessRes, eligRes] = await Promise.all([
          api.get<ApiSuccessResponse<{ sessions: WorkshopSession[] }>>('/sessions', {
            params: { workshopId: selectedWorkshopId },
          }),
          canFinalizeOrCorrect
            ? api.get<ApiSuccessResponse<{ students: EligibilityStudent[] }>>(
                `/attendance/workshops/${selectedWorkshopId}/eligibility`
              )
            : Promise.resolve(null),
        ]);
        const list = sessRes.data.data.sessions;
        setSessions(list);
        setSelectedSessionId(list[0]?._id ?? '');
        if (eligRes) {
          setEligibility(eligRes.data.data.students);
        }
      } catch (err) {
        setError(getApiErrorMessage(err, 'Failed to load sessions'));
      }
    };
    void loadSessionsAndEligibility();
  }, [selectedWorkshopId, canFinalizeOrCorrect]);

  const loadRoster = async (sessionId: string) => {
    if (!sessionId) {
      setRoster([]);
      return;
    }
    setLoadingRoster(true);
    setError(null);
    try {
      const res = await api.get<ApiSuccessResponse<{ roster: AttendanceRosterItem[] }>>(
        `/attendance/sessions/${sessionId}/roster`
      );
      setRoster(res.data.data.roster);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load session roster'));
    } finally {
      setLoadingRoster(false);
    }
  };

  useEffect(() => {
    void loadRoster(selectedSessionId);
  }, [selectedSessionId]);

  const handleQrCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSessionId || !ticketToken.trim()) return;
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post<ApiSuccessResponse<{ duplicate: boolean }>>('/attendance/check-in', {
        sessionId: selectedSessionId,
        ticketToken: ticketToken.trim(),
      });
      setSuccess(
        res.data.data.duplicate
          ? 'Student was already marked present for this session.'
          : 'QR check-in recorded successfully.'
      );
      setTicketToken('');
      await loadRoster(selectedSessionId);
    } catch (err) {
      setError(getApiErrorMessage(err, 'QR check-in failed'));
    }
  };

  const handleManualMark = async (registrationId: string, status: AttendanceStatus) => {
    if (!selectedSessionId) return;
    setError(null);
    setSuccess(null);
    try {
      await api.post('/attendance/manual', {
        sessionId: selectedSessionId,
        registrationId,
        status,
      });
      setSuccess(`Marked attendance as ${status}.`);
      await loadRoster(selectedSessionId);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to mark attendance'));
    }
  };

  const handleCorrect = async (attendanceId: string, status: AttendanceStatus) => {
    const reason = window.prompt(`Enter correction reason for changing status to ${status}:`);
    if (!reason || reason.trim().length < 3) return;
    setError(null);
    setSuccess(null);
    try {
      await api.patch(`/attendance/${attendanceId}/correct`, {
        status,
        reason: reason.trim(),
      });
      setSuccess(`Attendance corrected to ${status}.`);
      await loadRoster(selectedSessionId);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to correct attendance'));
    }
  };

  const handleFinalize = async () => {
    if (!selectedSessionId) return;
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post<ApiSuccessResponse<{ autoMarkedAbsentCount: number }>>(
        `/attendance/sessions/${selectedSessionId}/finalize`
      );
      setSuccess(
        `Session finalized. Auto-marked ${res.data.data.autoMarkedAbsentCount} unmarked student(s) as Absent.`
      );
      await loadRoster(selectedSessionId);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to finalize session'));
    }
  };

  const currentSession = sessions.find((s) => s._id === selectedSessionId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Attendance Management</h1>
          <p className="text-sm text-slate-500">
            QR check-in, manual marking, audited corrections, and session finalization
          </p>
        </div>
        {canFinalizeOrCorrect && selectedSessionId && currentSession?.status !== 'Finalized' && (
          <button
            type="button"
            onClick={() => void handleFinalize()}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 shadow-sm"
          >
            <Lock className="w-4 h-4" />
            Finalize Session
          </button>
        )}
      </div>

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}
      {success && <AlertBanner type="success" message={success} onDismiss={() => setSuccess(null)} />}

      {loading ? (
        <div className="flex items-center justify-center py-14 text-slate-500 gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-violet-600" />
          <span className="text-sm">Loading workshops...</span>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={selectedWorkshopId}
              onChange={(e) => setSelectedWorkshopId(e.target.value)}
              className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm"
            >
              {workshops.map((w) => (
                <option key={w._id} value={w._id}>
                  {w.title} ({w.status})
                </option>
              ))}
            </select>

            <select
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm"
            >
              {sessions.length === 0 ? (
                <option value="">No sessions in this workshop</option>
              ) : (
                sessions.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.title} ({s.status})
                  </option>
                ))
              )}
            </select>
          </div>

          {selectedSessionId && (
            <form
              onSubmit={handleQrCheckIn}
              className="flex flex-col sm:flex-row gap-3 rounded-2xl bg-white border border-slate-200/80 p-4 shadow-xs"
            >
              <div className="relative flex-1">
                <QrCode className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ticketToken}
                  onChange={(e) => setTicketToken(e.target.value)}
                  placeholder="Enter or scan ticket token (TKT-...)"
                  className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-sm font-semibold text-white"
              >
                <Check className="w-4 h-4" />
                QR Check-In
              </button>
              <button
                type="button"
                onClick={() => void loadRoster(selectedSessionId)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={`w-4 h-4 ${loadingRoster ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </form>
          )}

          {/* Session Roster */}
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Session Roster</h2>
              {currentSession && (
                <span className="text-xs font-medium text-slate-500">
                  Status: {currentSession.status}
                </span>
              )}
            </div>
            {loadingRoster ? (
              <div className="p-8 text-center text-sm text-slate-500">Loading roster...</div>
            ) : roster.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No confirmed registrations for this session.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-medium">Ref</th>
                      <th className="px-5 py-3 font-medium">Student</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium">Method</th>
                      <th className="px-5 py-3 font-medium text-right">Mark / Correct</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {roster.map((item) => (
                      <tr key={item.registrationId} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5 font-mono text-xs">{item.registrationRef}</td>
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-slate-900">{item.student?.name}</p>
                          <p className="text-xs text-slate-500">{item.student?.email}</p>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium bg-slate-100 text-slate-800">
                            {item.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-500">{item.method ?? '—'}</td>
                        <td className="px-5 py-3.5 text-right space-x-1.5">
                          {item.attendanceId === null ? (
                            (['Present', 'Absent', 'Excused'] as AttendanceStatus[]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => void handleManualMark(item.registrationId, st)}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                {st}
                              </button>
                            ))
                          ) : canFinalizeOrCorrect ? (
                            (['Present', 'Absent', 'Excused'] as AttendanceStatus[])
                              .filter((st) => st !== item.status)
                              .map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => void handleCorrect(item.attendanceId!, st)}
                                  className="rounded-lg border border-amber-200 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-50"
                                >
                                  Correct → {st}
                                </button>
                              ))
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Eligibility Summary */}
          {canFinalizeOrCorrect && eligibility.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100">
                <h2 className="text-base font-semibold text-slate-900">
                  Workshop Attendance Eligibility
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-medium">Student</th>
                      <th className="px-5 py-3 font-medium">Present / Total</th>
                      <th className="px-5 py-3 font-medium">Percentage</th>
                      <th className="px-5 py-3 font-medium">Eligible</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {eligibility.map((e) => (
                      <tr key={e.registrationId}>
                        <td className="px-5 py-3 font-medium text-slate-900">{e.student.name}</td>
                        <td className="px-5 py-3 text-slate-600">
                          {e.presentSessions} / {e.totalSessions}
                        </td>
                        <td className="px-5 py-3 text-slate-700">{e.attendancePercentage}%</td>
                        <td className="px-5 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                              e.isEligible
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {e.isEligible ? 'Eligible' : `Below ${e.requiredPercentage}%`}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
