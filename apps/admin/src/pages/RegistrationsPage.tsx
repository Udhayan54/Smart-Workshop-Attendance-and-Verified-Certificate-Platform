import React, { useEffect, useState } from 'react';
import { Download, Loader2, Mail, RefreshCw, XCircle } from 'lucide-react';
import { AlertBanner } from '../components/StatusBanner';
import { useAuth } from '../context/AuthContext';
import { api, getApiErrorMessage } from '../services/api';
import type { ApiSuccessResponse, Registration, Workshop } from '../types/api';

export const RegistrationsPage: React.FC = () => {
  const { user } = useAuth();
  const canAccess = user?.role === 'Administrator' || user?.role === 'Coordinator';

  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [workshopFilter, setWorkshopFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadData = async () => {
    if (!canAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = {};
      if (workshopFilter) params.workshopId = workshopFilter;
      if (statusFilter) params.status = statusFilter;

      const [regRes, wsRes] = await Promise.all([
        api.get<ApiSuccessResponse<{ registrations: Registration[] }>>('/registrations', { params }),
        api.get<ApiSuccessResponse<{ workshops: Workshop[] }>>('/workshops'),
      ]);
      setRegistrations(regRes.data.data.registrations);
      setWorkshops(wsRes.data.data.workshops);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load registrations'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [workshopFilter, statusFilter, canAccess]);

  const handleCancel = async (regId: string, ref: string) => {
    const reason = window.prompt(`Enter cancellation reason for ${ref} (min 3 characters):`);
    if (!reason || reason.trim().length < 3) return;
    setError(null);
    setSuccess(null);
    try {
      await api.post(`/registrations/${regId}/cancel`, { reason: reason.trim() });
      setSuccess(`Registration ${ref} cancelled and seat released.`);
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to cancel registration'));
    }
  };

  const handleResendEmail = async (regId: string, ref: string) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post<
        ApiSuccessResponse<{ emailStatus: string; emailAttempts: number; emailLastError: string }>
      >(`/registrations/${regId}/resend-email`);
      setSuccess(
        `Ticket email processed for ${ref}: status=${res.data.data.emailStatus} (attempts: ${res.data.data.emailAttempts}).`
      );
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to resend ticket email'));
    }
  };

  const handleExportCsv = async () => {
    setError(null);
    try {
      const params: Record<string, string> = {};
      if (workshopFilter) params.workshopId = workshopFilter;
      const res = await api.get('/registrations/export', { params, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'registrations.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to export registrations CSV'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Registrations</h1>
          <p className="text-sm text-slate-500">
            Workshop roster, cancellations, ticket emails, and CSV exports
          </p>
        </div>

        {canAccess && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        )}
      </div>

      {!canAccess && (
        <AlertBanner
          type="info"
          message="Registration roster management (/registrations) is available to Administrator and Coordinator roles."
        />
      )}

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}
      {success && <AlertBanner type="success" message={success} onDismiss={() => setSuccess(null)} />}

      {canAccess && (
        <>
          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={workshopFilter}
              onChange={(e) => setWorkshopFilter(e.target.value)}
              className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm flex-1"
            >
              <option value="">All Workshops</option>
              {workshops.map((w) => (
                <option key={w._id} value={w._id}>
                  {w.title}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
            {loading ? (
              <div className="flex items-center justify-center py-14 text-slate-500 gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-violet-600" />
                <span className="text-sm">Loading registrations...</span>
              </div>
            ) : registrations.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No registrations found.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-medium">Ref</th>
                      <th className="px-5 py-3 font-medium">Student</th>
                      <th className="px-5 py-3 font-medium">Workshop</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium">Email</th>
                      <th className="px-5 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {registrations.map((reg) => {
                      const student =
                        typeof reg.studentId === 'object' ? reg.studentId : null;
                      const workshop =
                        typeof reg.workshopId === 'object' ? reg.workshopId : null;
                      return (
                        <tr key={reg._id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-800">
                            {reg.registrationRef}
                          </td>
                          <td className="px-5 py-3.5">
                            <p className="font-medium text-slate-900">{student?.name ?? '—'}</p>
                            <p className="text-xs text-slate-500">{student?.email ?? ''}</p>
                          </td>
                          <td className="px-5 py-3.5 text-slate-700">{workshop?.title ?? '—'}</td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                                reg.status === 'Confirmed'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              {reg.status}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-xs text-slate-600">
                            {reg.emailStatus} ({reg.emailAttempts}/3)
                          </td>
                          <td className="px-5 py-3.5 text-right space-x-2">
                            {reg.status === 'Confirmed' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleResendEmail(reg._id, reg.registrationRef)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <Mail className="w-3.5 h-3.5" />
                                  Resend
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleCancel(reg._id, reg.registrationRef)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Cancel
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
