import React, { useEffect, useState } from 'react';
import { Loader2, Plus, RefreshCw, X } from 'lucide-react';
import { AlertBanner, NotIntegratedBadge } from '../components/StatusBanner';
import { useAuth } from '../context/AuthContext';
import { api, getApiErrorMessage } from '../services/api';
import type {
  ApiSuccessResponse,
  SessionStatus,
  Workshop,
  WorkshopSession,
} from '../types/api';

export const SessionsPage: React.FC = () => {
  const { user } = useAuth();
  const canManage = user?.role === 'Administrator' || user?.role === 'Coordinator';

  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [workshopFilter, setWorkshopFilter] = useState('');
  const [sessions, setSessions] = useState<WorkshopSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    workshopId: '',
    title: '',
    description: '',
    startTime: '',
    endTime: '',
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = {};
      if (workshopFilter) params.workshopId = workshopFilter;

      const [wsRes, sessRes] = await Promise.all([
        api.get<ApiSuccessResponse<{ workshops: Workshop[] }>>('/workshops'),
        api.get<ApiSuccessResponse<{ sessions: WorkshopSession[] }>>('/sessions', { params }),
      ]);
      const wsList = wsRes.data.data.workshops;
      setWorkshops(wsList);
      setSessions(sessRes.data.data.sessions);
      if (wsList.length > 0 && !form.workshopId) {
        setForm((prev) => ({ ...prev, workshopId: wsList[0]._id }));
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load sessions'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [workshopFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post<ApiSuccessResponse<{ session: WorkshopSession }>>('/sessions', {
        workshopId: form.workshopId,
        title: form.title,
        description: form.description,
        startTime: new Date(form.startTime).toISOString(),
        endTime: new Date(form.endTime).toISOString(),
      });
      setSessions((prev) => [...prev, res.data.data.session]);
      setSuccess(`Session "${res.data.data.session.title}" created.`);
      setShowCreate(false);
      setForm({ workshopId: workshops[0]?._id ?? '', title: '', description: '', startTime: '', endTime: '' });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create session'));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (sessionId: string, status: SessionStatus) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await api.patch<ApiSuccessResponse<{ session: WorkshopSession }>>(
        `/sessions/${sessionId}`,
        { status }
      );
      const updated = res.data.data.session;
      setSessions((prev) => prev.map((s) => (s._id === updated._id ? updated : s)));
      setSuccess(`Session "${updated.title}" updated to ${updated.status}.`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update session status'));
    }
  };

  const workshopMap = new Map(workshops.map((w) => [w._id, w.title]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Session Management</h1>
          <p className="text-sm text-slate-500">
            Schedule workshop sessions and manage session lifecycle statuses
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <NotIntegratedBadge label="Delete Session: Not in backend (use Cancelled)" />
          {canManage && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-violet-600/20"
            >
              <Plus className="w-4 h-4" />
              New Session
            </button>
          )}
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
      </div>

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}
      {success && <AlertBanner type="success" message={success} onDismiss={() => setSuccess(null)} />}

      <div>
        <select
          value={workshopFilter}
          onChange={(e) => setWorkshopFilter(e.target.value)}
          className="w-full sm:w-80 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm"
        >
          <option value="">All Assigned Workshops</option>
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
            <span className="text-sm">Loading sessions...</span>
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No sessions found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Session</th>
                  <th className="px-5 py-3 font-medium">Workshop</th>
                  <th className="px-5 py-3 font-medium">Schedule</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  {canManage && <th className="px-5 py-3 font-medium text-right">Update Status</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.map((s) => (
                  <tr key={s._id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{s.title}</p>
                      {s.description && (
                        <p className="text-xs text-slate-500 truncate max-w-xs">{s.description}</p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {workshopMap.get(s.workshopId) ?? s.workshopId}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      <p>{new Date(s.startTime).toLocaleString()}</p>
                      <p className="text-slate-400">to {new Date(s.endTime).toLocaleString()}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium bg-violet-50 text-violet-700 border border-violet-200">
                        {s.status}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-5 py-3.5 text-right">
                        {s.status === 'Finalized' ? (
                          <span className="text-xs text-slate-400">Finalized (locked)</span>
                        ) : (
                          <select
                            value={s.status}
                            onChange={(e) =>
                              void handleStatusChange(s._id, e.target.value as SessionStatus)
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                          >
                            <option value="Scheduled">Scheduled</option>
                            <option value="Ongoing">Ongoing</option>
                            <option value="Completed">Completed</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Create Workshop Session</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Workshop *</label>
                <select
                  required
                  value={form.workshopId}
                  onChange={(e) => setForm({ ...form, workshopId: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {workshops.map((w) => (
                    <option key={w._id} value={w._id}>
                      {w.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Title *</label>
                <input
                  required
                  minLength={2}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Start *</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">End *</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.endTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
                >
                  {saving ? 'Creating...' : 'Create Session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
