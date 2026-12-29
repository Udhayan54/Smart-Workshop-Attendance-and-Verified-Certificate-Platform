import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarCheck, Compass, Info } from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import {
  attendanceService,
  certificatesService,
  registrationsService,
} from '@/services/endpoints';
import {
  AttendanceRecord,
  AttendanceSessionRef,
  Certificate,
  EligibilitySummary,
  Registration,
} from '@/types/api';
import {
  formatDateTime,
  getWorkshopIdFromRef,
  getWorkshopSummary,
} from '@/utils/format';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';

interface WorkshopAttendanceBundle {
  workshopId: string;
  workshopTitle: string;
  workshopStatus: string;
  registrationRef: string;
  eligibility: EligibilitySummary;
  records: AttendanceRecord[];
  certificate: Certificate | null;
}

function getEligibilityDisplayLabel(bundle: WorkshopAttendanceBundle): string {
  if (bundle.certificate?.status === 'Issued') return 'Certificate Approved';
  if (bundle.certificate?.status === 'PendingApproval') return 'Awaiting Certificate Approval';
  if (bundle.certificate?.status === 'Revoked') return 'Revoked';

  const hasPendingRecords =
    bundle.eligibility.totalSessions === 0 ||
    bundle.records.some((r) => {
      const s = r.sessionId;
      return typeof s === 'object' && s !== null && s.status !== 'Finalized' && s.status !== 'Cancelled';
    }) ||
    bundle.records.length < bundle.eligibility.totalSessions;

  if (hasPendingRecords && bundle.workshopStatus !== 'Completed') {
    return 'Attendance Pending';
  }
  return bundle.eligibility.isEligible ? 'Eligible' : 'Not Eligible';
}

