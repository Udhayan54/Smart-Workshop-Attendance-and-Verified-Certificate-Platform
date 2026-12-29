import React, { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Lock, QrCode, RefreshCw, Search, X } from 'lucide-react';
import { Pagination } from '../components/Pagination';
import { AlertBanner } from '../components/StatusBanner';
import { api, getApiErrorMessage } from '../services/api';

const PAGE_SIZE = 10;

export const AttendancePage = () => {
  const [workshops, setWorkshops] = useState([]);
  const [allSessions, setAllSessions] = useState([]);
  const [selectedWorkshopId, setSelectedWorkshopId] = useState('');
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [roster, setRoster] = useState([]);
  const [eligibility, setEligibility] = useState([]);
  const [ticketToken, setTicketToken] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [correctionTarget, setCorrectionTarget] = useState(null);
  const [correctionReason, setCorrectionReason] = useState('');
  const [savingCorrection, setSavingCorrection] = useState(false);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      try {
        const [wsRes, sessRes] = await Promise.allSettled([
          api.get('/workshops'),
          api.get('/sessions'),
        ]);
        if (wsRes.status === 'rejected') {
          setError(getApiErrorMessage(wsRes.reason, 'Failed to load workshops'));
        } else {
          const list = wsRes.value.data.data.workshops || [];
          setWorkshops(list);
          if (list.length > 0) {
            setSelectedWorkshopId(list[0].id || list[0]._id);
          }
        }
        if (sessRes.status === 'fulfilled') {
          setAllSessions(sessRes.value.data.data.sessions || []);
        }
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
        const [sessRes, eligRes] = await Promise.allSettled([
          api.get('/sessions', { params: { workshopId: selectedWorkshopId } }),
          api.get(`/attendance/workshops/${selectedWorkshopId}/eligibility`),
        ]);
        if (sessRes.status === 'fulfilled') {
          const list = sessRes.value.data.data.sessions || [];
          setSessions(list);
          setSelectedSessionId(list[0]?._id || list[0]?.id || '');
        }
        if (eligRes.status === 'fulfilled') {
          setEligibility(eligRes.value.data.data.students || []);
        }
      } catch (err) {
        setError(getApiErrorMessage(err, 'Failed to load sessions'));
      }
    };
    void loadSessionsAndEligibility();
  }, [selectedWorkshopId]);

  const loadRoster = async (sessionId) => {
    if (!sessionId) {
      setRoster([]);
      return;
    }
    setLoadingRoster(true);
    setError(null);
    try {
      const res = await api.get(`/attendance/sessions/${sessionId}/roster`);
      setRoster(res.data.data.roster || []);
      setPage(1);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load session roster'));
    } finally {
      setLoadingRoster(false);
    }
  };

  useEffect(() => {
    void loadRoster(selectedSessionId);
  }, [selectedSessionId]);

  const handleQrCheckIn = async (e) => {
    e.preventDefault();
    if (!selectedSessionId || !ticketToken.trim()) return;
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post('/attendance/check-in', {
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

  const handleManualMark = async (registrationId, status) => {
    if (!selectedSessionId) return;
    setError(null);
    setSuccess(null);
    try {
      await api.post('/attendance/manual', {
        sessionId: selectedSessionId,
        registrationId,
        status,
      });
      setSuccess(`Attendance marked as ${status}.`);
      await loadRoster(selectedSessionId);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to mark attendance'));
    }
  };

  const openCorrectModal = (attendanceId, studentName, status) => {
    setCorrectionTarget({ attendanceId, studentName, status });
    setCorrectionReason('');
    setError(null);
  };

  const handleSubmitCorrection = async (e) => {
    e.preventDefault();
    if (!correctionTarget) return;
    const trimmed = correctionReason.trim();
    if (trimmed.length < 3) {
      setError('Correction reason must be at least 3 characters.');
      return;
    }
    setSavingCorrection(true);
    setError(null);
    setSuccess(null);
    try {
      await api.patch(`/attendance/${correctionTarget.attendanceId}/correct`, {
        status: correctionTarget.status,
        reason: trimmed,
      });
      setSuccess(
        `Updated ${correctionTarget.studentName}'s attendance to ${correctionTarget.status}.`
      );
      setCorrectionTarget(null);
      setCorrectionReason('');
      await loadRoster(selectedSessionId);
      if (selectedWorkshopId) {
        const eligRes = await api.get(
          `/attendance/workshops/${selectedWorkshopId}/eligibility`
        );
        setEligibility(eligRes.data.data.students || []);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update attendance'));
    } finally {
      setSavingCorrection(false);
    }
  };

  const handleFinalize = async () => {
    if (!selectedSessionId) return;
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post(`/attendance/sessions/${selectedSessionId}/finalize`);
      setSuccess(
        `Session finalized & approved. Auto-marked ${res.data.data.autoMarkedAbsentCount} unmarked student(s) as Absent.`
      );
      setSessions((prev) =>
        prev.map((s) =>
          (s._id || s.id) === selectedSessionId ? { ...s, status: 'Finalized' } : s
        )
      );
      setAllSessions((prev) =>
        prev.map((s) =>
          (s._id || s.id) === selectedSessionId ? { ...s, status: 'Finalized' } : s
        )
      );
      await loadRoster(selectedSessionId);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to finalize session'));
    }
  };

  const currentSession = sessions.find((s) => (s._id || s.id) === selectedSessionId);
  const pendingSessionsCount = allSessions.filter(
    (s) => s.status !== 'Finalized' && s.status !== 'Cancelled'
  ).length;

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter(
      (r) =>
        (r.student?.name || '').toLowerCase().includes(q) ||
        (r.student?.email || '').toLowerCase().includes(q) ||
        (r.registrationRef || '').toLowerCase().includes(q)
    );
  }, [roster, search]);

  const totalPages = Math.max(1, Math.ceil(filteredRoster.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedRoster = filteredRoster.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#092F2D] tracking-tight">Attendance Approval</h1>
          <p className="text-sm text-[#4A6866]">
            Verify check-ins, approve/correct attendance records, and finalize sessions (
            <span className="font-semibold text-[#FF6A1F]">{pendingSessionsCount} pending</span>)
          </p>
        </div>
        {selectedSessionId && currentSession?.status !== 'Finalized' && (
          <button
            type="button"
            onClick={() => void handleFinalize()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#FF6A1F] hover:bg-[#E55A14] px-4 py-2 text-sm font-semibold text-white shadow-sm"
          >
            <Lock className="w-4 h-4" />
            Approve & Finalize Session
          </button>
        )}
      </div>

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}
      {success && <AlertBanner type="success" message={success} onDismiss={() => setSuccess(null)} />}

      {loading ? (
        <div className="flex items-center justify-center py-14 text-[#4A6866] gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-[#013230]" />
          <span className="text-sm">Loading workshops & sessions...</span>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={selectedWorkshopId}
              onChange={(e) => setSelectedWorkshopId(e.target.value)}
              className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm"
            >
              {workshops.map((w) => (
                <option key={w.id || w._id} value={w.id || w._id}>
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
                  <option key={s._id || s.id} value={s._id || s.id}>
                    {s.title} ({s.status})
                  </option>
                ))
              )}
            </select>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search student or ref..."
                className="w-full rounded-xl bg-white border border-slate-200 pl-10 pr-4 py-2 text-sm"
              />
            </div>
          </div>

          {selectedSessionId && (
            <form
              onSubmit={handleQrCheckIn}
              className="flex flex-col sm:flex-row gap-3 rounded-2xl bg-white border border-slate-200/80 p-4 shadow-sm"
            >
              <div className="relative flex-1">
                <QrCode className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ticketToken}
                  onChange={(e) => setTicketToken(e.target.value)}
                  placeholder="Enter or scan QR ticket token (TKT-...)"
                  className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF6A1F] hover:bg-[#E55A14] px-4 py-2 text-sm font-semibold text-white"
              >
                <Check className="w-4 h-4" />
                Verify QR Check-In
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
          <div className="rounded-2xl bg-white border border-[#E8EAE7] shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E8EAE7] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#092F2D]">Session Attendance Roster</h2>
              {currentSession && (
                <span className="text-xs font-medium text-[#4A6866]">
                  Session Status: {currentSession.status}
                </span>
              )}
            </div>
            {loadingRoster ? (
              <div className="p-8 text-center text-sm text-[#4A6866]">Loading roster...</div>
            ) : paginatedRoster.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#4A6866]">
                No confirmed registrations match your search.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F9F5EE] text-xs uppercase text-[#4A6866]">
                    <tr>
                      <th className="px-5 py-3 font-medium">Ref</th>
                      <th className="px-5 py-3 font-medium">Student</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium">Method</th>
                      <th className="px-5 py-3 font-medium text-right">Verify / Approve</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedRoster.map((item) => (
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
                        <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                          {item.attendanceId === null
                            ? ['Present', 'Absent', 'Excused'].map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => void handleManualMark(item.registrationId, st)}
                                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  {st}
                                </button>
                              ))
                            : ['Present', 'Absent', 'Excused']
                                .filter((st) => st !== item.status)
                                .map((st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() =>
                                      openCorrectModal(
                                        item.attendanceId,
                                        item.student?.name || 'Student',
                                        st
                                      )
                                    }
                                    className="rounded-lg border border-amber-200 px-2.5 py-1 text-xs font-medium text-[#FF6A1F] hover:bg-[#FFF1E8]"
                                  >
                                    Set {st}
                                  </button>
                                ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination
              page={currentPage}
              totalPages={totalPages}
              totalItems={filteredRoster.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>

          {eligibility.length > 0 && (
            <div className="rounded-2xl bg-white border border-[#E8EAE7] shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E8EAE7]">
                <h2 className="text-base font-semibold text-[#092F2D]">
                  Workshop Attendance Eligibility
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F9F5EE] text-xs uppercase text-[#4A6866]">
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

      {correctionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#E8EAE7] bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#013230]">
                Change Attendance to {correctionTarget.status}
              </h3>
              <button
                type="button"
                onClick={() => setCorrectionTarget(null)}
                className="text-[#4A6866] hover:text-[#013230]"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-3 text-sm text-[#4A6866]">
              Student: <strong className="text-[#092F2D]">{correctionTarget.studentName}</strong>
            </p>
            <form onSubmit={handleSubmitCorrection} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#013230]">
                  Correction Reason (mandatory, min 3 characters) *
                </label>
                <textarea
                  required
                  rows={3}
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder="Enter reason for this audit-logged correction..."
                  className="w-full rounded-xl border border-[#E8EAE7] px-3 py-2 text-sm text-[#092F2D] focus:border-[#013230] focus:outline-none focus:ring-2 focus:ring-[#013230]/15"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCorrectionTarget(null)}
                  className="rounded-xl border border-[#E8EAE7] px-4 py-2 text-sm font-medium text-[#092F2D] hover:bg-[#F9F5EE]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCorrection}
                  className="admin-btn-primary rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60"
                >
                  {savingCorrection ? 'Saving...' : `Confirm ${correctionTarget.status}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
