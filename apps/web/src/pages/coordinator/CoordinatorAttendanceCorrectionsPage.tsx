import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Edit3, ShieldAlert } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { getErrorMessage } from '@/services/apiClient';
import {
  staffAttendanceService,
  staffSessionsService,
  staffWorkshopsService,
} from '@/services/endpoints';
import {
  AttendanceStatus,
  Session,
  SessionRosterItem,
  StaffWorkshop,
} from '@/types/api';
import { formatDateTime } from '@/utils/format';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FormField } from '@/components/forms/FormField';

const correctionSchema = z.object({
  attendanceId: z.string().min(1, 'Please select a student attendance record'),
  status: z.enum(['Present', 'Absent', 'Excused']),
  reason: z
    .string()
    .trim()
    .min(3, 'Correction reason is mandatory (at least 3 characters)')
    .max(500),
});
type CorrectionFormValues = z.infer<typeof correctionSchema>;

export function CoordinatorAttendanceCorrectionsPage() {
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const [workshops, setWorkshops] = useState<StaffWorkshop[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selectedWorkshopId, setSelectedWorkshopId] = useState(
    searchParams.get('workshopId') || ''
  );
  const [selectedSessionId, setSelectedSessionId] = useState(
    searchParams.get('sessionId') || ''
  );
  const [roster, setRoster] = useState<SessionRosterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CorrectionFormValues>({
    resolver: zodResolver(correctionSchema),
    defaultValues: { attendanceId: '', status: 'Present', reason: '' },
  });

  const selectedAttendanceId = watch('attendanceId');

  const loadBase = useCallback(async () => {
    setLoading(true);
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
      setLoading(false);
    }
  }, [selectedWorkshopId]);

  useEffect(() => {
    void loadBase();
  }, [loadBase]);

  const workshopSessions = useMemo(
    () =>
      sessions.filter(
        (s) => String(s.workshopId) === selectedWorkshopId && s.status !== 'Cancelled'
      ),
    [sessions, selectedWorkshopId]
  );

  useEffect(() => {
    if (
      workshopSessions.length > 0 &&
      !workshopSessions.some((s) => s.id === selectedSessionId)
    ) {
      setSelectedSessionId(workshopSessions[0].id);
    }
  }, [workshopSessions, selectedSessionId]);

  const loadRoster = useCallback(
    async (sessionId: string) => {
      if (!sessionId) return;
      try {
        const res = await staffAttendanceService.getSessionRoster(sessionId);
        setRoster(res.roster);
        const firstMarked = res.roster.find((r) => r.attendanceId);
        reset({
          attendanceId: firstMarked?.attendanceId || '',
          status:
            firstMarked && firstMarked.status !== 'Not marked'
              ? (firstMarked.status as AttendanceStatus)
              : 'Present',
          reason: '',
        });
      } catch {
        setRoster([]);
      }
    },
    [reset]
  );

  useEffect(() => {
    if (selectedSessionId) {
      void loadRoster(selectedSessionId);
    }
  }, [selectedSessionId, loadRoster]);

  const markedRows = roster.filter((r) => Boolean(r.attendanceId));
  const selectedRow = markedRows.find((r) => r.attendanceId === selectedAttendanceId) ?? null;

  const onSubmit = async (values: CorrectionFormValues) => {
    try {
      await staffAttendanceService.correct(values.attendanceId, values.status, values.reason);
      toast.success('Attendance corrected and recorded in the audit log.');
      await loadRoster(selectedSessionId);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not apply attendance correction.'));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Corrections"
        description="Correct submitted attendance records with a mandatory audit-logged reason."
      />

      <div className="flex items-start gap-3 rounded-2xl border border-teal-deep/15 bg-teal-tint p-4 text-xs text-teal-deep">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <span>
          Every correction preserves audit integrity by recording the Coordinator ID, timestamp,
          previous status, new status, and mandatory reason in <code className="font-mono">auditLogs</code>.
        </span>
      </div>

      {loading ? (
        <PageLoader label="Loading sessions..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadBase} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="card p-6 lg:col-span-2">
            <h2 className="text-base font-semibold text-teal-deep">Submit Correction</h2>

            <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" noValidate>
              <div>
                <label htmlFor="corr-ws" className="label-text">
                  Workshop
                </label>
                <select
                  id="corr-ws"
                  value={selectedWorkshopId}
                  onChange={(e) => setSelectedWorkshopId(e.target.value)}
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
                <label htmlFor="corr-sess" className="label-text">
                  Session
                </label>
                <select
                  id="corr-sess"
                  value={selectedSessionId}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  className="input-field"
                >
                  {workshopSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.status})
                    </option>
                  ))}
                </select>
              </div>

              <FormField
                id="corr-student"
                label="Student Attendance Record"
                required
                error={errors.attendanceId?.message}
              >
                <select id="corr-student" className="input-field" {...register('attendanceId')}>
                  {markedRows.length === 0 ? (
                    <option value="">No submitted attendance records in this session</option>
                  ) : (
                    markedRows.map((row) => (
                      <option key={row.attendanceId!} value={row.attendanceId!}>
                        {row.student?.name} ({row.registrationRef}) — Current: {row.status}
                      </option>
                    ))
                  )}
                </select>
              </FormField>

              {selectedRow && (
                <div className="rounded-xl bg-cream-light px-3.5 py-2.5 text-xs">
                  <span className="text-teal-muted">Previous Attendance Status: </span>
                  <StatusBadge status={selectedRow.status} className="ml-1" />
                </div>
              )}

              <FormField
                id="corr-status"
                label="New Attendance Status"
                required
                error={errors.status?.message}
              >
                <select id="corr-status" className="input-field" {...register('status')}>
                  <option value="Present">Present</option>
                  <option value="Absent">Absent</option>
                  <option value="Excused">Excused</option>
                </select>
              </FormField>

              <FormField
                id="corr-reason"
                label="Correction Reason (Mandatory)"
                required
                error={errors.reason?.message}
              >
                <textarea
                  id="corr-reason"
                  rows={3}
                  placeholder="Provide a clear reason for this audit-logged correction..."
                  className="input-field resize-y"
                  {...register('reason')}
                />
              </FormField>

              <button
                type="submit"
                disabled={isSubmitting || markedRows.length === 0}
                className="btn-primary w-full"
              >
                <Edit3 className="h-4 w-4" />
                {isSubmitting ? 'Saving Correction...' : 'Apply Audited Correction'}
              </button>
            </form>
          </div>

          <div className="card p-6 lg:col-span-3">
            <h2 className="text-base font-semibold text-teal-deep">
              Session Attendance &amp; Correction History
            </h2>
            {markedRows.length === 0 ? (
              <p className="mt-4 text-sm text-teal-muted">
                No attendance records have been submitted for this session yet.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-surface-gray">
                {markedRows.map((row) => (
                  <div
                    key={row.registrationId}
                    className="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-semibold text-teal-deep">{row.student?.name}</p>
                      <p className="text-xs text-teal-muted">
                        {row.registrationRef} · Method: {row.method}
                      </p>
                      {row.correctedReason && (
                        <p className="mt-1 text-xs text-accent">
                          Corrected ({formatDateTime(row.correctedAt)}): {row.correctedReason}
                        </p>
                      )}
                    </div>
                    <StatusBadge status={row.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
