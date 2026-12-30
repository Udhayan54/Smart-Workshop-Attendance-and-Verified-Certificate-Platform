import React, { useEffect, useState } from 'react';
import { Loader2, Plus, RefreshCw, X } from 'lucide-react';
import { AlertBanner } from '../components/StatusBanner';
import { useAuth } from '../context/AuthContext';
import { api, getApiErrorMessage } from '../services/api';

export const SessionsPage = () => {
  const { user } = useAuth();
  const canManage = user?.role === 'Administrator' || user?.role === 'Coordinator';

  const [workshops, setWorkshops] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [workshopFilter, setWorkshopFilter] = useState('');
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [form, setForm] = useState({
    workshopId: '',
    title: '',
    description: '',
    trainerId: '',
    startTime: '',
    endTime: '',
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {};
      if (workshopFilter) params.workshopId = workshopFilter;

      const [wsRes, sessRes, usrRes] = await Promise.allSettled([
        api.get('/workshops'),
        api.get('/sessions', { params }),
        api.get('/users'),
      ]);

      if (wsRes.status === 'fulfilled') {
        const wsList = wsRes.value.data.data.workshops || [];
        setWorkshops(wsList);
        if (wsList.length > 0 && !form.workshopId) {
          const firstId = wsList[0].id || wsList[0]._id || '';
          setForm((prev) => ({ ...prev, workshopId: firstId }));
        }
      } else {
        setError(getApiErrorMessage(wsRes.reason, 'Failed to load workshops'));
      }

      if (sessRes.status === 'fulfilled') {
        setSessions(sessRes.value.data.data.sessions || []);
      } else {
        setError(getApiErrorMessage(sessRes.reason, 'Failed to load sessions'));
      }

      if (usrRes.status === 'fulfilled') {
        const allUsers = usrRes.value.data.data.users || [];
        setTrainers(allUsers.filter((u) => u.role === 'Trainer' && u.status === 'active'));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [workshopFilter]);

  const openCreateModal = () => {
    const defaultWorkshopId =
      workshopFilter || workshops[0]?.id || workshops[0]?._id || '';
    setFieldErrors({});
    setError(null);
    setForm({
      workshopId: defaultWorkshopId,
      title: '',
      description: '',
      trainerId: '',
      startTime: '',
      endTime: '',
    });
    setShowCreate(true);
  };

  const validateForm = () => {
    const errs = {};
    if (!form.workshopId) {
      errs.workshopId = 'Please select a workshop.';
    }
    if (!form.title.trim() || form.title.trim().length < 2) {
      errs.title = 'Session title must be at least 2 characters.';
    }
    if (!form.startTime) {
      errs.startTime = 'Start date & time is required.';
    }
    if (!form.endTime) {
      errs.endTime = 'End date & time is required.';
    } else if (form.startTime && new Date(form.endTime) <= new Date(form.startTime)) {
      errs.endTime = 'End time must be after start time.';
    }
    return errs;
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const clientErrors = validateForm();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }
    setFieldErrors({});
    setSaving(true);

    try {
      const payload = {
        workshopId: form.workshopId,
        title: form.title.trim(),
        description: form.description.trim(),
        trainerId: form.trainerId || null,
        startTime: new Date(form.startTime).toISOString(),
        endTime: new Date(form.endTime).toISOString(),
      };

      const res = await api.post('/sessions', payload);
      setSessions((prev) => [...prev, res.data.data.session]);
      setSuccess(`Session "${res.data.data.session.title}" created.`);
      setShowCreate(false);
    } catch (err) {
      const details = err?.response?.data?.error?.details;
      if (Array.isArray(details) && details.length > 0) {
        const mapped = {};
        for (const item of details) {
          const key = String(item.path || '').replace(/^body\./, '');
          if (key) mapped[key] = item.message || 'Invalid value';
        }
        setFieldErrors(mapped);
      } else {
        setError(getApiErrorMessage(err, 'Failed to create session'));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (sessionId, status) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await api.patch(`/sessions/${sessionId}`, { status });
      const updated = res.data.data.session;
      const updatedId = updated._id || updated.id;
      setSessions((prev) =>
        prev.map((s) => ((s._id || s.id) === updatedId ? updated : s))
      );
      setSuccess(`Session "${updated.title}" updated to ${updated.status}.`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update session status'));
    }
  };

  const workshopMap = new Map(workshops.map((w) => [w.id || w._id, w.title]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#092F2D] tracking-tight">Session Management</h1>
          <p className="text-sm text-[#4A6866]">
            Schedule workshop sessions and manage session lifecycle statuses
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-white border border-[#E8EAE7] px-3.5 py-2 text-sm font-medium text-[#092F2D] hover:bg-[#EDF4F3] whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {canManage && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-xl bg-[#FF6A1F] hover:bg-[#E55A14] px-4 py-2 text-sm font-semibold text-[#092F2D] shadow-xs whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              New Session
            </button>
          )}
        </div>
      </div>

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}
      {success && <AlertBanner type="success" message={success} onDismiss={() => setSuccess(null)} />}

      <div>
        <select
          value={workshopFilter}
          onChange={(e) => setWorkshopFilter(e.target.value)}
          className="w-full sm:w-80 rounded-xl bg-white border border-[#E8EAE7] px-3.5 py-2 text-sm"
        >
          <option value="">All Assigned Workshops</option>
          {workshops.map((w) => {
            const wid = w.id || w._id;
            return (
              <option key={wid} value={wid}>
                {w.title}
              </option>
            );
          })}
        </select>
      </div>

      <div className="rounded-2xl bg-white border border-[#E8EAE7] shadow-xs overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-14 text-[#4A6866] gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-[#013230]" />
            <span className="text-sm">Loading sessions...</span>
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#4A6866]">No sessions found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F9F5EE] text-xs uppercase text-[#4A6866]">
                <tr>
                  <th className="px-5 py-3 font-medium">Session</th>
                  <th className="px-5 py-3 font-medium">Workshop</th>
                  <th className="px-5 py-3 font-medium">Schedule</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  {canManage && <th className="px-5 py-3 font-medium text-right">Update Status</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAE7]">
                {sessions.map((s) => {
                  const sid = s._id || s.id;
                  return (
                    <tr key={sid} className="hover:bg-[#F9F5EE]/50">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#092F2D]">{s.title}</p>
                        {s.description && (
                          <p className="text-xs text-[#4A6866] truncate max-w-xs">{s.description}</p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-[#4A6866]">
                        {workshopMap.get(s.workshopId) ?? s.workshopId}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#4A6866]">
                        <p>{new Date(s.startTime).toLocaleString()}</p>
                        <p className="text-[#4A6866]/70">to {new Date(s.endTime).toLocaleString()}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium bg-[#EDF4F3] text-[#013230] border border-[#E8EAE7]">
                          {s.status}
                        </span>
                      </td>
                      {canManage && (
                        <td className="px-5 py-3.5 text-right">
                          {s.status === 'Finalized' ? (
                            <span className="text-xs text-[#4A6866]">Finalized (locked)</span>
                          ) : (
                            <select
                              value={s.status}
                              onChange={(e) => void handleStatusChange(sid, e.target.value)}
                              className="rounded-lg border border-[#E8EAE7] bg-white px-2.5 py-1 text-xs font-medium text-[#092F2D]"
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
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-[#092F2D]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E8EAE7] shadow-2xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-[#092F2D]">Create Workshop Session</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-[#4A6866] hover:text-[#092F2D]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} noValidate className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#092F2D] mb-1">Workshop *</label>
                <select
                  value={form.workshopId}
                  onChange={(e) => {
                    setForm({ ...form, workshopId: e.target.value });
                    setFieldErrors((prev) => ({ ...prev, workshopId: undefined }));
                  }}
                  className="w-full rounded-xl border border-[#E8EAE7] px-3 py-2 text-sm"
                >
                  {workshops.length === 0 && <option value="">No workshops available</option>}
                  {workshops.map((w) => {
                    const wid = w.id || w._id;
                    return (
                      <option key={wid} value={wid}>
                        {w.title}
                      </option>
                    );
                  })}
                </select>
                {fieldErrors.workshopId && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.workshopId}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#092F2D] mb-1">
                  Session Title *
                </label>
                <input
                  value={form.title}
                  onChange={(e) => {
                    setForm({ ...form, title: e.target.value });
                    setFieldErrors((prev) => ({ ...prev, title: undefined }));
                  }}
                  placeholder="e.g. Session 1 - Introduction"
                  className="w-full rounded-xl border border-[#E8EAE7] px-3 py-2 text-sm"
                />
                {fieldErrors.title && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.title}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#092F2D] mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-xl border border-[#E8EAE7] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#092F2D] mb-1">
                  Trainer (Optional)
                </label>
                <select
                  value={form.trainerId}
                  onChange={(e) => setForm({ ...form, trainerId: e.target.value })}
                  className="w-full rounded-xl border border-[#E8EAE7] px-3 py-2 text-sm"
                >
                  <option value="">Use workshop default trainers</option>
                  {trainers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#092F2D] mb-1">
                    Start Time *
                  </label>
                  <input
                    type="datetime-local"
                    value={form.startTime}
                    onChange={(e) => {
                      setForm({ ...form, startTime: e.target.value });
                      setFieldErrors((prev) => ({ ...prev, startTime: undefined }));
                    }}
                    className="w-full rounded-xl border border-[#E8EAE7] px-3 py-2 text-sm"
                  />
                  {fieldErrors.startTime && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.startTime}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#092F2D] mb-1">
                    End Time *
                  </label>
                  <input
                    type="datetime-local"
                    value={form.endTime}
                    onChange={(e) => {
                      setForm({ ...form, endTime: e.target.value });
                      setFieldErrors((prev) => ({ ...prev, endTime: undefined }));
                    }}
                    className="w-full rounded-xl border border-[#E8EAE7] px-3 py-2 text-sm"
                  />
                  {fieldErrors.endTime && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.endTime}</p>
                  )}
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-[#E8EAE7] px-4 py-2 text-sm font-medium text-[#092F2D]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#FF6A1F] hover:bg-[#E55A14] px-4 py-2 text-sm font-semibold text-[#092F2D] disabled:opacity-60"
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
