import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, Download } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { getErrorMessage } from '@/services/apiClient';
import {
  reportsService,
  staffAttendanceService,
  staffWorkshopsService,
  StaffAttendanceReportRow,
} from '@/services/endpoints';
import { AttendanceHistoryItem, StaffUserRef, StaffWorkshop } from '@/types/api';
import { formatDate } from '@/utils/format';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';

type ReportView = 'workshop' | 'session' | 'student' | 'trainer';

export function CoordinatorReportsPage() {
  const toast = useToast();
  const [workshops, setWorkshops] = useState<StaffWorkshop[]>([]);
  const [history, setHistory] = useState<AttendanceHistoryItem[]>([]);
  const [records, setRecords] = useState<StaffAttendanceReportRow[]>([]);
  const [view, setView] = useState<ReportView>('workshop');
  const [workshopId, setWorkshopId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: { workshopId?: string; from?: string; to?: string } = {};
      if (workshopId) params.workshopId = workshopId;
      if (fromDate) params.from = new Date(fromDate).toISOString();
      if (toDate) params.to = new Date(`${toDate}T23:59:59.999Z`).toISOString();

      const [ws, hist, attRep] = await Promise.all([
        staffWorkshopsService.list(),
        staffAttendanceService.getHistory(workshopId || undefined),
        reportsService.getAttendanceReport(params),
      ]);
      setWorkshops(ws);
      setHistory(hist);
      setRecords(attRep.attendance);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load attendance reports.'));
    } finally {
      setLoading(false);
    }
  }, [workshopId, fromDate, toDate]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const params: { workshopId?: string; from?: string; to?: string } = {};
      if (workshopId) params.workshopId = workshopId;
      if (fromDate) params.from = new Date(fromDate).toISOString();
      if (toDate) params.to = new Date(`${toDate}T23:59:59.999Z`).toISOString();
      await reportsService.downloadAttendanceCsv(params);
      toast.success('Attendance CSV exported.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not export CSV report.'));
    } finally {
      setExporting(false);
    }
  };

  // Aggregations derived strictly from real backend data
  const workshopRows = useMemo(() => {
    const map = new Map<
      string,
      {
        workshopId: string;
        title: string;
        sessions: number;
        verified: number;
        present: number;
        marked: number;
      }
    >();
    for (const h of history) {
      const cur = map.get(h.workshopId) ?? {
        workshopId: h.workshopId,
        title: h.workshopTitle,
        sessions: 0,
        verified: 0,
        present: 0,
        marked: 0,
      };
      cur.sessions += 1;
      if (h.verificationStatus === 'Verified') cur.verified += 1;
      cur.present += h.presentCount;
      cur.marked += h.markedCount;
      map.set(h.workshopId, cur);
    }
    return Array.from(map.values());
  }, [history]);

  const studentRows = useMemo(() => {
    const map = new Map<
      string,
      { name: string; email: string; workshop: string; present: number; total: number }
    >();
    for (const r of records) {
      const stu = typeof r.studentId === 'object' && r.studentId ? r.studentId : null;
      const ws = typeof r.workshopId === 'object' && r.workshopId ? r.workshopId : null;
      const key = `${stu?.id || stu?._id || r.id}-${ws?.id || ws?._id || ''}`;
      const cur = map.get(key) ?? {
        name: stu?.name || 'Student',
        email: stu?.email || '',
        workshop: ws?.title || 'Workshop',
        present: 0,
        total: 0,
      };
      cur.total += 1;
      if (r.status === 'Present') cur.present += 1;
      map.set(key, cur);
    }
    return Array.from(map.values());
  }, [records]);

  const trainerRows = useMemo(() => {
    const wsById = new Map(workshops.map((w) => [w.id, w]));
    const map = new Map<
      string,
      { trainer: string; sessions: number; verified: number; present: number; marked: number }
    >();
    for (const h of history) {
      let trainerName = 'Unassigned';
      if (h.trainer && typeof h.trainer === 'object' && 'name' in h.trainer) {
        trainerName = h.trainer.name;
      } else {
        const ws = wsById.get(h.workshopId);
        const first = ws?.trainerIds.find(
          (t): t is StaffUserRef => typeof t === 'object' && t !== null && 'name' in t
        );
        if (first) trainerName = first.name;
      }
      const cur = map.get(trainerName) ?? {
        trainer: trainerName,
        sessions: 0,
        verified: 0,
        present: 0,
        marked: 0,
      };
      cur.sessions += 1;
      if (h.verificationStatus === 'Verified') cur.verified += 1;
      cur.present += h.presentCount;
      cur.marked += h.markedCount;
      map.set(trainerName, cur);
    }
    return Array.from(map.values());
  }, [history, workshops]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Reports"
        description="Workshop-wise, session-wise, student-wise, and trainer-wise attendance analytics."
        actions={
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting}
            className="btn-primary"
          >
            <Download className="h-4 w-4" />
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
        }
      />

      {/* Filters */}
      <div className="card grid gap-3 p-4 sm:grid-cols-3">
        <div>
          <label htmlFor="rep-ws" className="label-text">
            Workshop
          </label>
          <select
            id="rep-ws"
            value={workshopId}
            onChange={(e) => setWorkshopId(e.target.value)}
            className="input-field"
          >
            <option value="">All Assigned Workshops</option>
            {workshops.map((w) => (
              <option key={w.id} value={w.id}>
                {w.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="rep-from" className="label-text">
            From Date
          </label>
          <input
            id="rep-from"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="input-field"
          />
        </div>
        <div>
          <label htmlFor="rep-to" className="label-text">
            To Date
          </label>
          <input
            id="rep-to"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="input-field"
          />
        </div>
      </div>

      {/* Breakdown Tabs */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Report breakdown">
        {(
          [
            { id: 'workshop', label: 'Workshop-wise' },
            { id: 'session', label: 'Session-wise' },
            { id: 'student', label: 'Student-wise' },
            { id: 'trainer', label: 'Trainer-wise' },
          ] as Array<{ id: ReportView; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={view === tab.id}
            onClick={() => setView(tab.id)}
            className={`rounded-xl px-3 py-1.5 text-sm font-medium transition-colors ${
              view === tab.id
                ? 'bg-teal-deep text-white'
                : 'bg-white text-teal-dark ring-1 ring-surface-gray hover:bg-cream-light'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <PageLoader label="Generating attendance report..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadReports} />
      ) : history.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="No report data"
          description="No sessions or attendance records matched your selected filters."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            {view === 'workshop' && (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-surface-gray bg-cream-light text-xs uppercase tracking-wider text-teal-muted">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Workshop</th>
                    <th className="px-5 py-3.5 font-semibold">Sessions</th>
                    <th className="px-5 py-3.5 font-semibold">Verified</th>
                    <th className="px-5 py-3.5 font-semibold">Attendance %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-gray">
                  {workshopRows.map((row) => (
                    <tr key={row.workshopId}>
                      <td className="px-5 py-3.5 font-semibold text-teal-deep">{row.title}</td>
                      <td className="px-5 py-3.5 tabular-nums">{row.sessions}</td>
                      <td className="px-5 py-3.5 tabular-nums">
                        {row.verified} / {row.sessions}
                      </td>
                      <td className="px-5 py-3.5 font-semibold tabular-nums text-teal-deep">
                        {row.marked > 0 ? Math.round((row.present / row.marked) * 100) : 0}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {view === 'session' && (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-surface-gray bg-cream-light text-xs uppercase tracking-wider text-teal-muted">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Session</th>
                    <th className="px-5 py-3.5 font-semibold">Workshop</th>
                    <th className="px-5 py-3.5 font-semibold">Date</th>
                    <th className="px-5 py-3.5 font-semibold">Attendance %</th>
                    <th className="px-5 py-3.5 font-semibold">Verification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-gray">
                  {history.map((h) => (
                    <tr key={h.sessionId}>
                      <td className="px-5 py-3.5 font-semibold text-teal-deep">
                        {h.sessionTitle}
                      </td>
                      <td className="px-5 py-3.5 text-teal-dark">{h.workshopTitle}</td>
                      <td className="px-5 py-3.5 text-xs text-teal-muted">
                        {formatDate(h.startTime)}
                      </td>
                      <td className="px-5 py-3.5 font-semibold tabular-nums text-teal-deep">
                        {h.markedCount > 0 ? Math.round((h.presentCount / h.markedCount) * 100) : 0}%
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={h.verificationStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {view === 'student' && (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-surface-gray bg-cream-light text-xs uppercase tracking-wider text-teal-muted">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Student</th>
                    <th className="px-5 py-3.5 font-semibold">Workshop</th>
                    <th className="px-5 py-3.5 font-semibold">Present / Marked</th>
                    <th className="px-5 py-3.5 font-semibold">Attendance %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-gray">
                  {studentRows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-teal-deep">{row.name}</p>
                        <p className="text-xs text-teal-muted">{row.email}</p>
                      </td>
                      <td className="px-5 py-3.5 text-teal-dark">{row.workshop}</td>
                      <td className="px-5 py-3.5 tabular-nums">
                        {row.present} / {row.total}
                      </td>
                      <td className="px-5 py-3.5 font-semibold tabular-nums text-teal-deep">
                        {row.total > 0 ? Math.round((row.present / row.total) * 100) : 0}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {view === 'trainer' && (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-surface-gray bg-cream-light text-xs uppercase tracking-wider text-teal-muted">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Trainer</th>
                    <th className="px-5 py-3.5 font-semibold">Assigned Sessions</th>
                    <th className="px-5 py-3.5 font-semibold">Verified Sessions</th>
                    <th className="px-5 py-3.5 font-semibold">Attendance %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-gray">
                  {trainerRows.map((row) => (
                    <tr key={row.trainer}>
                      <td className="px-5 py-3.5 font-semibold text-teal-deep">{row.trainer}</td>
                      <td className="px-5 py-3.5 tabular-nums">{row.sessions}</td>
                      <td className="px-5 py-3.5 tabular-nums">
                        {row.verified} / {row.sessions}
                      </td>
                      <td className="px-5 py-3.5 font-semibold tabular-nums text-teal-deep">
                        {row.marked > 0 ? Math.round((row.present / row.marked) * 100) : 0}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
