import React, { useEffect, useMemo, useState } from 'react';
import { Download, Loader2, RefreshCw } from 'lucide-react';
import { AlertBanner } from '../components/StatusBanner';
import { api, getApiErrorMessage } from '../services/api';

const TABS = [
  { key: 'registrations', label: 'Student Participation' },
  { key: 'attendance', label: 'Attendance Reports' },
  { key: 'certificates', label: 'Certificate Reports' },
  { key: 'workshops', label: 'Workshop Reports' },
  { key: 'performance', label: 'Trainer & Coordinator Performance' },
];

export const ReportsPage = () => {
  const [tab, setTab] = useState('registrations');
  const [workshops, setWorkshops] = useState([]);
  const [users, setUsers] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [workshopId, setWorkshopId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [regRows, setRegRows] = useState([]);
  const [attRows, setAttRows] = useState([]);
  const [certRows, setCertRows] = useState([]);

  const loadReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {};
      if (workshopId) params.workshopId = workshopId;

      const [wsRes, usrRes, sessRes, regRes, attRes, certRes] = await Promise.allSettled([
        api.get('/workshops'),
        api.get('/users'),
        api.get('/sessions'),
        api.get('/reports/registrations', { params }),
        api.get('/reports/attendance', { params }),
        api.get('/reports/certificates', { params }),
      ]);

      const firstErr = [wsRes, regRes, attRes, certRes].find((r) => r.status === 'rejected');
      if (firstErr && firstErr.status === 'rejected') {
        setError(getApiErrorMessage(firstErr.reason, 'Failed to load reports'));
      }

      if (wsRes.status === 'fulfilled') setWorkshops(wsRes.value.data.data.workshops || []);
      if (usrRes.status === 'fulfilled') setUsers(usrRes.value.data.data.users || []);
      if (sessRes.status === 'fulfilled') setSessions(sessRes.value.data.data.sessions || []);
      if (regRes.status === 'fulfilled') setRegRows(regRes.value.data.data.registrations || []);
      if (attRes.status === 'fulfilled') setAttRows(attRes.value.data.data.attendance || []);
      if (certRes.status === 'fulfilled') setCertRows(certRes.value.data.data.certificates || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReport();
  }, [workshopId]);

  const handleDownloadCsv = async () => {
    setError(null);
    try {
      const reportType =
        tab === 'registrations' || tab === 'attendance' || tab === 'certificates'
          ? tab
          : 'registrations';
      const params = { format: 'csv' };
      if (workshopId) params.workshopId = workshopId;
      const res = await api.get(`/reports/${reportType}`, { params, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${reportType}-report.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to download CSV report'));
    }
  };

  const staffPerformance = useMemo(() => {
    return users
      .filter((u) => u.role === 'Trainer' || u.role === 'Coordinator')
      .map((u) => {
        const assignedWorkshops = workshops.filter((w) => {
          const list = u.role === 'Trainer' ? w.trainerIds || [] : w.coordinatorIds || [];
          return list.some((x) => (typeof x === 'object' ? x._id || x.id : x) === u.id);
        });
        const assignedSessions = sessions.filter((s) => s.trainerId === u.id);
        return {
          ...u,
          workshopCount: assignedWorkshops.length,
          sessionCount: assignedSessions.length,
          completedWorkshops: assignedWorkshops.filter((w) => w.status === 'Completed').length,
        };
      });
  }, [users, workshops, sessions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Reports & Analytics</h1>
          <p className="text-sm text-slate-500">
            Workshop, participation, attendance, certificate, and staff analytics with CSV/Excel export
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleDownloadCsv()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#FF6A1F] hover:bg-[#E55A14] px-4 py-2 text-sm font-semibold text-[#092F2D] shadow-xs"
          >
            <Download className="w-4 h-4" />
            Export CSV (Excel)
          </button>
          <button
            type="button"
            onClick={() => void loadReport()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-white border border-[#E8EAE7] px-3.5 py-2 text-sm font-medium text-[#092F2D] hover:bg-[#EDF4F3]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}

      {/* Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <p className="text-xs text-slate-500 uppercase">Total Registrations</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{regRows.length}</p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <p className="text-xs text-slate-500 uppercase">Attendance Records</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{attRows.length}</p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <p className="text-xs text-slate-500 uppercase">Certificates</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{certRows.length}</p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <p className="text-xs text-slate-500 uppercase">Workshops</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{workshops.length}</p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-3 justify-between">
        <div className="flex flex-wrap rounded-xl bg-white border border-[#E8EAE7] p-1 gap-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                tab === t.key
                  ? 'bg-[#FF6A1F] text-[#092F2D] font-semibold'
                  : 'text-[#4A6866] hover:text-[#092F2D]'
              }`}
            >
              {t.label}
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
            <option key={w.id || w._id} value={w.id || w._id}>
              {w.title}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-2xl bg-white border border-[#E8EAE7] shadow-xs overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-14 text-[#4A6866] gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-[#013230]" />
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
                    <tr key={r._id || r.id}>
                      <td className="px-5 py-3 font-mono text-xs">{r.registrationRef}</td>
                      <td className="px-5 py-3">
                        {typeof r.studentId === 'object' ? r.studentId?.name : '—'}
                      </td>
                      <td className="px-5 py-3">
                        {typeof r.workshopId === 'object' ? r.workshopId?.title : '—'}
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
                    <tr key={a._id || a.id}>
                      <td className="px-5 py-3">
                        {typeof a.studentId === 'object' ? a.studentId?.name : '—'}
                      </td>
                      <td className="px-5 py-3">
                        {typeof a.workshopId === 'object' ? a.workshopId?.title : '—'}
                      </td>
                      <td className="px-5 py-3">
                        {typeof a.sessionId === 'object' ? a.sessionId?.title : '—'}
                      </td>
                      <td className="px-5 py-3">{a.status}</td>
                      <td className="px-5 py-3 text-xs text-slate-500">{a.method}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === 'certificates' ? (
          certRows.length === 0 ? (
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
                    <tr key={c._id || c.id}>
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
          )
        ) : tab === 'workshops' ? (
          workshops.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No workshops found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">Title</th>
                    <th className="px-5 py-3 font-medium">Mode</th>
                    <th className="px-5 py-3 font-medium">Utilization</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workshops.map((w) => (
                    <tr key={w.id || w._id}>
                      <td className="px-5 py-3 font-medium text-slate-900">{w.title}</td>
                      <td className="px-5 py-3 capitalize">{w.mode}</td>
                      <td className="px-5 py-3">
                        {w.reservedCount} / {w.capacity} (
                        {w.capacity > 0 ? Math.round((w.reservedCount / w.capacity) * 100) : 0}%)
                      </td>
                      <td className="px-5 py-3">{w.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : staffPerformance.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No trainers or coordinators.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Role</th>
                  <th className="px-5 py-3 font-medium">Assigned Workshops</th>
                  <th className="px-5 py-3 font-medium">Completed Workshops</th>
                  <th className="px-5 py-3 font-medium">Sessions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staffPerformance.map((s) => (
                  <tr key={s.id}>
                    <td className="px-5 py-3 font-medium text-slate-900">{s.name}</td>
                    <td className="px-5 py-3 text-slate-600">{s.role}</td>
                    <td className="px-5 py-3">{s.workshopCount}</td>
                    <td className="px-5 py-3">{s.completedWorkshops}</td>
                    <td className="px-5 py-3">{s.sessionCount}</td>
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
