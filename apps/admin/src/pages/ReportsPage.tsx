import React, { useEffect, useState } from 'react';
import { Download, Loader2, RefreshCw } from 'lucide-react';
import { AlertBanner } from '../components/StatusBanner';
import { api, getApiErrorMessage } from '../services/api';
import type {
  ApiSuccessResponse,
  AttendanceReportItem,
  Certificate,
  Registration,
  Workshop,
} from '../types/api';

type ReportTab = 'registrations' | 'attendance' | 'certificates';

export const ReportsPage: React.FC = () => {
  const [tab, setTab] = useState<ReportTab>('registrations');
  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [workshopId, setWorkshopId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [regRows, setRegRows] = useState<Registration[]>([]);
  const [attRows, setAttRows] = useState<AttendanceReportItem[]>([]);
  const [certRows, setCertRows] = useState<Certificate[]>([]);

  const loadReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = {};
      if (workshopId) params.workshopId = workshopId;

      const wsRes = await api.get<ApiSuccessResponse<{ workshops: Workshop[] }>>('/workshops');
      setWorkshops(wsRes.data.data.workshops);

      if (tab === 'registrations') {
        const res = await api.get<ApiSuccessResponse<{ registrations: Registration[] }>>(
          '/reports/registrations',
          { params }
        );
        setRegRows(res.data.data.registrations);
      } else if (tab === 'attendance') {
        const res = await api.get<ApiSuccessResponse<{ attendance: AttendanceReportItem[] }>>(
          '/reports/attendance',
          { params }
        );
        setAttRows(res.data.data.attendance);
      } else {
        const res = await api.get<ApiSuccessResponse<{ certificates: Certificate[] }>>(
          '/reports/certificates',
          { params }
        );
        setCertRows(res.data.data.certificates);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load report'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReport();
  }, [tab, workshopId]);

  const handleDownloadCsv = async () => {
    setError(null);
    try {
      const params: Record<string, string> = { format: 'csv' };
      if (workshopId) params.workshopId = workshopId;
      const res = await api.get(`/reports/${tab}`, { params, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${tab}-report.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to download CSV report'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Reports & Exports</h1>
          <p className="text-sm text-slate-500">
            Live JSON analytics and CSV exports from <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">/api/v1/reports/*</code>
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleDownloadCsv()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-sm font-semibold text-white shadow-sm"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => void loadReport()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}

      <div className="flex flex-col sm:flex-row gap-3 justify-between">
        <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1">
          {(['registrations', 'attendance', 'certificates'] as ReportTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium capitalize transition-colors ${
                tab === t
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <select
          value={workshopId}
          onChange={(e) => setWorkshopId(e.target.value)}
          className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm sm:w-72"
        >
          <option value="">All Workshops</option>
          {workshops.map((w) => (
            <option key={w._id} value={w._id}>
              {w.title}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-14 text-slate-500 gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-violet-600" />
            <span className="text-sm">Generating report...</span>
          </div>
        ) : tab === 'registrations' ? (
          regRows.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No registration records.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">Ref</th>
                    <th className="px-5 py-3 font-medium">Student</th>
                    <th className="px-5 py-3 font-medium">Workshop</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {regRows.map((r) => (
                    <tr key={r._id}>
                      <td className="px-5 py-3 font-mono text-xs">{r.registrationRef}</td>
                      <td className="px-5 py-3">
                        {typeof r.studentId === 'object' ? r.studentId.name : '—'}
                      </td>
                      <td className="px-5 py-3">
                        {typeof r.workshopId === 'object' ? r.workshopId.title : '—'}
                      </td>
                      <td className="px-5 py-3">{r.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === 'attendance' ? (
          attRows.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No attendance records.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">Student</th>
                    <th className="px-5 py-3 font-medium">Workshop</th>
                    <th className="px-5 py-3 font-medium">Session</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium">Method</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attRows.map((a) => (
                    <tr key={a._id}>
                      <td className="px-5 py-3">
                        {typeof a.studentId === 'object' ? a.studentId.name : '—'}
                      </td>
                      <td className="px-5 py-3">
                        {typeof a.workshopId === 'object' ? a.workshopId.title : '—'}
                      </td>
                      <td className="px-5 py-3">
                        {typeof a.sessionId === 'object' ? a.sessionId.title : '—'}
                      </td>
                      <td className="px-5 py-3">{a.status}</td>
                      <td className="px-5 py-3 text-xs text-slate-500">{a.method}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : certRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No certificate records.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Certificate ID</th>
                  <th className="px-5 py-3 font-medium">Participant</th>
                  <th className="px-5 py-3 font-medium">Workshop</th>
                  <th className="px-5 py-3 font-medium">Attendance</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {certRows.map((c) => (
                  <tr key={c._id}>
                    <td className="px-5 py-3 font-mono text-xs">{c.certificateId}</td>
                    <td className="px-5 py-3">{c.studentNameSnapshot}</td>
                    <td className="px-5 py-3">{c.workshopTitleSnapshot}</td>
                    <td className="px-5 py-3">{c.attendancePercentageSnapshot}%</td>
                    <td className="px-5 py-3">{c.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