export function AttendancePage() {
  const [searchParams] = useSearchParams();
  const focusWorkshopId = searchParams.get('workshopId');

  const [bundles, setBundles] = useState<WorkshopAttendanceBundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [regs, certs] = await Promise.all([
        registrationsService.listMy(),
        certificatesService.listMy(),
      ]);

      const certByReg = new Map<string, Certificate>();
      for (const c of certs) {
        certByReg.set(c.registrationId, c);
      }

      const seen = new Set<string>();
      const confirmedRegs: Registration[] = [];
      for (const r of regs) {
        if (r.status !== 'Confirmed') continue;
        const wId = getWorkshopIdFromRef(r.workshopId);
        if (!wId || seen.has(wId)) continue;
        seen.add(wId);
        confirmedRegs.push(r);
      }

      const loaded = await Promise.all(
        confirmedRegs.map(async (reg): Promise<WorkshopAttendanceBundle> => {
          const wId = getWorkshopIdFromRef(reg.workshopId);
          const summary = getWorkshopSummary(reg.workshopId);
          const att = await attendanceService.getMyForWorkshop(wId);
          return {
            workshopId: wId,
            workshopTitle: summary?.title || 'Workshop',
            workshopStatus: summary?.status || 'Published',
            registrationRef: reg.registrationRef,
            eligibility: att.eligibility,
            records: att.records,
            certificate: certByReg.get(reg.id) ?? null,
          };
        })
      );

      if (focusWorkshopId) {
        loaded.sort((a, b) =>
          a.workshopId === focusWorkshopId ? -1 : b.workshopId === focusWorkshopId ? 1 : 0
        );
      }
      setBundles(loaded);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load your attendance records.'));
    } finally {
      setLoading(false);
    }
  }, [focusWorkshopId]);

  useEffect(() => {
    void loadAttendance();
  }, [loadAttendance]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance & Eligibility"
        description="Track your session-by-session attendance and certificate eligibility calculated directly by the backend."
      />

      <div className="flex items-start gap-3 rounded-2xl border border-teal-deep/15 bg-teal-tint p-4 text-xs leading-relaxed text-teal-deep">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <p>
          Eligibility is calculated by the server using your{' '}
          <strong>Present</strong> count divided by total non-cancelled sessions.{' '}
          <strong>Excused</strong> sessions are tracked separately and do not count as Present.
          Final certificates are issued only after sessions are finalized and approved by an
          Administrator.
        </p>
      </div>

      {loading ? (
        <PageLoader label="Loading attendance and eligibility..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadAttendance} />
      ) : bundles.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck className="h-6 w-6" />}
          title="No attendance records yet"
          description="Register for a workshop and check in with your QR ticket to track your attendance here."
          action={
            <Link to="/workshops" className="btn-primary">
              <Compass className="h-4 w-4" />
              Browse Workshops
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {bundles.map((bundle) => {
            const label = getEligibilityDisplayLabel(bundle);
            const { eligibility } = bundle;
            return (
              <section
                key={bundle.workshopId}
                className={`card overflow-hidden ${
                  focusWorkshopId === bundle.workshopId ? 'ring-2 ring-brand-500/40' : ''
                }`}
              >
                <div className="border-b border-slate-100 p-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 className="text-lg font-semibold text-slate-900">
                        {bundle.workshopTitle}
                      </h2>
                      <p className="mt-0.5 font-mono text-xs text-slate-500">
                        Ref: {bundle.registrationRef}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <StatusBadge status={bundle.workshopStatus} />
                      <StatusBadge status={label} />
                    </div>
                  </div>

                  {/* Progress Bar & Breakdown */}
                  <div className="mt-5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-700">
                        Attendance Percentage
                      </span>
                      <span className="font-bold tabular-nums text-slate-900">
                        {eligibility.attendancePercentage}%{' '}
                        <span className="text-xs font-normal text-slate-500">
                          (min. {eligibility.requiredPercentage}%)
                        </span>
                      </span>
                    </div>
                    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          eligibility.isEligible ? 'bg-emerald-500' : 'bg-brand-600'
                        }`}
                        style={{
                          width: `${Math.min(100, Math.max(0, eligibility.attendancePercentage))}%`,
                        }}
                      />
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-lg bg-slate-50 px-3.5 py-2.5">
                        <p className="text-xs text-slate-500">Total Sessions</p>
                        <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">
                          {eligibility.totalSessions}
                        </p>
                      </div>
                      <div className="rounded-lg bg-emerald-50/70 px-3.5 py-2.5">
                        <p className="text-xs text-emerald-700">Present</p>
                        <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-800">
                          {eligibility.presentSessions}
                        </p>
                      </div>
                      <div className="rounded-lg bg-amber-50/70 px-3.5 py-2.5">
                        <p className="text-xs text-amber-700">Excused</p>
                        <p className="mt-0.5 text-lg font-bold tabular-nums text-amber-800">
                          {eligibility.excusedSessions}
                        </p>
                      </div>
                      <div className="rounded-lg bg-red-50/70 px-3.5 py-2.5">
                        <p className="text-xs text-red-700">Absent</p>
                        <p className="mt-0.5 text-lg font-bold tabular-nums text-red-800">
                          {eligibility.absentSessions}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Session Records */}
                <div className="p-6">
                  <h3 className="text-sm font-semibold text-slate-900">Recorded Sessions</h3>
                  {bundle.records.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">
                      No session attendance has been marked for you yet.
                    </p>
                  ) : (
                    <>
                      {/* Desktop Table */}
                      <div className="mt-3 hidden overflow-x-auto md:block">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                              <th className="pb-2.5 pr-4 font-semibold">Session</th>
                              <th className="pb-2.5 pr-4 font-semibold">Date &amp; Time</th>
                              <th className="pb-2.5 pr-4 font-semibold">Session State</th>
                              <th className="pb-2.5 pr-4 font-semibold">Attendance</th>
                              <th className="pb-2.5 font-semibold">Method / Notes</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {bundle.records.map((rec) => {
                              const session =
                                typeof rec.sessionId === 'object' && rec.sessionId !== null
                                  ? (rec.sessionId as AttendanceSessionRef)
                                  : null;
                              return (
                                <tr key={rec.id}>
                                  <td className="py-3 pr-4 font-medium text-slate-900">
                                    {session?.title || 'Session'}
                                  </td>
                                  <td className="py-3 pr-4 text-slate-600">
                                    {session ? formatDateTime(session.startTime) : '—'}
                                  </td>
                                  <td className="py-3 pr-4">
                                    {session ? <StatusBadge status={session.status} /> : '—'}
                                  </td>
                                  <td className="py-3 pr-4">
                                    <StatusBadge status={rec.status} />
                                  </td>
                                  <td className="py-3 text-xs text-slate-500">
                                    <span className="uppercase">{rec.method}</span>
                                    {rec.correctedReason && (
                                      <span className="mt-0.5 block text-slate-600">
                                        Corrected: {rec.correctedReason}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile Cards */}
                      <div className="mt-3 space-y-3 md:hidden">
                        {bundle.records.map((rec) => {
                          const session =
                            typeof rec.sessionId === 'object' && rec.sessionId !== null
                              ? (rec.sessionId as AttendanceSessionRef)
                              : null;
                          return (
                            <div
                              key={rec.id}
                              className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 text-sm"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-semibold text-slate-900">
                                  {session?.title || 'Session'}
                                </p>
                                <StatusBadge status={rec.status} />
                              </div>
                              {session && (
                                <p className="mt-1 text-xs text-slate-500">
                                  {formatDateTime(session.startTime)} · {session.status}
                                </p>
                              )}
                              <p className="mt-1 text-xs uppercase text-slate-500">
                                Method: {rec.method}
                              </p>
                              {rec.correctedReason && (
                                <p className="mt-1 text-xs text-slate-600">
                                  Corrected: {rec.correctedReason}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
